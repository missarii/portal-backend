import {
    Injectable,
    BadRequestException,
    Logger,
} from '@nestjs/common';
import { PrismaService } from '../../../../../prisma/prisma.service';
import { S3Service } from '../../../../../common/services/s3.service';
import { UpdateBankDetailsDto } from '../dto/update-bank-details.dto';
import {
    BankDetailsResponseDto,
    BankDetailsReviewInfo,
} from '../dto/bank-details-response.dto';
import { FieldReviewStatus } from '@prisma/client';

@Injectable()
export class BankDetailsService {
    private readonly logger = new Logger(BankDetailsService.name);
    private readonly UPDATE_RESTRICTION_HOURS = 24;

    constructor(
        private prisma: PrismaService,
        private s3Service: S3Service,
    ) {}

    async getBankDetails(sellerId: string): Promise<BankDetailsResponseDto> {
        const bankDetails = await this.prisma.bankDetails.findUnique({
            where: { sellerId },
            include: {
                bank: { select: { id: true, name: true } },
                branch: { select: { id: true, name: true } },
                seller: {
                    select: {
                        partnerId: true,
                        store: { select: { storeId: true } },
                    },
                },
            },
        });

        if (!bankDetails) {
            throw new BadRequestException('Bank details not found');
        }

        return await this.mapToBankDetailsResponse(bankDetails);
    }

    async updateBankDetails(
        sellerId: string,
        dto: UpdateBankDetailsDto,
        file?: Express.Multer.File,
    ): Promise<{
        success: boolean;
        message: string;
        data: BankDetailsResponseDto;
    }> {
        const bankDetails = await this.prisma.bankDetails.findUnique({
            where: { sellerId },
        });

        if (!bankDetails) {
            throw new BadRequestException('Bank details not found');
        }

        // Check if there's already a pending change
        if (
            bankDetails.pendingBankDetailsReviewStatus ===
            FieldReviewStatus.PENDING
        ) {
            throw new BadRequestException(
                'You already have a pending bank details change awaiting admin review',
            );
        }

        // Check 24-hour restriction
        if (
            bankDetails.bankDetailsLastUpdatedAt &&
            bankDetails.pendingBankDetailsReviewStatus !==
                FieldReviewStatus.REJECTED
        ) {
            const now = new Date();
            const canUpdateAfter = bankDetails.bankDetailsCanUpdateAfter || now;

            if (now < canUpdateAfter) {
                const hoursRemaining = Math.ceil(
                    (canUpdateAfter.getTime() - now.getTime()) / (1000 * 60 * 60),
                );
                throw new BadRequestException(
                    `Bank details can only be updated once every ${this.UPDATE_RESTRICTION_HOURS} hours. You can update again in ${hoursRemaining} hours.`,
                );
            }
        }

        // Upload bank statement
        let statementUrl = bankDetails.pendingBankStatementUrl;
        if (file) {
            const seller = await this.prisma.sellerAccount.findUnique({
                where: { id: sellerId },
                select: { partnerId: true },
            });
            statementUrl = await this.s3Service.uploadBankStatement(file, seller!.partnerId);
        }

        // Create pending change
        const updated = await this.prisma.bankDetails.update({
            where: { sellerId },
            data: {
                pendingAccountHolderName: dto.accountHolderName,
                pendingAccountNumber: dto.accountNumber,
                pendingBankId: dto.bankId,
                pendingBranchId: dto.branchId,
                pendingBankStatementUrl: statementUrl,
                pendingBankDetailsSubmittedAt: new Date(),
                pendingBankDetailsReviewStatus: FieldReviewStatus.PENDING,
                pendingBankDetailsReviewReasons: [],
                pendingBankDetailsCustomReason: null,
                pendingBankDetailsReviewedAt: null,
                pendingBankDetailsReviewedBy: null,
                pendingBankDetailsAutoRevertAt: null,
            },
            include: {
                bank: { select: { id: true, name: true } },
                branch: { select: { id: true, name: true } },
                seller: {
                    select: {
                        partnerId: true,
                        store: { select: { storeId: true } },
                    },
                },
            },
        });

        this.logger.log(
            `Bank details update submitted for review: ${updated.seller.partnerId}`,
        );

        return {
            success: true,
            message: 'Bank details change submitted for admin review',
            data: await this.mapToBankDetailsResponse(updated),
        };
    }

    private async mapToBankDetailsResponse(bankDetails: any): Promise<BankDetailsResponseDto> {
        const now = new Date();
        const canUpdateAfter = bankDetails.bankDetailsCanUpdateAfter;
        const canUpdateByTime = !canUpdateAfter || now >= canUpdateAfter;

        let status: 'ACTIVE' | 'PENDING_REVIEW' | 'REJECTED' = 'ACTIVE';
        if (
            bankDetails.pendingBankDetailsReviewStatus ===
            FieldReviewStatus.PENDING
        ) {
            status = 'PENDING_REVIEW';
        } else if (
            bankDetails.pendingBankDetailsReviewStatus ===
            FieldReviewStatus.REJECTED
        ) {
            status = 'REJECTED';
        }

        let reviewInfo: BankDetailsReviewInfo | undefined;
        let hoursRemaining = 0;
        if (bankDetails.pendingBankDetailsReviewStatus) {
            reviewInfo = {
                status: bankDetails.pendingBankDetailsReviewStatus,
                submittedAt: bankDetails.pendingBankDetailsSubmittedAt!,
                pendingAccountHolderName: bankDetails.pendingAccountHolderName,
                pendingAccountNumber: bankDetails.pendingAccountNumber,
                pendingBankId: bankDetails.pendingBankId,
                pendingBranchId: bankDetails.pendingBranchId,
                pendingBankStatementUrl: bankDetails.pendingBankStatementUrl
                    ? await this.s3Service.getSignedUrl(bankDetails.pendingBankStatementUrl)
                    : null,
                originalAccountHolderName: bankDetails.accountHolderName,
                originalAccountNumber: bankDetails.accountNumber,
                originalBankId: bankDetails.bankId,
                originalBranchId: bankDetails.branchId,
            };

            if (
                bankDetails.pendingBankDetailsReviewStatus ===
                FieldReviewStatus.REJECTED
            ) {
                hoursRemaining = bankDetails.pendingBankDetailsAutoRevertAt
                    ? Math.max(
                          0,
                          Math.ceil(
                              (bankDetails.pendingBankDetailsAutoRevertAt.getTime() -
                                  now.getTime()) /
                                  (1000 * 60 * 60),
                          ),
                      )
                    : 0;

                reviewInfo.rejectedAt = bankDetails.pendingBankDetailsReviewedAt;
                reviewInfo.reasons = bankDetails.pendingBankDetailsReviewReasons;
                reviewInfo.customReason =
                    bankDetails.pendingBankDetailsCustomReason;
                reviewInfo.autoRevertAt = bankDetails.pendingBankDetailsAutoRevertAt;
                reviewInfo.hoursRemaining = hoursRemaining;
                reviewInfo.canResubmit = hoursRemaining > 0;
            }
        }

        // Determine if user can update based on status
        let canUpdate: boolean;
        if (status === 'PENDING_REVIEW') {
            canUpdate = false; // Cannot update while pending review
        } else if (status === 'REJECTED') {
            canUpdate = hoursRemaining > 0; // Can resubmit within 48h window
        } else {
            canUpdate = canUpdateByTime; // ACTIVE: check 24h cooldown
        }

        return {
            id: bankDetails.id,
            partnerId: bankDetails.seller.partnerId,
            storeId: bankDetails.seller.store.storeId,
            accountHolderName: bankDetails.accountHolderName,
            accountNumber: bankDetails.accountNumber,
            bankId: bankDetails.bankId,
            bankName: bankDetails.bank?.name || null,
            branchId: bankDetails.branchId,
            branchName: bankDetails.branch?.name || null,
            bankStatementUrl: bankDetails.bankStatementUrl
                ? await this.s3Service.getSignedUrl(bankDetails.bankStatementUrl)
                : null,
            bankDetailsStatus: status,
            bankDetailsLastUpdatedAt: bankDetails.bankDetailsLastUpdatedAt,
            bankDetailsCanUpdateAfter: bankDetails.bankDetailsCanUpdateAfter,
            canUpdateBankDetails: canUpdate,
            bankDetailsReviewInfo: reviewInfo,
            createdAt: bankDetails.createdAt,
            updatedAt: bankDetails.updatedAt,
        };
    }
}
