import { BusinessType, FieldReviewStatus } from '@prisma/client';

/**
 * Business Type Review Info (shown when there's a pending change or rejection)
 */
export class BusinessTypeReviewInfo {
    status: FieldReviewStatus;
    submittedAt: Date;
    pendingBusinessType?: BusinessType;
    currentBusinessType?: BusinessType;

    // Pending WhatsApp submitted as part of this upgrade (not yet applied to live)
    // Shown during PENDING and REJECTED(48h) states — locked, not editable
    pendingWhatsappNumber?: string | null;

    // Rejection info (if rejected)
    rejectedAt?: Date;
    reasons?: string[];
    customReason?: string;
    autoRevertAt?: Date;
    hoursRemaining?: number;
    canResubmit?: boolean;
}

/**
 * Response DTO for business type (account management)
 */
export class BusinessTypeResponseDto {
    id: string;
    partnerId: string;
    storeId: string;

    // Current business type
    businessType: BusinessType | null;

    // Update status
    businessTypeStatus: 'ACTIVE' | 'PENDING_REVIEW' | 'REJECTED';
    businessTypeLastUpdatedAt: Date | null;
    businessTypeCanUpdateAfter: Date | null;
    canUpdateBusinessType: boolean;

    // Pending change details (if exists)
    businessTypeReviewInfo?: BusinessTypeReviewInfo;

    createdAt: Date;
    updatedAt: Date;
}
