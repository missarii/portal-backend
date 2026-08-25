import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  UseGuards,
  Request,
  Query,
  HttpStatus,
  HttpCode
} from '@nestjs/common';
import { SellerJwtAuthGuard } from '../../partners-auth/ecommerce/guards/seller-jwt-auth.guard';
import { MediaCenterService } from '../services';
import { CreateFolderDto, UpdateFolderDto } from '../dto';

/**
 * Media Folders Controller
 * Handles folder management for seller media center
 * 
 * All endpoints require seller JWT authentication
 * 
 * Base path: /seller/media-center/folders
 */
@Controller('seller/media-center/folders')
@UseGuards(SellerJwtAuthGuard)
export class MediaFoldersController {
  constructor(private readonly mediaCenterService: MediaCenterService) {}

  /**
   * Create new folder
   * Creates a new folder in the media center for organizing files
   * Folders can be nested and help organize media files
   * 
   * POST /seller/media-center/folders
   */
  @Post()
  @HttpCode(HttpStatus.CREATED)
  async createFolder(
    @Request() req: any,
    @Body() createFolderDto: CreateFolderDto
  ) {
    const sellerId = req.user.id; // Get seller ID from JWT token
    const folder = await this.mediaCenterService.createFolder(sellerId, createFolderDto);

    return {
      success: true,
      message: 'Folder created successfully',
      data: folder
    };
  }

  /**
   * Get folder tree structure
   * Get the complete folder hierarchy for the seller with file counts
   * 
   * GET /seller/media-center/folders/tree
   */
  @Get('tree')
  async getFolderTree(@Request() req: any, @Query('search') search?: string) {
    const sellerId = req.user.id; // Get seller ID from JWT token
    const tree = await this.mediaCenterService.getFolderTree(sellerId, search);

    return {
      success: true,
      message: 'Folder tree retrieved successfully',
      data: tree
    };
  }

  /**
   * Update folder
   * Update folder name, description, or public status
   * 
   * PUT /seller/media-center/folders/:folderId
   */
  @Put(':folderId')
  async updateFolder(
    @Request() req: any,
    @Param('folderId') folderId: string,
    @Body() updateFolderDto: UpdateFolderDto
  ) {
    const sellerId = req.user.id; // Get seller ID from JWT token
    const folder = await this.mediaCenterService.updateFolder(sellerId, folderId, updateFolderDto);

    return {
      success: true,
      message: 'Folder updated successfully',
      data: folder
    };
  }

  /**
   * Delete folder
   * Delete folder and all its contents
   * Cannot delete if any files are being used in products
   * 
   * DELETE /seller/media-center/folders/:folderId
   */
  @Delete(':folderId')
  @HttpCode(HttpStatus.OK)
  async deleteFolder(
    @Request() req: any,
    @Param('folderId') folderId: string
  ) {
    const sellerId = req.user.id; // Get seller ID from JWT token
    const result = await this.mediaCenterService.deleteFolder(sellerId, folderId);

    return {
      success: true,
      message: result.message
    };
  }
}