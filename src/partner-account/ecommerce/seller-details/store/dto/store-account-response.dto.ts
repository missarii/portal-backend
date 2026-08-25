/**
 * Category Response DTO
 */
export class CategoryResponse {
    id: string;
    name: string;
    slug: string;
    iconUrl: string | null;
}

/**
 * Store Name Review Info (shown when there's a pending change or rejection)
 */
export class StoreNameReviewInfo {
    status: string;
    submittedAt: Date;
    pendingName?: string;
    originalName?: string;

    // Rejection info (if rejected)
    rejectedAt?: Date;
    reasons?: string[];
    customReason?: string;
    autoRevertAt?: Date;
    hoursRemaining?: number;
    canResubmit?: boolean;
}

/**
 * Store Account Response DTO
 * Returns complete store details for seller account management
 */
export class StoreAccountResponseDto {
    id: string;
    storeId: string;
    storeName: string | null;
    description: string | null;
    categories: CategoryResponse[];
    logo: string | null;
    banner: string | null;
    url: string | null;
    isHolidayMode: boolean;
    holidayModeStartDate: Date | null;
    holidayModeEndDate: Date | null;
    holidayModeAutoEnabled: boolean;
    status: string;

    // Store name update status
    storeNameStatus: 'ACTIVE' | 'PENDING_REVIEW' | 'REJECTED';
    storeNameLastUpdatedAt: Date | null;
    storeNameCanUpdateAfter: Date | null;
    canUpdateStoreName: boolean;

    // Pending store name change details (if exists)
    storeNameReviewInfo?: StoreNameReviewInfo;

    createdAt: Date;
    updatedAt: Date;
}
