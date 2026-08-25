import { IdType, FieldReviewStatus } from '@prisma/client';

/**
 * Seller Info Review Info (shown when there's a pending change or rejection)
 */
export class SellerInfoReviewInfo {
    status: FieldReviewStatus;
    submittedAt: Date;

    // Pending values
    pendingFullName?: string;
    pendingIdType?: IdType;
    pendingNicNumber?: string;
    pendingPassportNumber?: string;
    pendingNicFrontUrl?: string;
    pendingNicBackUrl?: string;
    pendingPassportUrl?: string;

    // Original values (for comparison)
    originalFullName?: string;
    originalIdType?: IdType;
    originalNicNumber?: string;
    originalPassportNumber?: string;

    // Rejection info (if rejected)
    rejectedAt?: Date;
    reasons?: string[];
    customReason?: string;
    autoRevertAt?: Date;
    hoursRemaining?: number;
    canResubmit?: boolean;
}

/**
 * Response DTO for seller info (LOCAL_SELLER account management)
 */
export class SellerInfoResponseDto {
    id: string;
    partnerId: string;
    storeId: string;

    // Current seller info
    sellerFullName: string | null;
    sellerIdType: IdType | null;
    sellerNicNumber: string | null;
    sellerPassportNumber: string | null;
    sellerNicFrontUrl: string | null;
    sellerNicBackUrl: string | null;
    sellerPassportUrl: string | null;
    sellerWhatsappNumber: string | null;
    sellerWhatsappVerified: boolean;

    // Update status
    sellerInfoStatus: 'ACTIVE' | 'PENDING_REVIEW' | 'REJECTED';
    sellerInfoLastUpdatedAt: Date | null;
    sellerInfoCanUpdateAfter: Date | null;
    canUpdateSellerInfo: boolean;

    // Pending change details (if exists)
    sellerInfoReviewInfo?: SellerInfoReviewInfo;

    createdAt: Date;
    updatedAt: Date;
}
