import { BankDetailsStatus } from '@prisma/client';

/**
 * Response DTO for bank details
 */
export class BankDetailsResponseDto {
    id: string;
    partnerId: string;
    storeId: string;
    accountHolderName?: string;
    accountNumber?: string;

    // Bank and Branch details
    bankId?: string;
    bankName?: string;
    bankCode?: string;

    branchId?: string;
    branchName?: string;
    branchCode?: string;

    bankStatementUrl?: string;
    status: BankDetailsStatus;
    adminCommands?: any;

    createdAt: Date;
    updatedAt: Date;
    submittedAt?: Date;
    approvedAt?: Date;
    rejectedAt?: Date;
}
