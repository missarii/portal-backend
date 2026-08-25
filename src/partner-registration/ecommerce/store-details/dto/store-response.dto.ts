/**
 * Response DTO for store details
 */
export class CategoryResponse {
    id: string;
    name: string;
    slug: string;
    iconUrl: string | null;
}

export class StoreResponseDto {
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
    status: string;
    createdAt: Date;
    updatedAt: Date;
    submittedAt: Date | null;
    approvedAt: Date | null;
    rejectedAt: Date | null;
}

/**
 * Response for store submission
 */
export class StoreSubmissionResponseDto {
    success: boolean;
    message: string;
    store: StoreResponseDto;
}

/**
 * Response for registration status
 */
export class RegistrationStatusResponseDto {
    partnerId: string;
    accountStatus: {
        isCreated: boolean;
        status?: string;
        createdAt: Date;
    };
    verificationStatus: {
        mobileVerified: boolean;
        emailVerified: boolean;
        status?: string;
    };
    storeDetailsStatus: {
        isInitialized: boolean;
        storeId: string | null;
        storeName: string | null;
        status: string | null;
        submittedAt: Date | null;
        approvedAt: Date | null;
        rejectedAt: Date | null;
        adminComments: any | null;
    };
    businessDetailsStatus: {
        isInitialized: boolean;
        businessType: string | null;
        status: string | null;
        submittedAt: Date | null;
        approvedAt: Date | null;
        rejectedAt: Date | null;
        adminComments: any | null;
    };
    bankDetailsStatus: {
        isInitialized: boolean;
        accountNumber: string | null;
        status: string | null;
        submittedAt: Date | null;
        approvedAt: Date | null;
        rejectedAt: Date | null;
        adminComments: any | null;
    };
    addressDetailsStatus: {
        isInitialized: boolean;
        status: string | null;
        submittedAt: Date | null;
        approvedAt: Date | null;
        rejectedAt: Date | null;
        adminComments: any | null;
    };
    overallStatus: {
        isRegistrationComplete: boolean;
        nextStep: string | null;
    };
}
