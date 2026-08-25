import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  Request,
  HttpStatus,
  HttpCode,
  UseInterceptors,
  UploadedFile,
  UploadedFiles,
  ParseFilePipe,
  MaxFileSizeValidator,
  BadRequestException
} from '@nestjs/common';
import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
import { SellerJwtAuthGuard } from '../../partners-auth/ecommerce/guards/seller-jwt-auth.guard';
import { MediaCenterService } from '../services';
import { UploadFileDto, UpdateFileDto, MediaQueryDto, BulkMoveFilesDto, BulkCopyFilesDto } from '../dto';
import { FileMimeTypeValidator } from '../validators/file-mime-type.validator';

/**
 * Media Files Controller
 * Handles file management for seller media center
 * 
 * All endpoints require seller JWT authentication
 * 
 * Base path: /seller/media-center/files
 */
@Controller('seller/media-center/files')
@UseGuards(SellerJwtAuthGuard)
export class MediaFilesController {
  constructor(private readonly mediaCenterService: MediaCenterService) {}

  /**
   * Upload media file
   * Upload an image or video file to the media center
   * Supports JPEG, PNG, WEBP, GIF images and MP4 videos
   *
   * POST /seller/media-center/files/upload
   */
  @Post('upload')
  @HttpCode(HttpStatus.CREATED)
  @UseInterceptors(FileInterceptor('file'))
  async uploadFile(
    @Request() req: any,
    @UploadedFile(
      new ParseFilePipe({
        validators: [
          new MaxFileSizeValidator({ 
            maxSize: 20 * 1024 * 1024, // 20MB max for videos
            message: 'File size must be under 20MB'
          }),
          new FileMimeTypeValidator([
            'image/jpeg',
            'image/jpg',
            'image/png',
            'image/webp',
            'image/gif',
            'video/mp4' // Only MP4 supported for consistency
          ])
        ]
      })
    ) file: Express.Multer.File,
    @Body() uploadFileDto: UploadFileDto
  ) {
    const sellerId = req.user.id; // Get seller ID from JWT token
    const result = await this.mediaCenterService.uploadFile(sellerId, file, uploadFileDto);

    return {
      success: true,
      message: result.message,
      data: result.file
    };
  }

  /**
   * Upload multiple media files (bulk upload)
   * Upload up to 25 files at once
   * Images: max 10MB each, Videos: max 20MB each
   * 
   * POST /seller/media-center/files/bulk-upload
   */
  @Post('bulk-upload')
  @HttpCode(HttpStatus.CREATED)
  @UseInterceptors(FilesInterceptor('files', 25)) // Max 25 files
  async uploadFiles(
    @Request() req: any,
    @UploadedFiles(
      new ParseFilePipe({
        validators: [
          new MaxFileSizeValidator({ 
            maxSize: 20 * 1024 * 1024, // 20MB max per file
            message: 'Each file must be under 20MB'
          }),
          new FileMimeTypeValidator([
            'image/jpeg',
            'image/jpg',
            'image/png',
            'image/webp',
            'image/gif',
            'video/mp4' // Only MP4 supported for consistency
          ])
        ],
        fileIsRequired: false // Allow empty array
      })
    ) files: Express.Multer.File[],
    @Body() uploadFileDto: any
  ) {
    const sellerId = req.user.id; // Get seller ID from JWT token
    
    // Ensure files is an array and not empty
    const fileArray = Array.isArray(files) ? files : (files ? [files] : []);
    
    if (fileArray.length === 0) {
      throw new BadRequestException('No files provided');
    }
    
    const result = await this.mediaCenterService.uploadFiles(sellerId, fileArray, uploadFileDto);

    return {
      success: true,
      message: `Bulk upload completed: ${result.summary.successful} successful, ${result.summary.failed} failed`,
      data: result
    };
  }

  /**
   * Bulk move files to another folder
   * Move multiple files to a target folder or root (up to 100 files at once)
   *
   * POST /seller/media-center/files/bulk-move
   */
  @Post('bulk-move')
  @HttpCode(HttpStatus.OK)
  async bulkMoveFiles(
    @Request() req: any,
    @Body() bulkMoveDto: BulkMoveFilesDto
  ) {
    const sellerId = req.user.id; // Get seller ID from JWT token
    const result = await this.mediaCenterService.bulkMoveFiles(
      sellerId,
      bulkMoveDto.fileIds,
      bulkMoveDto.targetFolderId
    );

    return {
      success: true,
      message: `Bulk move completed: ${result.summary.successful} successful, ${result.summary.failed} failed`,
      data: result
    };
  }

  /**
   * Bulk copy files to another folder
   * Copy multiple files to a target folder or root (up to 50 files at once)
   * Creates duplicates in S3 with new file IDs
   *
   * POST /seller/media-center/files/bulk-copy
   */
  @Post('bulk-copy')
  @HttpCode(HttpStatus.CREATED)
  async bulkCopyFiles(
    @Request() req: any,
    @Body() bulkCopyDto: BulkCopyFilesDto
  ) {
    const sellerId = req.user.id; // Get seller ID from JWT token
    const result = await this.mediaCenterService.bulkCopyFiles(
      sellerId,
      bulkCopyDto.fileIds,
      bulkCopyDto.targetFolderId
    );

    return {
      success: true,
      message: `Bulk copy completed: ${result.summary.successful} successful, ${result.summary.failed} failed`,
      data: result
    };
  }

  /**
   * Get media files
   * Get paginated list of media files with filtering and search capabilities
   *
   * GET /seller/media-center/files
   */
  @Get()
  async getFiles(
    @Request() req: any,
    @Query() query: MediaQueryDto
  ) {
    const sellerId = req.user.id; // Get seller ID from JWT token
    const files = await this.mediaCenterService.getFiles(sellerId, query);

    return {
      success: true,
      message: 'Files retrieved successfully',
      data: files
    };
  }

  /**
   * Get media statistics
   * Get statistics about media files including counts, sizes, and usage
   * 
   * GET /seller/media-center/files/stats
   */
  @Get('stats')
  async getMediaStats(@Request() req: any) {
    const sellerId = req.user.id; // Get seller ID from JWT token
    const stats = await this.mediaCenterService.getMediaStats(sellerId);

    return {
      success: true,
      message: 'Statistics retrieved successfully',
      data: stats
    };
  }

  /**
   * Update media file
   * Update file metadata, move to different folder, or change visibility
   * 
   * PUT /seller/media-center/files/:fileId
   */
  @Put(':fileId')
  async updateFile(
    @Request() req: any,
    @Param('fileId') fileId: string,
    @Body() updateFileDto: UpdateFileDto
  ) {
    const sellerId = req.user.id; // Get seller ID from JWT token
    const file = await this.mediaCenterService.updateFile(sellerId, fileId, updateFileDto);

    return {
      success: true,
      message: 'File updated successfully',
      data: file
    };
  }

  /**
   * Delete media file
   * Delete media file from both database and S3 storage
   * Cannot delete if file is being used in products
   * 
   * DELETE /seller/media-center/files/:fileId
   */
  @Delete(':fileId')
  @HttpCode(HttpStatus.OK)
  async deleteFile(
    @Request() req: any,
    @Param('fileId') fileId: string
  ) {
    const sellerId = req.user.id; // Get seller ID from JWT token
    const result = await this.mediaCenterService.deleteFile(sellerId, fileId);

    return {
      success: true,
      message: result.message
    };
  }
}