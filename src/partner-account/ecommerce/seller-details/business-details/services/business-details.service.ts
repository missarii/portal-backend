import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../../../prisma/prisma.service';
import { S3Service } from '../../../../../common/services/s3.service';
import {
    BusinessDetailsResponseDto,
    SellerInfoData,
    CompanyInfoData,
    PersonInChargeData,
    BusinessTypeData,
} from '../dto/business-details-response.dto';
import { BusinessType, FieldReviewStatus } from '@prisma/client';

@Injectable()
export class BusinessDetailsService {
    constructor(
        private prisma: PrismaService,
        private s3Service: S3Service,
    ) {}

    /**
     * Get all business details in one call
     * Returns only relevant data based on business type
     */
    async getBusinessDetails(sellerId: string): Promise<BusinessDetailsResponseDto> {
        const businessDetails = await this.prisma.businessDetails.findUnique({
            where: { sellerId },
            include: {
                seller: {
                    include: {
                        store: true,
                    },
                },
            },
        });

        if (!businessDetails) {
            throw new NotFoundException('Business details not found');
        }

        const extractCodesFromFieldDecisions = (fieldDecisions: any): string[] => {
            if (!fieldDecisions) return [];
            return Object.values(fieldDecisions).flatMap((d: any) => {
                const reasons = d?.reasons ?? [];
                return (reasons as any[])
                    .map(r => (typeof r === 'string' ? r : r && (r.code ?? null)))
                    .filter(Boolean) as string[];
            });
        };

        const allCodes = [
            ...(businessDetails.pendingBusinessTypeReviewReasons || []),
            ...(businessDetails.pendingSellerInfoReviewReasons || []),
            ...(businessDetails.pendingCompanyInfoReviewReasons || []),
            ...(businessDetails.pendingPicReviewReasons || []),
            ...extractCodesFromFieldDecisions(businessDetails.pendingSellerInfoFieldDecisions),
            ...extractCodesFromFieldDecisions(businessDetails.pendingCompanyInfoFieldDecisions),
            ...extractCodesFromFieldDecisions(businessDetails.pendingPicFieldDecisions),
        ];
        const reasonsMap = await this.buildReasonsMap([...new Set(allCodes)]);

        const response: BusinessDetailsResponseDto = {
            id: businessDetails.id,
            partnerId: businessDetails.seller!.partnerId,
            storeId: businessDetails.seller!.store!.id,
            mobile: businessDetails.seller!.mobile,
            email: businessDetails.seller!.email,
            businessType: this.mapBusinessTypeData(businessDetails, reasonsMap),
            createdAt: businessDetails.createdAt,
            updatedAt: businessDetails.updatedAt,
        };

        // Add relevant data based on business type
        if (businessDetails.businessType === BusinessType.LOCAL_SELLER) {
            response.sellerInfo = await this.mapSellerInfoData(businessDetails, reasonsMap);
        } else if (businessDetails.businessType === BusinessType.COMPANY) {
            response.companyInfo = await this.mapCompanyInfoData(businessDetails, reasonsMap);
            response.personInCharge = await this.mapPersonInChargeData(businessDetails, reasonsMap);
        }

        return response;
    }

    private async buildReasonsMap(codes: string[] | any[]): Promise<Map<string, string>> {
        const raw = (codes || []).flatMap(c => (Array.isArray(c) ? c : [c]));
        const normalized = [...new Set(raw
            .map(c => (typeof c === 'string' ? c : c && (c.code ?? null)))
            .filter(Boolean))];
        if (!normalized.length) return new Map();
        const records = await this.prisma.rejectionReason.findMany({
            where: { code: { in: normalized }, isActive: true },
            select: { code: true, label: true },
        });
        return new Map(records.filter(r => r.code).map(r => [r.code!, r.label]));
    }

    private resolveReasons(codes: string[] | any[], map: Map<string, string>): string[] {
        const normalized = (codes || [])
            .map(c => (typeof c === 'string' ? c : c && (c.code ?? null)))
            .filter(Boolean) as string[];
        return normalized.map(code => map.get(code) ?? code);
    }

    private mapBusinessTypeData(businessDetails: any, reasonsMap: Map<string, string>): BusinessTypeData {
        const now = new Date();
        const canUpdateAfter = businessDetails.businessTypeCanUpdateAfter;
        const canUpdate = !canUpdateAfter || canUpdateAfter <= now;

        let status: 'ACTIVE' | 'PENDING_REVIEW' | 'REJECTED' = 'ACTIVE';
        if (businessDetails.pendingBusinessTypeReviewStatus === FieldReviewStatus.PENDING) {
            status = 'PENDING_REVIEW';
        } else if (businessDetails.pendingBusinessTypeReviewStatus === FieldReviewStatus.REJECTED) {
            status = 'REJECTED';
        }

        const data: BusinessTypeData = {
            businessType: businessDetails.businessType,
            businessTypeStatus: status,
            businessTypeLastUpdatedAt: businessDetails.businessTypeLastUpdatedAt,
            businessTypeCanUpdateAfter: businessDetails.businessTypeCanUpdateAfter,
            canUpdateBusinessType: canUpdate && status === 'ACTIVE',
        };

        // Add review info if pending or rejected
        if (status !== 'ACTIVE' && businessDetails.pendingBusinessTypeSubmittedAt) {
            const autoRevertAt = businessDetails.pendingBusinessTypeAutoRevertAt;
            const hoursRemaining = autoRevertAt
                ? Math.max(0, Math.ceil((autoRevertAt.getTime() - now.getTime()) / (1000 * 60 * 60)))
                : undefined;

            data.businessTypeReviewInfo = {
                status: businessDetails.pendingBusinessTypeReviewStatus,
                submittedAt: businessDetails.pendingBusinessTypeSubmittedAt,
                currentBusinessType: businessDetails.businessType,
                pendingBusinessType: businessDetails.pendingBusinessType,
                // Surface the pending WhatsApp so the UI can display it as locked during review
                pendingWhatsappNumber: businessDetails.pendingBusinessTypeWhatsappNumber ?? null,
                rejectedAt: businessDetails.pendingBusinessTypeReviewedAt,
                reasons: this.resolveReasons(businessDetails.pendingBusinessTypeReviewReasons || [], reasonsMap),
                customReason: businessDetails.pendingBusinessTypeCustomReason,
                autoRevertAt,
                hoursRemaining,
                canResubmit: status === 'REJECTED' && hoursRemaining! > 0,
            };
        }

        return data;
    }

    private async mapSellerInfoData(businessDetails: any, reasonsMap: Map<string, string>): Promise<SellerInfoData> {
        const now = new Date();
        const canUpdateAfter = businessDetails.sellerInfoCanUpdateAfter;
        const canUpdate = !canUpdateAfter || canUpdateAfter <= now;

        let status: 'ACTIVE' | 'PENDING_REVIEW' | 'REJECTED' = 'ACTIVE';
        if (businessDetails.pendingSellerInfoReviewStatus === FieldReviewStatus.PENDING) {
            status = 'PENDING_REVIEW';
        } else if (businessDetails.pendingSellerInfoReviewStatus === FieldReviewStatus.REJECTED) {
            status = 'REJECTED';
        }

        const sellerFields = ['sellerFullName', 'sellerIdType', 'sellerNicNumber', 'sellerPassportNumber', 'sellerNicFront', 'sellerNicBack', 'sellerPassport'];

        // WhatsApp is locked while a business type change is PENDING or within 48h REJECTED window
        const businessTypeChangeLocked =
            businessDetails.pendingBusinessTypeReviewStatus === FieldReviewStatus.PENDING ||
            (businessDetails.pendingBusinessTypeReviewStatus === FieldReviewStatus.REJECTED &&
                businessDetails.pendingBusinessTypeAutoRevertAt &&
                now < businessDetails.pendingBusinessTypeAutoRevertAt);

        const data: SellerInfoData = {
            sellerFullName: businessDetails.sellerFullName,
            sellerIdType: businessDetails.sellerIdType,
            sellerNicNumber: businessDetails.sellerNicNumber,
            sellerPassportNumber: businessDetails.sellerPassportNumber,
            sellerNicFrontUrl: businessDetails.sellerNicFrontUrl
                ? await this.s3Service.getSignedUrl(businessDetails.sellerNicFrontUrl)
                : null,
            sellerNicBackUrl: businessDetails.sellerNicBackUrl
                ? await this.s3Service.getSignedUrl(businessDetails.sellerNicBackUrl)
                : null,
            sellerPassportUrl: businessDetails.sellerPassportUrl
                ? await this.s3Service.getSignedUrl(businessDetails.sellerPassportUrl)
                : null,
            sellerWhatsappNumber: businessDetails.sellerWhatsappNumber,
            sellerWhatsappVerified: businessDetails.sellerWhatsappVerified,
            canUpdateSellerWhatsapp: !businessTypeChangeLocked,
            sellerInfoStatus: status,
            sellerInfoLastUpdatedAt: businessDetails.sellerInfoLastUpdatedAt,
            sellerInfoCanUpdateAfter: businessDetails.sellerInfoCanUpdateAfter,
            canUpdateSellerInfo: canUpdate && status === 'ACTIVE',
        };

        // Add review info if pending or rejected
        if (status !== 'ACTIVE' && businessDetails.pendingSellerInfoSubmittedAt) {
            const autoRevertAt = businessDetails.pendingSellerInfoAutoRevertAt;
            const hoursRemaining = autoRevertAt
                ? Math.max(0, Math.ceil((autoRevertAt.getTime() - now.getTime()) / (1000 * 60 * 60)))
                : undefined;

            data.sellerInfoReviewInfo = {
                status: businessDetails.pendingSellerInfoReviewStatus,
                submittedAt: businessDetails.pendingSellerInfoSubmittedAt,
                pendingFullName: businessDetails.pendingSellerFullName,
                pendingIdType: businessDetails.pendingSellerIdType,
                pendingNicNumber: businessDetails.pendingSellerNicNumber,
                pendingPassportNumber: businessDetails.pendingSellerPassportNumber,
                pendingNicFrontUrl: businessDetails.pendingSellerNicFrontUrl
                    ? await this.s3Service.getSignedUrl(businessDetails.pendingSellerNicFrontUrl)
                    : null,
                pendingNicBackUrl: businessDetails.pendingSellerNicBackUrl
                    ? await this.s3Service.getSignedUrl(businessDetails.pendingSellerNicBackUrl)
                    : null,
                pendingPassportUrl: businessDetails.pendingSellerPassportUrl
                    ? await this.s3Service.getSignedUrl(businessDetails.pendingSellerPassportUrl)
                    : null,
                originalFullName: businessDetails.sellerFullName,
                originalIdType: businessDetails.sellerIdType,
                originalNicNumber: businessDetails.sellerNicNumber,
                originalPassportNumber: businessDetails.sellerPassportNumber,
                rejectedAt: businessDetails.pendingSellerInfoReviewedAt,
                reasons: this.resolveReasonsFromFieldDecisions(
                    businessDetails.pendingSellerInfoFieldDecisions,
                    sellerFields,
                    reasonsMap,
                ),
                customReason: businessDetails.pendingSellerInfoCustomReason,
                autoRevertAt,
                hoursRemaining,
                canResubmit: status === 'REJECTED' && hoursRemaining! > 0,
            };
        }

        return data;
    }

    private resolveReasonsFromFieldDecisions(
        fieldDecisions: any,
        groupFields: string[],
        reasonsMap: Map<string, string>,
    ): string[] {
        if (!fieldDecisions) return [];
        const codes = groupFields
            .filter(f => fieldDecisions[f]?.status === 'REJECTED')
            .flatMap(f => {
                const reasons = (fieldDecisions[f]?.reasons as any[]) ?? [];
                return reasons.map(r => (typeof r === 'string' ? r : r && (r.code ?? null))).filter(Boolean);
            });
        return [...new Set(codes)].map(code => reasonsMap.get(code) ?? code);
    }

    private async mapCompanyInfoData(businessDetails: any, reasonsMap: Map<string, string>): Promise<CompanyInfoData> {
        const now = new Date();
        const canUpdateAfter = businessDetails.companyInfoCanUpdateAfter;
        const canUpdate = !canUpdateAfter || canUpdateAfter <= now;

        let status: 'ACTIVE' | 'PENDING_REVIEW' | 'REJECTED' = 'ACTIVE';
        if (businessDetails.pendingCompanyInfoReviewStatus === FieldReviewStatus.PENDING) {
            status = 'PENDING_REVIEW';
        } else if (businessDetails.pendingCompanyInfoReviewStatus === FieldReviewStatus.REJECTED) {
            status = 'REJECTED';
        }

        const companyFields = ['legalName', 'legalForm', 'businessRegistrationNumber', 'businessRegistrationCert'];

        // WhatsApp is locked while a business type change is PENDING or within 48h REJECTED window
        const businessTypeChangeLocked =
            businessDetails.pendingBusinessTypeReviewStatus === FieldReviewStatus.PENDING ||
            (businessDetails.pendingBusinessTypeReviewStatus === FieldReviewStatus.REJECTED &&
                businessDetails.pendingBusinessTypeAutoRevertAt &&
                now < businessDetails.pendingBusinessTypeAutoRevertAt);

        const data: CompanyInfoData = {
            legalName: businessDetails.legalName,
            legalForm: businessDetails.legalForm,
            businessRegistrationNumber: businessDetails.businessRegistrationNumber,
            businessRegistrationCertUrl: businessDetails.businessRegistrationCertUrl
                ? await this.s3Service.getSignedUrl(businessDetails.businessRegistrationCertUrl)
                : null,
            businessWhatsappNumber: businessDetails.businessWhatsappNumber,
            businessWhatsappVerified: businessDetails.businessWhatsappVerified,
            canUpdateBusinessWhatsapp: !businessTypeChangeLocked,
            companyInfoStatus: status,
            companyInfoLastUpdatedAt: businessDetails.companyInfoLastUpdatedAt,
            companyInfoCanUpdateAfter: businessDetails.companyInfoCanUpdateAfter,
            canUpdateCompanyInfo: canUpdate && status === 'ACTIVE',
        };

        // Add review info if pending or rejected
        if (status !== 'ACTIVE' && businessDetails.pendingCompanyInfoSubmittedAt) {
            const autoRevertAt = businessDetails.pendingCompanyInfoAutoRevertAt;
            const hoursRemaining = autoRevertAt
                ? Math.max(0, Math.ceil((autoRevertAt.getTime() - now.getTime()) / (1000 * 60 * 60)))
                : undefined;

            data.companyInfoReviewInfo = {
                status: businessDetails.pendingCompanyInfoReviewStatus,
                submittedAt: businessDetails.pendingCompanyInfoSubmittedAt,
                pendingLegalName: businessDetails.pendingLegalName,
                pendingLegalForm: businessDetails.pendingLegalForm,
                pendingBusinessRegistrationNumber: businessDetails.pendingBusinessRegistrationNumber,
                pendingBusinessRegistrationCertUrl: businessDetails.pendingBusinessRegistrationCertUrl
                    ? await this.s3Service.getSignedUrl(businessDetails.pendingBusinessRegistrationCertUrl)
                    : null,
                originalLegalName: businessDetails.legalName,
                originalLegalForm: businessDetails.legalForm,
                originalBusinessRegistrationNumber: businessDetails.businessRegistrationNumber,
                originalBusinessRegistrationCertUrl: businessDetails.businessRegistrationCertUrl
                    ? await this.s3Service.getSignedUrl(businessDetails.businessRegistrationCertUrl)
                    : null,
                rejectedAt: businessDetails.pendingCompanyInfoReviewedAt,
                reasons: this.resolveReasonsFromFieldDecisions(
                    businessDetails.pendingCompanyInfoFieldDecisions,
                    companyFields,
                    reasonsMap,
                ),
                customReason: businessDetails.pendingCompanyInfoCustomReason,
                autoRevertAt,
                hoursRemaining,
                canResubmit: status === 'REJECTED' && hoursRemaining! > 0,
            };
        }

        return data;
    }

    private async mapPersonInChargeData(businessDetails: any, reasonsMap: Map<string, string>): Promise<PersonInChargeData> {
        const now = new Date();
        const canUpdateAfter = businessDetails.picCanUpdateAfter;
        const canUpdate = !canUpdateAfter || canUpdateAfter <= now;

        let status: 'ACTIVE' | 'PENDING_REVIEW' | 'REJECTED' = 'ACTIVE';
        if (businessDetails.pendingPicReviewStatus === FieldReviewStatus.PENDING) {
            status = 'PENDING_REVIEW';
        } else if (businessDetails.pendingPicReviewStatus === FieldReviewStatus.REJECTED) {
            status = 'REJECTED';
        }

        const picFields = ['picFullName', 'picIdType', 'picNicNumber', 'picPassportNumber', 'picNicFront', 'picNicBack', 'picPassport'];

        const data: PersonInChargeData = {
            picFullName: businessDetails.picFullName,
            picIdType: businessDetails.picIdType,
            picNicNumber: businessDetails.picNicNumber,
            picPassportNumber: businessDetails.picPassportNumber,
            picNicFrontUrl: businessDetails.picNicFrontUrl
                ? await this.s3Service.getSignedUrl(businessDetails.picNicFrontUrl)
                : null,
            picNicBackUrl: businessDetails.picNicBackUrl
                ? await this.s3Service.getSignedUrl(businessDetails.picNicBackUrl)
                : null,
            picPassportUrl: businessDetails.picPassportUrl
                ? await this.s3Service.getSignedUrl(businessDetails.picPassportUrl)
                : null,
            picStatus: status,
            picLastUpdatedAt: businessDetails.picLastUpdatedAt,
            picCanUpdateAfter: businessDetails.picCanUpdateAfter,
            canUpdatePic: canUpdate && status === 'ACTIVE',
        };

        // Add review info if pending or rejected
        if (status !== 'ACTIVE' && businessDetails.pendingPicSubmittedAt) {
            const autoRevertAt = businessDetails.pendingPicAutoRevertAt;
            const hoursRemaining = autoRevertAt
                ? Math.max(0, Math.ceil((autoRevertAt.getTime() - now.getTime()) / (1000 * 60 * 60)))
                : undefined;

            data.picReviewInfo = {
                status: businessDetails.pendingPicReviewStatus,
                submittedAt: businessDetails.pendingPicSubmittedAt,
                pendingFullName: businessDetails.pendingPicFullName,
                pendingIdType: businessDetails.pendingPicIdType,
                pendingNicNumber: businessDetails.pendingPicNicNumber,
                pendingPassportNumber: businessDetails.pendingPicPassportNumber,
                pendingNicFrontUrl: businessDetails.pendingPicNicFrontUrl
                    ? await this.s3Service.getSignedUrl(businessDetails.pendingPicNicFrontUrl)
                    : null,
                pendingNicBackUrl: businessDetails.pendingPicNicBackUrl
                    ? await this.s3Service.getSignedUrl(businessDetails.pendingPicNicBackUrl)
                    : null,
                pendingPassportUrl: businessDetails.pendingPicPassportUrl
                    ? await this.s3Service.getSignedUrl(businessDetails.pendingPicPassportUrl)
                    : null,
                originalFullName: businessDetails.picFullName,
                originalIdType: businessDetails.picIdType,
                originalNicNumber: businessDetails.picNicNumber,
                originalPassportNumber: businessDetails.picPassportNumber,
                rejectedAt: businessDetails.pendingPicReviewedAt,
                reasons: this.resolveReasonsFromFieldDecisions(
                    businessDetails.pendingPicFieldDecisions,
                    picFields,
                    reasonsMap,
                ),
                customReason: businessDetails.pendingPicCustomReason,
                autoRevertAt,
                hoursRemaining,
                canResubmit: status === 'REJECTED' && hoursRemaining! > 0,
            };
        }

        return data;
    }
}
