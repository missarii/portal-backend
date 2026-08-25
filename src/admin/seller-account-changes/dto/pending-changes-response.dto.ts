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
 * Unified pending change response
 * Represents any type of seller account change awaiting admin review
 */
export class PendingChangeDto {
    id: string;
    sellerId: string;
    partnerId: string;
    storeId: string;
    storeName: string; // Added: Actual store name
    sellerName: string;
    sellerEmail: string; // Added: Seller email
    sellerMobile: string; // Added: Seller mobile number
    changeType:
        | 'STORE_NAME'
        | 'COMPANY_INFO'
        | 'PERSON_IN_CHARGE'
        | 'SELLER_INFO'
        | 'BUSINESS_TYPE'
        | 'ADDRESS_DETAILS'
        | 'BANK_DETAILS';
    // Real review status of this change: PENDING (Update), APPROVED (Approved) or REJECTED (Rejection).
    // Previously this was hard-coded to 'PENDING' for every row, which is why a rejected change
    // could never be shown under "Rejection" and instead stayed looking "Approved".
    status: FieldReviewStatus;
    submittedAt: Date;
    // Review metadata (populated once the admin has acted on the change).
    reviewedAt?: Date | null;
    reviewedBy?: string | null;
    // Why a change was rejected (only meaningful when status === 'REJECTED').
    rejectionReasons?: string[]; // Reason codes (STORE_NAME / COMPANY_INFO / PIC / SELLER_INFO / BUSINESS_TYPE / BANK_DETAILS)
    rejectionReasonId?: string | null; // Reason id for address rejects (ADDRESS_DETAILS)
    customReason?: string | null; // Admin's free-text explanation
    changes: Record<string, any>; // Flexible object for different change types
}

/**
 * Pagination metadata
 */
export class PaginationDto {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
}

/**
 * Response for pending changes list
 */
export class PendingChangesListResponseDto {
    success: boolean;
    data: {
        changes: PendingChangeDto[];
        pagination: PaginationDto;
    };
}

/**
 * Approve change DTO
 */
export class ApproveChangeDto {
    adminNotes?: string;
}

/**
 * Reject change DTO
 */
export class RejectChangeDto {
    reasons: string[];
    customReason?: string;
    adminNotes?: string;
}

// ============================================
// FIELD-LEVEL REVIEW DTOs (Matching Registration Pattern)
// ============================================

/**
 * DTO for individual field review decision in account updates
 * Matches FieldReviewDecisionDto from registration system
 */
export class AccountUpdateFieldDecisionDto {
    @IsString()
    fieldName: string;

    @IsIn(['PENDING', 'APPROVED', 'REJECTED', 'EDIT_AND_APPROVE'])
    status: FieldReviewStatus | 'EDIT_AND_APPROVE';

    @IsOptional()
    @IsArray()
    @IsString({ each: true })
    rejectReasons?: string[]; // Legacy: reason codes

    @IsOptional()
    @IsArray()
    @IsString({ each: true })
    reasonIds?: string[]; // Preferred: RejectionReason IDs

    @IsOptional()
    @IsString()
    customReason?: string;

    @IsOptional()
    @IsString()
    editedValue?: string;
}

/**
 * DTO for reviewing a pending store name update.
 * Mirrors ReviewStoreDto from POST /admin/sellers/:sellerId/review/store.
 *
 * APPROVE:           { action: 'APPROVE' }
 * EDIT_AND_APPROVE:  { action: 'EDIT_AND_APPROVE', editedStoreName: 'New Name' }
 * REJECT:            { action: 'REJECT', storeNameReasonIds: ['uuid'], storeNameCustomReason?: 'text' }
 */
export class ReviewStoreNameUpdateDto {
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
 * DTO for reviewing business details updates
 * Handles: COMPANY_INFO, PERSON_IN_CHARGE, SELLER_INFO, BUSINESS_TYPE
 * Matches ReviewBusinessDetailsDto pattern from registration
 */
export class ReviewBusinessDetailsUpdateDto {
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => AccountUpdateFieldDecisionDto)
    fieldDecisions: AccountUpdateFieldDecisionDto[];

    @IsOptional()
    @IsString()
    notes?: string;
}

/**
 * DTO for reviewing bank details updates
 * Matches ReviewBankDetailsDto pattern from registration
 */
export class ReviewBankDetailsUpdateDto {
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => AccountUpdateFieldDecisionDto)
    fieldDecisions: AccountUpdateFieldDecisionDto[];

    @IsOptional()
    @IsString()
    notes?: string;
}

/**
 * DTO for reviewing address details updates (all 3 addresses as one unit)
 * Matches ReviewAddressDetailsDto pattern from registration
 *
 * APPROVE: { action: 'APPROVE' }
 * REJECT:  { action: 'REJECT', addressRejectReasonId: 'uuid', addressCustomReason?: 'text' }
 */
export class ReviewAddressDetailsUpdateDto {
    @IsEnum(['APPROVE', 'REJECT'])
    action: 'APPROVE' | 'REJECT';

    @IsOptional()
    @IsString()
    addressRejectReasonId?: string;

    @IsOptional()
    @IsString()
    addressCustomReason?: string;
}
