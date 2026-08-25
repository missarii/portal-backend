import { Injectable, Logger, NotFoundException, BadRequestException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { MediaS3Service } from './media-s3.service';
import { 
  CreateFolderDto, 
  UpdateFolderDto, 
  UploadFileDto, 
  UpdateFileDto, 
  MediaQueryDto,
  MediaFileType 
} from '../dto';
import { 
  MediaFolderResponse, 
  MediaFileResponse, 
  MediaUploadResult, 
  MediaFolderTree, 
  MediaStats,
  PaginatedMediaFiles 
} from '../interfaces';

@Injectable()
export class MediaCenterService {
  private readonly logger = new Logger(MediaCenterService.name);

  constructor(
    private prisma: PrismaService,
    private mediaS3Service: MediaS3Service,
  ) {}

  /**
   * Resolve the URL to return to the client for a media file.
   * - Public files: return the stored public URL directly.
   * - Private files: generate a pre-signed URL (1 hour TTL).
   */
  private async resolveFileUrl(s3Key: string, isPublic: boolean, s3Url: string): Promise<string> {
    if (isPublic) return s3Url;
    return this.mediaS3Service.getSignedUrl(s3Key, 3600);
  }

  /**
   * Resolve a media file's client-facing URL from a MediaFile record.
   *
   * Private media files store an empty `s3Url` (only `s3Key` is persisted), so we
   * must generate a pre-signed URL for them before returning to the client —
   * otherwise images/videos used in products (e.g. the seller product preview)
   * come back with empty URLs and fail to render.
   *
   * @param mediaFile A MediaFile-like record (or null/undefined).
   * @returns The displayable URL (public URL or pre-signed URL), or null when the
   *          file is absent.
   */
  async resolveMediaFileUrl(
    mediaFile: { s3Key?: string | null; isPublic?: boolean; s3Url?: string | null } | null | undefined,
  ): Promise<string | null> {
    if (!mediaFile) return null;
    if (!mediaFile.s3Key) return mediaFile.s3Url || null;
    return this.resolveFileUrl(mediaFile.s3Key, !!mediaFile.isPublic, mediaFile.s3Url || '');
  }

  /**
   * Generate unique folder ID
   */
  private generateFolderId(): string {
    const timestamp = Date.now().toString().slice(-8);
    const random = Math.random().toString(36).substring(2, 8).toUpperCase();
    return `MF-LK-EC-${timestamp}${random}`;
  }

  /**
   * Generate unique file ID
   */
  private generateFileId(): string {
    const timestamp = Date.now().toString().slice(-8);
    const random = Math.random().toString(36).substring(2, 8).toUpperCase();
    return `MFL-LK-EC-${timestamp}${random}`;
  }

  /**
   * Create a new folder
   */
  async createFolder(sellerId: string, createFolderDto: CreateFolderDto): Promise<MediaFolderResponse> {
    const { name, description, parentId, isPublic = false } = createFolderDto;

    // Verify seller exists
    const seller = await this.prisma.sellerAccount.findUnique({
      where: { id: sellerId }
    });

    if (!seller) {
      throw new NotFoundException('Seller not found');
    }

    // If parentId is provided, verify it exists and belongs to the seller
    if (parentId) {
      const parentFolder = await this.prisma.mediaFolder.findFirst({
        where: {
          id: parentId,
          sellerId: sellerId
        }
      });

      if (!parentFolder) {
        throw new NotFoundException('Parent folder not found');
      }
    }

    // Check for duplicate folder name in the same parent
    const existingFolder = await this.prisma.mediaFolder.findFirst({
      where: {
        sellerId: sellerId,
        name: name,
        parentId: parentId || null
      }
    });

    if (existingFolder) {
      throw new BadRequestException('Folder with this name already exists in the same location');
    }

    try {
      const folder = await this.prisma.mediaFolder.create({
        data: {
          folderId: this.generateFolderId(),
          name,
          description,
          parentId,
          sellerId,
          isPublic
        },
        include: {
          _count: {
            select: {
              files: true,
              children: true
            }
          }
        }
      });

      return {
        id: folder.id,
        folderId: folder.folderId,
        name: folder.name,
        description: folder.description,
        parentId: folder.parentId,
        isPublic: folder.isPublic,
        sortOrder: folder.sortOrder,
        fileCount: folder._count.files,
        subfolderCount: folder._count.children,
        createdAt: folder.createdAt,
        updatedAt: folder.updatedAt
      };

    } catch (error) {
      this.logger.error(`Failed to create folder: ${error.message}`, error.stack);
      throw new BadRequestException('Failed to create folder');
    }
  }

  /**
   * Get folder tree structure
   */
  async getFolderTree(sellerId: string, search?: string): Promise<MediaFolderTree[]> {
    const term = search?.trim();
    const baseWhere: any = { sellerId, parentId: null };

    if (term && term.length >= 2) {
      baseWhere.name = { contains: term, mode: 'insensitive' };
    }

    const folderInclude = {
      include: {
        children: {
          include: {
            children: {
              include: { children: true },
            },
          },
        },
      },
    };

    let folders = await this.prisma.mediaFolder.findMany({
      where: baseWhere,
      ...folderInclude,
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });

    // Trigram fallback — fires only when search term provided but exact match found nothing
    if (term && term.length >= 2 && folders.length === 0) {
      const rows = await this.prisma.$queryRaw<{ id: string }[]>`
        SELECT id FROM media_folders
        WHERE "sellerId" = ${sellerId}
          AND "parentId" IS NULL
          AND word_similarity(${term.toLowerCase()}, LOWER(name)) > 0.3
        ORDER BY word_similarity(${term.toLowerCase()}, LOWER(name)) DESC
        LIMIT 20
      `;
      if (rows.length > 0) {
        folders = await this.prisma.mediaFolder.findMany({
          where: { id: { in: rows.map(r => r.id) } },
          ...folderInclude,
          orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        });
      }
    }

    // Get file counts only for matched folders
    const folderIds = folders.map(f => f.id);
    const allFolders = await this.prisma.mediaFolder.findMany({
      where: { sellerId, ...(term && folderIds.length > 0 ? { id: { in: folderIds } } : {}) },
      include: { _count: { select: { files: true } } },
    });

    const folderCounts = new Map();
    allFolders.forEach(folder => {
      folderCounts.set(folder.id, folder._count.files);
    });

    return this.buildFolderTree(folders, folderCounts);
  }

  /**
   * Build recursive folder tree
   */
  private buildFolderTree(folders: any[], folderCounts: Map<string, number>): MediaFolderTree[] {
    return folders.map(folder => ({
      id: folder.id,
      folderId: folder.folderId,
      name: folder.name,
      description: folder.description,
      isPublic: folder.isPublic,
      fileCount: folderCounts.get(folder.id) || 0,
      children: folder.children ? this.buildFolderTree(folder.children, folderCounts) : [],
      createdAt: folder.createdAt
    }));
  }

  /**
   * Update folder
   */
  async updateFolder(
    sellerId: string, 
    folderIdOrId: string, 
    updateFolderDto: UpdateFolderDto
  ): Promise<MediaFolderResponse> {
    // Try to find folder by folderId first, then by id
    const folder = await this.prisma.mediaFolder.findFirst({
      where: {
        sellerId: sellerId,
        OR: [
          { folderId: folderIdOrId },
          { id: folderIdOrId }
        ]
      }
    });

    if (!folder) {
      throw new NotFoundException('Folder not found');
    }

    // Check for duplicate name if name is being updated
    if (updateFolderDto.name && updateFolderDto.name !== folder.name) {
      const existingFolder = await this.prisma.mediaFolder.findFirst({
        where: {
          sellerId: sellerId,
          name: updateFolderDto.name,
          parentId: folder.parentId,
          id: { not: folder.id }
        }
      });

      if (existingFolder) {
        throw new BadRequestException('Folder with this name already exists in the same location');
      }
    }

    try {
      const updatedFolder = await this.prisma.mediaFolder.update({
        where: { id: folder.id },
        data: updateFolderDto,
        include: {
          _count: {
            select: {
              files: true,
              children: true
            }
          }
        }
      });

      return {
        id: updatedFolder.id,
        folderId: updatedFolder.folderId,
        name: updatedFolder.name,
        description: updatedFolder.description,
        parentId: updatedFolder.parentId,
        isPublic: updatedFolder.isPublic,
        sortOrder: updatedFolder.sortOrder,
        fileCount: updatedFolder._count.files,
        subfolderCount: updatedFolder._count.children,
        createdAt: updatedFolder.createdAt,
        updatedAt: updatedFolder.updatedAt
      };

    } catch (error) {
      this.logger.error(`Failed to update folder: ${error.message}`, error.stack);
      throw new BadRequestException('Failed to update folder');
    }
  }

  /**
   * Delete folder (and all contents)
   */
  async deleteFolder(sellerId: string, folderIdOrId: string): Promise<{ message: string }> {
    // Try to find folder by folderId first, then by id
    const folder = await this.prisma.mediaFolder.findFirst({
      where: {
        sellerId: sellerId,
        OR: [
          { folderId: folderIdOrId },
          { id: folderIdOrId }
        ]
      },
      include: {
        files: true,
        children: {
          include: {
            files: true
          }
        }
      }
    });

    if (!folder) {
      throw new NotFoundException('Folder not found');
    }

    // Check if any files are being used in products
    const filesInUse = await this.prisma.mediaFile.findMany({
      where: {
        folderId: folder.id,
        isUsedInProducts: true
      }
    });

    if (filesInUse.length > 0) {
      throw new BadRequestException(
        `Cannot delete folder. ${filesInUse.length} file(s) are currently being used in products.`
      );
    }

    try {
      // Delete all files from S3 first
      const allFiles = await this.getAllFilesInFolder(folder.id);
      
      for (const file of allFiles) {
        await this.mediaS3Service.deleteMediaFile(file.s3Key);
      }

      // Delete folder and all contents (cascade will handle files and subfolders)
      await this.prisma.mediaFolder.delete({
        where: { id: folder.id }
      });

      return { message: 'Folder and all contents deleted successfully' };

    } catch (error) {
      this.logger.error(`Failed to delete folder: ${error.message}`, error.stack);
      throw new BadRequestException('Failed to delete folder');
    }
  }

  /**
   * Get all files in a folder recursively
   */
  private async getAllFilesInFolder(folderId: string): Promise<any[]> {
    const files = await this.prisma.mediaFile.findMany({
      where: { folderId: folderId }
    });

    const subfolders = await this.prisma.mediaFolder.findMany({
      where: { parentId: folderId }
    });

    for (const subfolder of subfolders) {
      const subfolderFiles = await this.getAllFilesInFolder(subfolder.id);
      files.push(...subfolderFiles);
    }

    return files;
  }

  /**
   * Upload media file
   */
  async uploadFile(
    sellerId: string,
    file: Express.Multer.File,
    uploadFileDto: UploadFileDto
  ): Promise<MediaUploadResult> {
    let { folderId, altText, tags = [], isPublic = false } = uploadFileDto;

    // Verify seller exists
    const seller = await this.prisma.sellerAccount.findUnique({
      where: { id: sellerId }
    });

    if (!seller) {
      throw new NotFoundException('Seller not found');
    }

    // Verify folder exists and belongs to seller (if provided)
    let folder = null;
    if (folderId) {
      folder = await this.prisma.mediaFolder.findFirst({
        where: {
          sellerId: sellerId,
          OR: [
            { id: folderId },
            { folderId: folderId }
          ]
        }
      });

      if (!folder) {
        throw new NotFoundException('Folder not found');
      }
      
      // Use the database id for consistency
      folderId = folder.id;
    }

    try {
      // Upload to S3
      const uploadResult = await this.mediaS3Service.uploadMediaFile(
        file,
        seller.partnerId,
        isPublic
      );

      // Save to database
      const mediaFile = await this.prisma.mediaFile.create({
        data: {
          fileId: this.generateFileId(),
          originalName: file.originalname,
          fileName: uploadResult.fileName,
          fileSize: file.size,
          mimeType: file.mimetype,
          fileType: uploadResult.fileType as MediaFileType,
          s3Key: uploadResult.s3Key,
          s3Url: uploadResult.s3Url,
          sellerId: sellerId,
          folderId: folderId,
          isPublic: isPublic,
          tags: tags,
          altText: altText,
          processingStatus: 'COMPLETED' // For now, mark as completed
        },
        include: {
          folder: {
            select: {
              name: true
            }
          }
        }
      });

      const response: MediaFileResponse = {
        id: mediaFile.id,
        fileId: mediaFile.fileId,
        originalName: mediaFile.originalName,
        fileName: mediaFile.fileName,
        fileSize: mediaFile.fileSize,
        mimeType: mediaFile.mimeType,
        fileType: mediaFile.fileType as 'IMAGE' | 'VIDEO',
        s3Url: await this.resolveFileUrl(mediaFile.s3Key, mediaFile.isPublic, mediaFile.s3Url),
        thumbnailUrl: mediaFile.thumbnailUrl,
        width: mediaFile.width,
        height: mediaFile.height,
        duration: mediaFile.duration,
        folderId: mediaFile.folderId,
        folderName: mediaFile.folder?.name,
        isPublic: mediaFile.isPublic,
        isUsedInProducts: mediaFile.isUsedInProducts,
        usageCount: mediaFile.usageCount,
        processingStatus: mediaFile.processingStatus as any,
        processingError: mediaFile.processingError,
        tags: mediaFile.tags,
        altText: mediaFile.altText,
        createdAt: mediaFile.createdAt,
        updatedAt: mediaFile.updatedAt,
        lastAccessedAt: mediaFile.lastAccessedAt
      };

      return {
        file: response,
        message: 'File uploaded successfully'
      };

    } catch (error) {
      this.logger.error(`Failed to upload file: ${error.message}`, error.stack);
      throw new BadRequestException('Failed to upload file');
    }
  }

  /**
   * Upload multiple media files (bulk upload)
   * Maximum 25 files at once
   */
  async uploadFiles(
    sellerId: string,
    files: Express.Multer.File[],
    uploadFileDto: any
  ): Promise<any> {
    let { folderId, altText, tags = [], isPublic = false } = uploadFileDto;

    // Validate file count
    if (files.length > 25) {
      throw new BadRequestException('Cannot upload more than 25 files at once');
    }

    if (files.length === 0) {
      throw new BadRequestException('No files provided');
    }

    // Verify seller exists
    const seller = await this.prisma.sellerAccount.findUnique({
      where: { id: sellerId }
    });

    if (!seller) {
      throw new NotFoundException('Seller not found');
    }

    // Verify folder exists and belongs to seller (if provided)
    let folder = null;
    if (folderId) {
      folder = await this.prisma.mediaFolder.findFirst({
        where: {
          sellerId: sellerId,
          OR: [
            { id: folderId },
            { folderId: folderId }
          ]
        }
      });

      if (!folder) {
        throw new NotFoundException('Folder not found');
      }
      
      // Use the database id for consistency
      folderId = folder.id;
    }

    const successful: any[] = [];
    const failed: any[] = [];

    // Process each file
    for (const file of files) {
      try {
        // Upload to S3
        const uploadResult = await this.mediaS3Service.uploadMediaFile(
          file,
          seller.partnerId,
          isPublic
        );

        // Save to database
        const mediaFile = await this.prisma.mediaFile.create({
          data: {
            fileId: this.generateFileId(),
            originalName: file.originalname,
            fileName: uploadResult.fileName,
            fileSize: file.size,
            mimeType: file.mimetype,
            fileType: uploadResult.fileType as any,
            s3Key: uploadResult.s3Key,
            s3Url: uploadResult.s3Url,
            sellerId: sellerId,
            folderId: folderId,
            isPublic: isPublic,
            tags: tags,
            altText: altText,
            processingStatus: 'COMPLETED'
          },
          include: {
            folder: {
              select: {
                name: true
              }
            }
          }
        });

        const response = {
          id: mediaFile.id,
          fileId: mediaFile.fileId,
          originalName: mediaFile.originalName,
          fileName: mediaFile.fileName,
          fileSize: mediaFile.fileSize,
          mimeType: mediaFile.mimeType,
          fileType: mediaFile.fileType as 'IMAGE' | 'VIDEO',
          s3Url: await this.resolveFileUrl(mediaFile.s3Key, mediaFile.isPublic, mediaFile.s3Url),
          thumbnailUrl: mediaFile.thumbnailUrl,
          width: mediaFile.width,
          height: mediaFile.height,
          duration: mediaFile.duration,
          folderId: mediaFile.folderId,
          folderName: mediaFile.folder?.name,
          isPublic: mediaFile.isPublic,
          isUsedInProducts: mediaFile.isUsedInProducts,
          usageCount: mediaFile.usageCount,
          processingStatus: mediaFile.processingStatus as any,
          processingError: mediaFile.processingError,
          tags: mediaFile.tags,
          altText: mediaFile.altText,
          createdAt: mediaFile.createdAt,
          updatedAt: mediaFile.updatedAt,
          lastAccessedAt: mediaFile.lastAccessedAt
        };

        successful.push({
          file: response,
          message: 'File uploaded successfully'
        });

      } catch (error) {
        this.logger.error(`Failed to upload file ${file.originalname}: ${error.message}`, error.stack);
        failed.push({
          filename: file.originalname,
          error: error.message || 'Failed to upload file'
        });
      }
    }

    return {
      successful,
      failed,
      summary: {
        total: files.length,
        successful: successful.length,
        failed: failed.length
      }
    };
  }

  /**
   * Get media files with pagination and filtering
   */
  async getFiles(sellerId: string, query: MediaQueryDto): Promise<PaginatedMediaFiles> {
    const {
      folderId,
      fileType,
      isPublic,
      search,
      sortBy = 'createdAt',
      sortOrder = 'desc',
      page = 1,
      limit = 20
    } = query;

    const skip = (page - 1) * limit;

    // Build where clause
    const where: any = {
      sellerId: sellerId
    };

    // Handle folderId filtering
    // - If folderId is provided: filter by that specific folder
    // - If folderId is 'none' or 'null': get files without any folder
    // - If folderId is not provided: get ALL files (with and without folders)
    if (folderId) {
      if (folderId === 'none' || folderId === 'null') {
        where.folderId = null; // Files without folder
      } else {
        where.folderId = folderId; // Files in specific folder
      }
    }

    if (fileType) {
      where.fileType = fileType;
    }

    if (typeof isPublic === 'boolean') {
      where.isPublic = isPublic;
    }

    const term = search?.trim();

    if (term) {
      where.OR = [
        { originalName: { contains: term, mode: 'insensitive' } },
        { tags: { has: term } },
        { altText: { contains: term, mode: 'insensitive' } },
      ];
    }

    // Build order by
    const orderBy: any = {};
    orderBy[sortBy] = sortOrder;

    const folderInclude = { folder: { select: { name: true } } };

    try {
      let [files, total] = await Promise.all([
        this.prisma.mediaFile.findMany({ where, include: folderInclude, orderBy, skip, take: limit }),
        this.prisma.mediaFile.count({ where }),
      ]);

      // Trigram fallback on originalName and altText when exact search returns nothing.
      // All active filters (folderId, fileType, isPublic) are preserved in the fallback.
      if (term && term.length >= 2 && total === 0) {
        const folderClause =
          !folderId
            ? ''
            : folderId === 'none' || folderId === 'null'
            ? `AND "folderId" IS NULL`
            : `AND "folderId" = '${folderId}'`;

        const fileTypeClause = fileType ? `AND "fileType" = '${fileType}'` : '';
        const isPublicClause = typeof isPublic === 'boolean' ? `AND "isPublic" = ${isPublic}` : '';

        const rows = await this.prisma.$queryRawUnsafe<{ id: string }[]>(`
          SELECT id FROM media_files
          WHERE "sellerId" = $1
            ${folderClause}
            ${fileTypeClause}
            ${isPublicClause}
            AND (
              word_similarity($2, LOWER("originalName")) > 0.3
              OR word_similarity($2, LOWER(COALESCE("altText", ''))) > 0.3
            )
          ORDER BY GREATEST(
            word_similarity($2, LOWER("originalName")),
            word_similarity($2, LOWER(COALESCE("altText", '')))
          ) DESC
          LIMIT $3 OFFSET $4
        `, sellerId, term.toLowerCase(), limit, skip);
        if (rows.length > 0) {
          const trigramWhere = { ...where, id: { in: rows.map(r => r.id) } };
          delete trigramWhere.OR;
          [files, total] = await Promise.all([
            this.prisma.mediaFile.findMany({ where: { id: { in: rows.map(r => r.id) } }, include: folderInclude, orderBy }),
            Promise.resolve(rows.length),
          ]);
        }
      }

      const totalPages = Math.ceil(total / limit);

      const response: PaginatedMediaFiles = {
        files: await Promise.all(files.map(async file => ({
          id: file.id,
          fileId: file.fileId,
          originalName: file.originalName,
          fileName: file.fileName,
          fileSize: file.fileSize,
          mimeType: file.mimeType,
          fileType: file.fileType as 'IMAGE' | 'VIDEO',
          s3Url: await this.resolveFileUrl(file.s3Key, file.isPublic, file.s3Url),
          thumbnailUrl: file.thumbnailUrl,
          width: file.width,
          height: file.height,
          duration: file.duration,
          folderId: file.folderId,
          folderName: file.folder?.name,
          isPublic: file.isPublic,
          isUsedInProducts: file.isUsedInProducts,
          usageCount: file.usageCount,
          processingStatus: file.processingStatus as any,
          processingError: file.processingError,
          tags: file.tags,
          altText: file.altText,
          createdAt: file.createdAt,
          updatedAt: file.updatedAt,
          lastAccessedAt: file.lastAccessedAt
        }))),
        pagination: {
          page,
          limit,
          total,
          totalPages,
          hasNext: page < totalPages,
          hasPrev: page > 1
        }
      };

      return response;

    } catch (error) {
      this.logger.error(`Failed to get files: ${error.message}`, error.stack);
      throw new BadRequestException('Failed to get files');
    }
  }

  /**
   * Update media file
   */
  async updateFile(
    sellerId: string,
    fileIdOrId: string,
    updateFileDto: UpdateFileDto
  ): Promise<MediaFileResponse> {
    // Try to find file by fileId first, then by id
    const file = await this.prisma.mediaFile.findFirst({
      where: {
        sellerId: sellerId,
        OR: [
          { fileId: fileIdOrId },
          { id: fileIdOrId }
        ]
      }
    });

    if (!file) {
      throw new NotFoundException('File not found');
    }

    // If moving to a different folder, verify it exists and belongs to seller
    if (updateFileDto.folderId && updateFileDto.folderId !== file.folderId) {
      const folder = await this.prisma.mediaFolder.findFirst({
        where: {
          sellerId: sellerId,
          OR: [
            { id: updateFileDto.folderId },
            { folderId: updateFileDto.folderId }
          ]
        }
      });

      if (!folder) {
        throw new NotFoundException('Target folder not found');
      }
      
      // Update folderId to use the database id
      updateFileDto.folderId = folder.id;
    }

    try {
      const updatedFile = await this.prisma.mediaFile.update({
        where: { id: file.id },
        data: updateFileDto,
        include: {
          folder: {
            select: {
              name: true
            }
          }
        }
      });

      return {
        id: updatedFile.id,
        fileId: updatedFile.fileId,
        originalName: updatedFile.originalName,
        fileName: updatedFile.fileName,
        fileSize: updatedFile.fileSize,
        mimeType: updatedFile.mimeType,
        fileType: updatedFile.fileType as 'IMAGE' | 'VIDEO',
        s3Url: await this.resolveFileUrl(updatedFile.s3Key, updatedFile.isPublic, updatedFile.s3Url),
        thumbnailUrl: updatedFile.thumbnailUrl,
        width: updatedFile.width,
        height: updatedFile.height,
        duration: updatedFile.duration,
        folderId: updatedFile.folderId,
        folderName: updatedFile.folder?.name,
        isPublic: updatedFile.isPublic,
        isUsedInProducts: updatedFile.isUsedInProducts,
        usageCount: updatedFile.usageCount,
        processingStatus: updatedFile.processingStatus as any,
        processingError: updatedFile.processingError,
        tags: updatedFile.tags,
        altText: updatedFile.altText,
        createdAt: updatedFile.createdAt,
        updatedAt: updatedFile.updatedAt,
        lastAccessedAt: updatedFile.lastAccessedAt
      };

    } catch (error) {
      this.logger.error(`Failed to update file: ${error.message}`, error.stack);
      throw new BadRequestException('Failed to update file');
    }
  }

  /**
   * Internal: delete media files from R2 and DB once their usageCount reaches 0.
   * Called by product services after updating product images/video — not exposed to sellers directly.
   * Failures are logged but never thrown so that product update transactions are not rolled back.
   */
  async deleteUnusedMediaFiles(fileIds: string[]): Promise<void> {
    if (fileIds.length === 0) return;

    const unusedFiles = await this.prisma.mediaFile.findMany({
      where: { id: { in: fileIds }, usageCount: { lte: 0 } },
      select: { id: true, s3Key: true },
    });

    for (const file of unusedFiles) {
      try {
        await this.mediaS3Service.deleteMediaFile(file.s3Key);
        await this.prisma.mediaFile.delete({ where: { id: file.id } });
      } catch (error) {
        this.logger.error(
          `Failed to clean up media file ${file.id} from R2/DB: ${error.message}`,
          error.stack,
        );
      }
    }
  }

  /**
   * Delete media file
   */
  async deleteFile(sellerId: string, fileIdOrId: string): Promise<{ message: string }> {
    // Try to find file by fileId first, then by id
    const file = await this.prisma.mediaFile.findFirst({
      where: {
        sellerId: sellerId,
        OR: [
          { fileId: fileIdOrId },
          { id: fileIdOrId }
        ]
      }
    });

    if (!file) {
      throw new NotFoundException('File not found');
    }

    // Check if file is being used in products
    if (file.isUsedInProducts) {
      throw new BadRequestException('Cannot delete file that is currently being used in products');
    }

    try {
      // Delete from S3
      await this.mediaS3Service.deleteMediaFile(file.s3Key);

      // Delete from database
      await this.prisma.mediaFile.delete({
        where: { id: file.id }
      });

      return { message: 'File deleted successfully' };

    } catch (error) {
      this.logger.error(`Failed to delete file: ${error.message}`, error.stack);
      throw new BadRequestException('Failed to delete file');
    }
  }

  /**
   * Bulk move files to another folder
   */
  async bulkMoveFiles(
    sellerId: string,
    fileIds: string[],
    targetFolderId?: string
  ): Promise<{
    successful: any[];
    failed: any[];
    summary: { total: number; successful: number; failed: number };
  }> {
    // Validate target folder if provided
    let targetFolder = null;
    if (targetFolderId) {
      targetFolder = await this.prisma.mediaFolder.findFirst({
        where: {
          sellerId: sellerId,
          OR: [
            { id: targetFolderId },
            { folderId: targetFolderId }
          ]
        }
      });

      if (!targetFolder) {
        throw new NotFoundException('Target folder not found');
      }
    }

    const successful: any[] = [];
    const failed: any[] = [];

    // Process each file
    for (const fileIdOrId of fileIds) {
      try {
        // Find file
        const file = await this.prisma.mediaFile.findFirst({
          where: {
            sellerId: sellerId,
            OR: [
              { fileId: fileIdOrId },
              { id: fileIdOrId }
            ]
          }
        });

        if (!file) {
          failed.push({
            fileId: fileIdOrId,
            error: 'File not found'
          });
          continue;
        }

        // Check if file is being used in products (optional restriction)
        // Uncomment if you want to prevent moving files in use
        // if (file.isUsedInProducts) {
        //   failed.push({
        //     fileId: fileIdOrId,
        //     error: 'Cannot move file that is currently being used in products'
        //   });
        //   continue;
        // }

        // Update folder
        const updatedFile = await this.prisma.mediaFile.update({
          where: { id: file.id },
          data: {
            folderId: targetFolder ? targetFolder.id : null
          },
          include: {
            folder: {
              select: {
                name: true
              }
            }
          }
        });

        successful.push({
          fileId: updatedFile.fileId,
          fileName: updatedFile.originalName,
          fromFolder: file.folderId,
          toFolder: updatedFile.folderId,
          toFolderName: updatedFile.folder?.name || 'Root'
        });

      } catch (error) {
        this.logger.error(`Failed to move file ${fileIdOrId}: ${error.message}`, error.stack);
        failed.push({
          fileId: fileIdOrId,
          error: error.message || 'Failed to move file'
        });
      }
    }

    return {
      successful,
      failed,
      summary: {
        total: fileIds.length,
        successful: successful.length,
        failed: failed.length
      }
    };
  }

  /**
   * Bulk copy files to another folder
   */
  async bulkCopyFiles(
    sellerId: string,
    fileIds: string[],
    targetFolderId?: string
  ): Promise<{
    successful: any[];
    failed: any[];
    summary: { total: number; successful: number; failed: number };
  }> {
    // Verify seller exists
    const seller = await this.prisma.sellerAccount.findUnique({
      where: { id: sellerId }
    });

    if (!seller) {
      throw new NotFoundException('Seller not found');
    }

    // Validate target folder if provided
    let targetFolder = null;
    if (targetFolderId) {
      targetFolder = await this.prisma.mediaFolder.findFirst({
        where: {
          sellerId: sellerId,
          OR: [
            { id: targetFolderId },
            { folderId: targetFolderId }
          ]
        }
      });

      if (!targetFolder) {
        throw new NotFoundException('Target folder not found');
      }
    }

    const successful: any[] = [];
    const failed: any[] = [];

    // Process each file
    for (const fileIdOrId of fileIds) {
      try {
        // Find original file
        const originalFile = await this.prisma.mediaFile.findFirst({
          where: {
            sellerId: sellerId,
            OR: [
              { fileId: fileIdOrId },
              { id: fileIdOrId }
            ]
          }
        });

        if (!originalFile) {
          failed.push({
            fileId: fileIdOrId,
            error: 'File not found'
          });
          continue;
        }

        // Copy file in S3
        const copyResult = await this.mediaS3Service.copyMediaFile(
          originalFile.s3Key,
          seller.partnerId,
          originalFile.originalName,
          originalFile.fileType as 'IMAGE' | 'VIDEO',
          originalFile.isPublic,
          originalFile.mimeType
        );

        // Create new database record
        const copiedFile = await this.prisma.mediaFile.create({
          data: {
            fileId: this.generateFileId(),
            originalName: originalFile.originalName,
            fileName: copyResult.fileName,
            fileSize: originalFile.fileSize,
            mimeType: originalFile.mimeType,
            fileType: originalFile.fileType,
            s3Key: copyResult.s3Key,
            s3Url: copyResult.s3Url,
            sellerId: sellerId,
            folderId: targetFolder ? targetFolder.id : null,
            isPublic: originalFile.isPublic,
            tags: originalFile.tags,
            altText: originalFile.altText,
            width: originalFile.width,
            height: originalFile.height,
            duration: originalFile.duration,
            processingStatus: 'COMPLETED'
          },
          include: {
            folder: {
              select: {
                name: true
              }
            }
          }
        });

        successful.push({
          originalFileId: originalFile.fileId,
          newFileId: copiedFile.fileId,
          fileName: copiedFile.originalName,
          toFolder: copiedFile.folderId,
          toFolderName: copiedFile.folder?.name || 'Root',
          s3Url: await this.resolveFileUrl(copiedFile.s3Key, copiedFile.isPublic, copiedFile.s3Url)
        });

      } catch (error) {
        this.logger.error(`Failed to copy file ${fileIdOrId}: ${error.message}`, error.stack);
        failed.push({
          fileId: fileIdOrId,
          error: error.message || 'Failed to copy file'
        });
      }
    }

    return {
      successful,
      failed,
      summary: {
        total: fileIds.length,
        successful: successful.length,
        failed: failed.length
      }
    };
  }

  /**
   * Get media statistics for seller
   */
  async getMediaStats(sellerId: string): Promise<MediaStats> {
    try {
      const [
        totalFiles,
        totalFolders,
        imageCount,
        videoCount,
        publicFiles,
        privateFiles,
        usedInProducts,
        totalSizeResult
      ] = await Promise.all([
        this.prisma.mediaFile.count({ where: { sellerId } }),
        this.prisma.mediaFolder.count({ where: { sellerId } }),
        this.prisma.mediaFile.count({ where: { sellerId, fileType: 'IMAGE' } }),
        this.prisma.mediaFile.count({ where: { sellerId, fileType: 'VIDEO' } }),
        this.prisma.mediaFile.count({ where: { sellerId, isPublic: true } }),
        this.prisma.mediaFile.count({ where: { sellerId, isPublic: false } }),
        this.prisma.mediaFile.count({ where: { sellerId, isUsedInProducts: true } }),
        this.prisma.mediaFile.aggregate({
          where: { sellerId },
          _sum: { fileSize: true }
        })
      ]);

      return {
        totalFiles,
        totalFolders,
        totalSize: totalSizeResult._sum.fileSize || 0,
        imageCount,
        videoCount,
        publicFiles,
        privateFiles,
        usedInProducts
      };

    } catch (error) {
      this.logger.error(`Failed to get media stats: ${error.message}`, error.stack);
      throw new BadRequestException('Failed to get media statistics');
    }
  }
}