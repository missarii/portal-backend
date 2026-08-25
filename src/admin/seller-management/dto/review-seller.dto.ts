import {
    IsEnum,
    IsOptional,
    IsString,
    IsArray,
    ValidateNested,
    IsIn,
} from 'class-validator';
import { Type } from 'class-transformer';
import { FieldReviewStatus } from '@prisma/client';

/**
 * DTO for reviewing store details
 */
export class ReviewStoreDto {
    @IsEnum(['APPROVE', 'REJECT', 'EDIT_AND_APPROVE'])
    action: 'APPROVE' | 'REJECT' | 'EDIT_AND_APPROVE';

    @IsOptional()
    @IsString()
    editedStoreName?: string;

    @IsOptional()
    @IsArray()
    @IsString({ each: true })
    storeNameRejectReasons?: string[];

    @IsOptional()
    @IsArray()
    @IsString({ each: true })
    storeNameReasonIds?: string[];

    @IsOptional()
    @IsString()
    storeNameCustomReason?: string;
}

/**
 * DTO for individual field review decision
 */
export class FieldReviewDecisionDto {
    @IsString()
    fieldName: string;

    @IsIn(['PENDING', 'APPROVED', 'REJECTED', 'EDIT_AND_APPROVE'])
    status: FieldReviewStatus | 'EDIT_AND_APPROVE';

    @IsOptional()
    @IsArray()
    @IsString({ each: true })
    rejectReasons?: string[];

    @IsOptional()
    @IsArray()
    @IsString({ each: true })
    reasonIds?: string[];

    @IsOptional()
    @IsString()
    customReason?: string;

    @IsOptional()
    @IsString()
    editedValue?: string;
}

/**
 * DTO for reviewing business details
 */
export class ReviewBusinessDetailsDto {
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => FieldReviewDecisionDto)
    fieldDecisions: FieldReviewDecisionDto[];

    @IsOptional()
    @IsString()
    notes?: string;
}

/**
 * DTO for reviewing bank details
 */
export class ReviewBankDetailsDto {
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => FieldReviewDecisionDto)
    fieldDecisions: FieldReviewDecisionDto[];

    @IsOptional()
    @IsString()
    notes?: string;
}

/**
 * DTO for reviewing address details.
 * Supports both:
 *  - Legacy whole-section approve/reject via `action`
 *  - Field-level decisions via `fieldDecisions` (supports EDIT_AND_APPROVE
 *    for address line 1 / line 2 on business, warehouse & return addresses)
 */
export class ReviewAddressDetailsDto {
    @IsOptional()
    @IsEnum(['APPROVE', 'REJECT'])
    action?: 'APPROVE' | 'REJECT';

    @IsOptional()
    @IsString()
    addressRejectReasonId?: string;

    @IsOptional()
    @IsString()
    addressCustomReason?: string;

    @IsOptional()
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => FieldReviewDecisionDto)
    fieldDecisions?: FieldReviewDecisionDto[];

    @IsOptional()
    @IsString()
    notes?: string;
}

/**
 * DTO for completing the full review
 */
export class CompleteReviewDto {
    @IsEnum(['APPROVE', 'REJECT'])
    finalDecision: 'APPROVE' | 'REJECT';

    @IsOptional()
    @IsString()
    notes?: string;
}
