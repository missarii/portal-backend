import { FieldReviewStatus } from '@prisma/client';

/**
 * Bank Details Review Info
 */
export class BankDetailsReviewInfo {
    status: FieldReviewStatus;
    submittedAt: Date;

    // Pending values
    pendingAccountHolderName?: string;
    pendingAccountNumber?: string;
    pendingBankId?: string;
    pendingBranchId?: string;
    pendingBankStatementUrl?: string;

    // Original values
    originalAccountHolderName?: string;
    originalAccountNumber?: string;
    originalBankId?: string;
    originalBranchId?: string;

    // Rejection info
    rejectedAt?: Date;
    reasons?: string[];
    customReason?: string;
    autoRevertAt?: Date;
    hoursRemaining?: number;
    canResubmit?: boolean;
}

/**
 * Response DTO for bank details (account management)
 */
export class BankDetailsResponseDto {
    id: string;
    partnerId: string;
    storeId: string;

    // Current bank details
    accountHolderName: string | null;
    accountNumber: string | null;
    bankId: string | null;
    bankName: string | null;
    branchId: string | null;
    branchName: string | null;
    bankStatementUrl: string | null;

    // Update status
    bankDetailsStatus: 'ACTIVE' | 'PENDING_REVIEW' | 'REJECTED';
    bankDetailsLastUpdatedAt: Date | null;
    bankDetailsCanUpdateAfter: Date | null;
    canUpdateBankDetails: boolean;

    // Pending change details
    bankDetailsReviewInfo?: BankDetailsReviewInfo;

    createdAt: Date;
    updatedAt: Date;
}
