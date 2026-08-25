import { BusinessType, IdType, BusinessDetailsStatus } from '@prisma/client';

export class BusinessDetailsResponseDto {
    id: string;
    partnerId: string;
    storeId: string;
    businessType: BusinessType | null;

    // Local Seller fields
    sellerFullName: string | null;
    sellerIdType: IdType | null;
    sellerNicNumber: string | null;
    sellerPassportNumber: string | null;
    sellerNicFrontUrl: string | null;
    sellerNicBackUrl: string | null;
    sellerPassportUrl: string | null;
    sellerWhatsappNumber: string | null;
    sellerWhatsappVerified: boolean;

    // Company fields
    legalName: string | null;
    legalForm: string | null;
    businessRegistrationNumber: string | null;
    businessRegistrationCertUrl: string | null;
    picFullName: string | null;
    picIdType: IdType | null;
    picNicNumber: string | null;
    picPassportNumber: string | null;
    picNicFrontUrl: string | null;
    picNicBackUrl: string | null;
    picPassportUrl: string | null;
    businessWhatsappNumber: string | null;
    businessWhatsappVerified: boolean;

    // Status and timestamps
    status: BusinessDetailsStatus;
    createdAt: Date;
    updatedAt: Date;
    submittedAt: Date | null;
    approvedAt: Date | null;
    rejectedAt: Date | null;
}
