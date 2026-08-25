import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { BusinessReportReason } from '@prisma/client';
import {
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class CreateBusinessReportDto {
  @ApiProperty({ enum: BusinessReportReason })
  @IsEnum(BusinessReportReason)
  reason: BusinessReportReason;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  details?: string;
}

export class BusinessReportDto {
  @ApiProperty()
  id: string;

  @ApiProperty({ enum: BusinessReportReason })
  reason: BusinessReportReason;

  @ApiPropertyOptional({ nullable: true })
  details: string | null;

  @ApiProperty()
  createdAt: Date;
}

export class BusinessReportResponseDto {
  @ApiProperty({ type: BusinessReportDto })
  report: BusinessReportDto;

  static create(row: {
    id: string;
    reason: BusinessReportReason;
    details: string | null;
    createdAt: Date;
  }): BusinessReportResponseDto {
    const dto = new BusinessReportResponseDto();
    dto.report = new BusinessReportDto();
    dto.report.id = row.id;
    dto.report.reason = row.reason;
    dto.report.details = row.details;
    dto.report.createdAt = row.createdAt;
    return dto;
  }
}
