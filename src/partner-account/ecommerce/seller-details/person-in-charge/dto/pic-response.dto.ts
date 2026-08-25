import { IdType, FieldReviewStatus } from '@prisma/client';

/**
 * PIC Review Info (shown when there's a pending change or rejection)
 */
export class PicReviewInfo {
    status: FieldReviewStatus;
    submittedAt: Date;

    // Pending values
    pendingPicFullName?: string;
    pendingPicIdType?: IdType;
    pendingPicNicNumber?: string;
    pendingPicPassportNumber?: string;
    pendingPicNicFrontUrl?: string;
    pendingPicNicBackUrl?: string;
    pendingPicPassportUrl?: string;

    // Original values (for comparison)
    originalPicFullName?: string;
    originalPicIdType?: IdType;
    originalPicNicNumber?: string;
    originalPicPassportNumber?: string;

    // Rejection info (if rejected)
    rejectedAt?: Date;
    reasons?: string[];
    customReason?: string;
    autoRevertAt?: Date;
    hoursRemaining?: number;
    canResubmit?: boolean;
}

/**
 * Response DTO for person in charge (COMPANY account management)
 */
export class PicResponseDto {
    id: string;
    partnerId: string;
    storeId: string;

    // Current PIC info
    picFullName: string | null;
    picIdType: IdType | null;
    picNicNumber: string | null;
    picPassportNumber: string | null;
    picNicFrontUrl: string | null;
    picNicBackUrl: string | null;
    picPassportUrl: string | null;

    // Update status
    picStatus: 'ACTIVE' | 'PENDING_REVIEW' | 'REJECTED';
    picLastUpdatedAt: Date | null;
    picCanUpdateAfter: Date | null;
    canUpdatePic: boolean;

    // Pending change details (if exists)
    picReviewInfo?: PicReviewInfo;

    createdAt: Date;
    updatedAt: Date;
}
