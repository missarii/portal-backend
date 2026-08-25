import { FieldReviewStatus } from '@prisma/client';

/**
 * Combined Business Details Response
 * Returns all business-related information in one call
 * Intelligently shows only relevant data based on business type
 */

// ==================== Seller Info (LOCAL_SELLER) ====================

export class SellerInfoReviewInfo {
    status: FieldReviewStatus;
    submittedAt: Date;
    pendingFullName?: string;
    pendingIdType?: string;
    pendingNicNumber?: string;
    pendingPassportNumber?: string;
    pendingNicFrontUrl?: string | null;
    pendingNicBackUrl?: string | null;
    pendingPassportUrl?: string | null;
    originalFullName?: string;
    originalIdType?: string;
    originalNicNumber?: string | null;
    originalPassportNumber?: string | null;
    rejectedAt?: Date;
    reasons?: string[];
    customReason?: string;
    autoRevertAt?: Date;
    hoursRemaining?: number;
    canResubmit?: boolean;
}

export class SellerInfoData {
    sellerFullName: string | null;
    sellerIdType: string | null;
    sellerNicNumber: string | null;
    sellerPassportNumber: string | null;
    sellerNicFrontUrl: string | null;
    sellerNicBackUrl: string | null;
    sellerPassportUrl: string | null;
    sellerWhatsappNumber: string | null;
    sellerWhatsappVerified: boolean;
    // false when a business type change is PENDING or in 48h REJECTED window
    canUpdateSellerWhatsapp: boolean;
    sellerInfoStatus: 'ACTIVE' | 'PENDING_REVIEW' | 'REJECTED';
    sellerInfoLastUpdatedAt: Date | null;
    sellerInfoCanUpdateAfter: Date | null;
    canUpdateSellerInfo: boolean;
    sellerInfoReviewInfo?: SellerInfoReviewInfo;
}

// ==================== Company Info (COMPANY) ====================

export class CompanyInfoReviewInfo {
    status: FieldReviewStatus;
    submittedAt: Date;
    pendingLegalName?: string;
    pendingLegalForm?: string;
    pendingBusinessRegistrationNumber?: string;
    pendingBusinessRegistrationCertUrl?: string | null;
    originalLegalName?: string;
    originalLegalForm?: string;
    originalBusinessRegistrationNumber?: string;
    originalBusinessRegistrationCertUrl?: string | null;
    rejectedAt?: Date;
    reasons?: string[];
    customReason?: string;
    autoRevertAt?: Date;
    hoursRemaining?: number;
    canResubmit?: boolean;
}

export class CompanyInfoData {
    legalName: string | null;
    legalForm: string | null;
    businessRegistrationNumber: string | null;
    businessRegistrationCertUrl: string | null;
    businessWhatsappNumber: string | null;
    businessWhatsappVerified: boolean;
    // false when a business type change is PENDING or in 48h REJECTED window
    canUpdateBusinessWhatsapp: boolean;
    companyInfoStatus: 'ACTIVE' | 'PENDING_REVIEW' | 'REJECTED';
    companyInfoLastUpdatedAt: Date | null;
    companyInfoCanUpdateAfter: Date | null;
    canUpdateCompanyInfo: boolean;
    companyInfoReviewInfo?: CompanyInfoReviewInfo;
}

// ==================== Person in Charge (COMPANY) ====================

export class PersonInChargeReviewInfo {
    status: FieldReviewStatus;
    submittedAt: Date;
    pendingFullName?: string;
    pendingIdType?: string;
    pendingNicNumber?: string;
    pendingPassportNumber?: string;
    pendingNicFrontUrl?: string | null;
    pendingNicBackUrl?: string | null;
    pendingPassportUrl?: string | null;
    originalFullName?: string;
    originalIdType?: string;
    originalNicNumber?: string | null;
    originalPassportNumber?: string | null;
    rejectedAt?: Date;
    reasons?: string[];
    customReason?: string;
    autoRevertAt?: Date;
    hoursRemaining?: number;
    canResubmit?: boolean;
}

export class PersonInChargeData {
    picFullName: string | null;
    picIdType: string | null;
    picNicNumber: string | null;
    picPassportNumber: string | null;
    picNicFrontUrl: string | null;
    picNicBackUrl: string | null;
    picPassportUrl: string | null;
    picStatus: 'ACTIVE' | 'PENDING_REVIEW' | 'REJECTED';
    picLastUpdatedAt: Date | null;
    picCanUpdateAfter: Date | null;
    canUpdatePic: boolean;
    picReviewInfo?: PersonInChargeReviewInfo;
}

// ==================== Business Type ====================

export class BusinessTypeReviewInfo {
    status: FieldReviewStatus;
    submittedAt: Date;
    currentBusinessType?: string;
    pendingBusinessType?: string;
    // Pending business WhatsApp submitted as part of this upgrade — locked, not editable
    // Shown during PENDING and REJECTED (48h) states; null after auto-revert or approval
    pendingWhatsappNumber?: string | null;
    rejectedAt?: Date;
    reasons?: string[];
    customReason?: string;
    autoRevertAt?: Date;
    hoursRemaining?: number;
    canResubmit?: boolean;
}

export class BusinessTypeData {
    businessType: 'LOCAL_SELLER' | 'COMPANY';
    businessTypeStatus: 'ACTIVE' | 'PENDING_REVIEW' | 'REJECTED';
    businessTypeLastUpdatedAt: Date | null;
    businessTypeCanUpdateAfter: Date | null;
    canUpdateBusinessType: boolean;
    businessTypeReviewInfo?: BusinessTypeReviewInfo;
}

// ==================== Combined Response ====================

export class BusinessDetailsResponseDto {
    id: string;
    partnerId: string;
    storeId: string;

    // Seller account contact info (always present)
    mobile: string;
    email: string;

    // Business type (always present)
    businessType: BusinessTypeData;

    // Seller info (only if LOCAL_SELLER)
    sellerInfo?: SellerInfoData;

    // Company info (only if COMPANY)
    companyInfo?: CompanyInfoData;

    // Person in charge (only if COMPANY)
    personInCharge?: PersonInChargeData;

    createdAt: Date;
    updatedAt: Date;
}
