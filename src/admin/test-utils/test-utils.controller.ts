import {
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
} from '@nestjs/common';
import { TestUtilsService } from './test-utils.service';

/**
 * Test Utils Controller (TESTING ONLY)
 * Provides unrestricted, unauthenticated endpoints for dev/test purposes.
 */
@Controller('admin/test-utils')
export class TestUtilsController {
  constructor(private readonly testUtilsService: TestUtilsService) {}

  /**
   * Get buyer details by email (no restrictions)
   * GET /admin/test-utils/buyer/email/:email
   */
  @Get('buyer/email/:email')
  @HttpCode(HttpStatus.OK)
  getBuyerByEmail(@Param('email') email: string) {
    return this.testUtilsService.getBuyerByEmail(email);
  }

  /**
   * Get buyer details by phone (no restrictions)
   * GET /admin/test-utils/buyer/phone/:phone
   */
  @Get('buyer/phone/:phone')
  @HttpCode(HttpStatus.OK)
  getBuyerByPhone(@Param('phone') phone: string) {
    return this.testUtilsService.getBuyerByPhone(phone);
  }

  /**
   * Get seller details by email (no restrictions)
   * GET /admin/test-utils/seller/email/:email
   */
  @Get('seller/email/:email')
  @HttpCode(HttpStatus.OK)
  getSellerByEmail(@Param('email') email: string) {
    return this.testUtilsService.getSellerByEmail(email);
  }

  /**
   * Get seller details by phone (no restrictions)
   * GET /admin/test-utils/seller/phone/:phone
   */
  @Get('seller/phone/:phone')
  @HttpCode(HttpStatus.OK)
  getSellerByPhone(@Param('phone') phone: string) {
    return this.testUtilsService.getSellerByPhone(phone);
  }

  /**
   * Delete a buyer by CUID (no restrictions)
   * DELETE /admin/test-utils/buyer/:id
   */
  @Delete('buyer/:id')
  @HttpCode(HttpStatus.OK)
  deleteBuyer(@Param('id') id: string) {
    return this.testUtilsService.deleteBuyer(id);
  }

  /**
   * Delete a seller by CUID (no restrictions)
   * DELETE /admin/test-utils/seller/:id
   */
  @Delete('seller/:id')
  @HttpCode(HttpStatus.OK)
  deleteSeller(@Param('id') id: string) {
    return this.testUtilsService.deleteSeller(id);
  }

  /**
   * Delete a buyer by email (no restrictions)
   * DELETE /admin/test-utils/buyer/email/:email
   */
  @Delete('buyer/email/:email')
  @HttpCode(HttpStatus.OK)
  deleteBuyerByEmail(@Param('email') email: string) {
    return this.testUtilsService.deleteBuyerByEmail(email);
  }
}
