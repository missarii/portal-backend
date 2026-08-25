import { Injectable, Logger, NotFoundException, BadRequestException, ConflictException, Inject, forwardRef } from '@nestjs/common';
import { PrismaService } from '../../../../prisma/prisma.service';
import { S3Service } from '../../../../common/services/s3.service';
import { AddressDetailsService } from '../../seller-address-details/services/address-details.service';
import { SubmitBankDetailsDto, BankDetailsResponseDto } from '../dto';
import { BankDetailsStatus } from '@prisma/client';
import { SellerManagementService } from '../../../../admin/seller-management/services/seller-management.service';

@Injectable()
export class BankDetailsService {
    private readonly logger = new Logger(BankDetailsService.name);

    constructor(
        private prisma: PrismaService,
        private s3Service: S3Service,
        @Inject(forwardRef(() => AddressDetailsService))
        private addressDetailsService: AddressDetailsService,
        private sellerManagementService: SellerManagementService,
    ) { }

    /**
     * Create bank details with DISABLED status (called during seller signup)
     */
    async createBankDetailsDisabled(sellerId: string, partnerId: string, storeId: string): Promise<void> {
        try {
            await this.prisma.bankDetails.create({
                data: {
                    sellerId,
                    partnerId,
                    storeId,
                    status: BankDetailsStatus.DISABLED,
                },
            });

            this.logger.log(`Bank details created with DISABLED status for seller: ${sellerId}`);
        } catch (error) {
            this.logger.error(`Failed to create bank details: ${error.message}`, error.stack);
            throw new BadRequestException('Failed to create bank details');
        }
    }

    /**
     * Initialize bank details (DISABLED -> ACTIVE) when business details is submitted
     */
    async initializeBankDetails(sellerId: string): Promise<void> {
        try {
            const bankDetails = await this.prisma.bankDetails.findUnique({
                where: { sellerId },
            });

            if (!bankDetails) {
                throw new NotFoundException('Bank details not found');
            }

            // Only activate if currently DISABLED
            if (bankDetails.status === BankDetailsStatus.DISABLED) {
                await this.prisma.bankDetails.update({
                    where: { sellerId },
                    data: {
                        status: BankDetailsStatus.ACTIVE,
                    },
                });

                this.logger.log(`Bank details activated for seller: ${sellerId}`);
            }
        } catch (error) {
            this.logger.error(`Failed to initialize bank details: ${error.message}`, error.stack);
            // Don't throw error here - this is called as part of business details submission
            // We log the error but continue
        }
    }

    /**
     * Get bank details by seller ID
     */
    async getBankDetails(sellerId: string): Promise<BankDetailsResponseDto> {
        const seller = await this.prisma.sellerAccount.findUnique({
            where: { id: sellerId },
            select: { partnerId: true },
        });

        if (!seller) {
            throw new NotFoundException('Seller account not found');
        }

        const bankDetails = await this.prisma.bankDetails.findUnique({
            where: { sellerId },
            include: {
                bank: {
                    select: {
                        name: true,
                        bankCode: true,
                    },
                },
                branch: {
                    select: {
                        name: true,
                        branchCode: true,
                    },
                },
            },
        });

        if (!bankDetails) {
            throw new NotFoundException('Bank details not found');
        }

        return this.mapToResponse(bankDetails);
    }

    /**
     * Submit bank details
     */
    async submitBankDetails(
        sellerId: string,
        dto: SubmitBankDetailsDto,
        bankStatement: Express.Multer.File
    ): Promise<BankDetailsResponseDto> {
        // 1. Verify seller and get partner info
        const seller = await this.prisma.sellerAccount.findUnique({
            where: { id: sellerId },
            select: { partnerId: true },
        });

        if (!seller) {
            throw new NotFoundException('Seller account not found');
        }

        // 2. Get bank details and verify status
        const bankDetails = await this.prisma.bankDetails.findUnique({
            where: { sellerId },
        });

        if (!bankDetails) {
            throw new NotFoundException('Bank details not found');
        }

        // Only allow submission if status is ACTIVE or REJECTED
        if (bankDetails.status !== BankDetailsStatus.ACTIVE && bankDetails.status !== BankDetailsStatus.REJECTED) {
            throw new BadRequestException(
                `Cannot submit bank details. Current status: ${bankDetails.status}. Bank details must be in ACTIVE or REJECTED status.`
            );
        }

        const isResubmission = bankDetails.status === BankDetailsStatus.REJECTED;

        // 3. Validate bank statement file
        if (!bankStatement) {
            throw new BadRequestException('Bank statement is required');
        }

        // 4. Validate account number uniqueness (excluding current record)
        const existingAccount = await this.prisma.bankDetails.findFirst({
            where: {
                accountNumber: dto.accountNumber,
                NOT: {
                    sellerId: sellerId,
                },
            },
        });

        if (existingAccount) {
            throw new ConflictException('Unable to register this account number');
        }

        // 5. Validate bank exists
        const bank = await this.prisma.bank.findUnique({
            where: { id: dto.bankId },
        });

        if (!bank) {
            throw new BadRequestException('Invalid bank selected');
        }

        // 6. Validate branch exists and belongs to the bank
        const branch = await this.prisma.branch.findFirst({
            where: {
                id: dto.branchId,
                bankId: dto.bankId,
            },
        });

        if (!branch) {
            throw new BadRequestException('Invalid branch selected for the chosen bank');
        }

        // 7. Upload bank statement to S3
        let bankStatementUrl: string;
        try {
            bankStatementUrl = await this.s3Service.uploadBankStatement(bankStatement, seller.partnerId);
        } catch (error) {
            this.logger.error(`Bank statement upload failed: ${error.message}`, error.stack);
            throw new BadRequestException(`Bank statement upload failed: ${error.message}`);
        }

        // 8. Update bank details
        const updatedBankDetails = await this.prisma.bankDetails.update({
            where: { sellerId },
            data: {
                accountHolderName: dto.accountHolderName,
                accountNumber: dto.accountNumber,
                bankId: dto.bankId,
                branchId: dto.branchId,
                bankStatementUrl,
                status: isResubmission ? BankDetailsStatus.RESUBMITTED : BankDetailsStatus.PENDING,
                submittedAt: isResubmission ? bankDetails.submittedAt : new Date(),

                // Clear rejection reasons on resubmission
                ...(isResubmission && {
                    resubmittedAt: new Date(),
                    adminCommands: null,
                    accountHolderNameReviewStatus: 'PENDING',
                    accountHolderNameReviewReasons: [],
                    accountHolderNameCustomReason: null,
                    accountNumberReviewStatus: 'PENDING',
                    accountNumberReviewReasons: [],
                    accountNumberCustomReason: null,
                    bankNameReviewStatus: 'PENDING',
                    bankNameReviewReasons: [],
                    bankNameCustomReason: null,
                    branchNameReviewStatus: 'PENDING',
                    branchNameReviewReasons: [],
                    branchNameCustomReason: null,
                    bankStatementReviewStatus: 'PENDING',
                    bankStatementReviewReasons: [],
                    bankStatementCustomReason: null,
                }),
            },
            include: {
                bank: {
                    select: {
                        name: true,
                        bankCode: true,
                    },
                },
                branch: {
                    select: {
                        name: true,
                        branchCode: true,
                    },
                },
            },
        });

        // 9. Activate address details (DISABLED -> ACTIVE) - only for initial submission
        if (!isResubmission) {
            await this.addressDetailsService.initializeAddressDetails(sellerId);
        }

        this.logger.log(`Bank details ${isResubmission ? 're-submitted' : 'submitted'} for seller: ${sellerId}`);

        // Recalculate registration status after submission
        try {
            await this.sellerManagementService.recalculateRegistrationStatus(sellerId);
        } catch (err) {
            this.logger.error(`Failed to recalculate registration status: ${err.message}`);
        }

        return this.mapToResponse(updatedBankDetails);
    }

    /**
     * Map to response DTO
     */
    private mapToResponse(bankDetails: any): BankDetailsResponseDto {
        return {
            id: bankDetails.id,
            partnerId: bankDetails.partnerId,
            storeId: bankDetails.storeId,
            accountHolderName: bankDetails.accountHolderName,
            accountNumber: bankDetails.accountNumber,

            // Bank details
            bankId: bankDetails.bankId,
            bankName: bankDetails.bank?.name,
            bankCode: bankDetails.bank?.bankCode,

            // Branch details
            branchId: bankDetails.branchId,
            branchName: bankDetails.branch?.name,
            branchCode: bankDetails.branch?.branchCode,

            bankStatementUrl: bankDetails.bankStatementUrl,
            status: bankDetails.status,
            adminCommands: bankDetails.adminCommands,

            createdAt: bankDetails.createdAt,
            updatedAt: bankDetails.updatedAt,
            submittedAt: bankDetails.submittedAt,
            approvedAt: bankDetails.approvedAt,
            rejectedAt: bankDetails.rejectedAt,
        };
    }
}
