export interface MediaFolderResponse {
  id: string;
  folderId: string;
  name: string;
  description?: string;
  parentId?: string;
  isPublic: boolean;
  sortOrder: number;
  fileCount: number;
  subfolderCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface MediaFileResponse {
  id: string;
  fileId: string;
  originalName: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  fileType: 'IMAGE' | 'VIDEO';
  s3Url: string;
  thumbnailUrl?: string;
  width?: number;
  height?: number;
  duration?: number;
  folderId?: string;
  folderName?: string;
  isPublic: boolean;
  isUsedInProducts: boolean;
  usageCount: number;
  processingStatus: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
  processingError?: string;
  tags: string[];
  altText?: string;
  createdAt: Date;
  updatedAt: Date;
  lastAccessedAt?: Date;
}

export interface MediaUploadResult {
  file: MediaFileResponse;
  message: string;
}

export interface MediaFolderTree {
  id: string;
  folderId: string;
  name: string;
  description?: string;
  isPublic: boolean;
  fileCount: number;
  children: MediaFolderTree[];
  createdAt: Date;
}

export interface MediaStats {
  totalFiles: number;
  totalFolders: number;
  totalSize: number;
  imageCount: number;
  videoCount: number;
  publicFiles: number;
  privateFiles: number;
  usedInProducts: number;
}

export interface PaginatedMediaFiles {
  files: MediaFileResponse[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNext: boolean;
    hasPrev: boolean;
  };
}

export interface FileProcessingOptions {
  generateThumbnail: boolean;
  thumbnailSize?: {
    width: number;
    height: number;
  };
  extractMetadata: boolean;
}