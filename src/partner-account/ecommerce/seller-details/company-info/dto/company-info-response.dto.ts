import { FieldReviewStatus } from '@prisma/client';

/**
 * Company Info Review Info (shown when there's a pending change or rejection)
 */
export class CompanyInfoReviewInfo {
    status: FieldReviewStatus;
    submittedAt: Date;

    // Pending values
    pendingLegalName?: string;
    pendingLegalForm?: string;
    pendingBusinessRegistrationNumber?: string;
    pendingBusinessRegistrationCertUrl?: string;

    // Original values (for comparison)
    originalLegalName?: string;
    originalLegalForm?: string;
    originalBusinessRegistrationNumber?: string;
    originalBusinessRegistrationCertUrl?: string;

    // Rejection info (if rejected)
    rejectedAt?: Date;
    reasons?: string[];
    customReason?: string;
    autoRevertAt?: Date;
    hoursRemaining?: number;
    canResubmit?: boolean;
}

/**
 * Response DTO for company info (COMPANY account management)
 */
export class CompanyInfoResponseDto {
    id: string;
    partnerId: string;
    storeId: string;

    // Current company info
    legalName: string | null;
    legalForm: string | null;
    businessRegistrationNumber: string | null;
    businessRegistrationCertUrl: string | null;

    // Update status
    companyInfoStatus: 'ACTIVE' | 'PENDING_REVIEW' | 'REJECTED';
    companyInfoLastUpdatedAt: Date | null;
    companyInfoCanUpdateAfter: Date | null;
    canUpdateCompanyInfo: boolean;

    // Pending change details (if exists)
    companyInfoReviewInfo?: CompanyInfoReviewInfo;

    createdAt: Date;
    updatedAt: Date;
}
