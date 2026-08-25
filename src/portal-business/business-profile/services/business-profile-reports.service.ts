import { ConflictException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import {
  BusinessReportResponseDto,
  CreateBusinessReportDto,
} from '../dto/create-business-report.dto';
import { BusinessProfileListingService } from './business-profile-listing.service';

@Injectable()
export class BusinessProfileReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly listing: BusinessProfileListingService,
  ) {}

  async create(
    userId: string,
    businessId: string,
    dto: CreateBusinessReportDto,
  ): Promise<BusinessReportResponseDto> {
    const business = await this.listing.requireApproved(businessId);
    try {
      const row = await this.prisma.businessReport.create({
        data: {
          businessId: business.id,
          reporterUserId: userId,
          reason: dto.reason,
          details: dto.details?.trim() || null,
        },
        select: {
          id: true,
          reason: true,
          details: true,
          createdAt: true,
        },
      });
      return BusinessReportResponseDto.create(row);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('You have already reported this business');
      }
      throw error;
    }
  }
}
