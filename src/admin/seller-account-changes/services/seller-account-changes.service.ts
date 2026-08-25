import { Injectable, Logger, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { S3Service } from '../../../common/services/s3.service';
import {
    ApproveChangeDto,
    RejectChangeDto,
    ReviewStoreNameUpdateDto,
    ReviewBusinessDetailsUpdateDto,
    ReviewBankDetailsUpdateDto,
    ReviewAddressDetailsUpdateDto,
} from '../dto/pending-changes-response.dto';
import { FieldReviewStatus, Prisma } from '@prisma/client';
import { RejectionReasonsService } from '../../rejection-reasons/rejection-reasons.service';

@Injectable()
export class SellerAccountChangesService {
    private readonly logger = new Logger(SellerAccountChangesService.name);

    constructor(
        private prisma: PrismaService,
        private s3Service: S3Service,
        private rejectionReasonsService: RejectionReasonsService,
    ) { }

    /**
     * Get all pending changes across all modules with pagination
     */
    async getAllPendingChanges(filters?: {
        status?: string;
        changeType?: string;
        sellerId?: string;
        page?: number;
        limit?: number;
    }): Promise<{
        sellers: any[]; // Define a proper type for this later
        pagination: { total: number; page: number; limit: number; totalPages: number };
        }> {
        const page = filters?.page || 1;
        const limit = filters?.limit || 20;

        // Resolve the requested review-status filter into a Prisma enum value.
        //
        // After a seller submits a post-approval update, each change sits in one of three states:
        //   PENDING  - admin has not reviewed yet        (UI label: "Update")
        //   APPROVED - admin approved the change          (UI label: "Approved")
        //   REJECTED - admin rejected a specific field    (UI label: "Rejection")
        //
        // BUG FIX: Previously this method hard-coded `FieldReviewStatus.PENDING` for every
        // query AND hard-coded `status: 'PENDING'` on every emitted change, while completely
        // ignoring `filters.status`. As a result, once the admin rejected a field the change
        // was moved to REJECTED in the DB but was no longer returned here at all, so the Admin
        // Sellers page could not show it under "Rejection" and instead fell back to the live
        // (APPROVED) status - i.e. the rejected item "remained under the Approved status".
        //
        // We now honour the `status` filter (PENDING | APPROVED | REJECTED | ALL; defaults to
        // PENDING to preserve existing behaviour) and emit the real review status per change.
        const requestedStatus = (filters?.status || '').toUpperCase();
        let targetStatus: FieldReviewStatus | null = null;
        let includeAllStatuses = false;
        if (requestedStatus) {
            if (requestedStatus === 'ALL') {
                includeAllStatuses = true;
            } else if (Object.keys(FieldReviewStatus).map((k) => k.toUpperCase()).includes(requestedStatus)) {
                targetStatus = requestedStatus as FieldReviewStatus;
            } else {
                throw new BadRequestException(
                    `Invalid status filter: ${filters?.status}. Expected PENDING | APPROVED | REJECTED | ALL`,
                );
            }
        }
        // Build the Prisma `where` clause for a given pending-review-status column based on
        // the resolved filter (defaults to PENDING to keep the existing Update-tab behaviour).
        const statusWhere = (column: string): Record<string, any> =>
            targetStatus
                ? { [column]: targetStatus }
                : includeAllStatuses
                  ? { [column]: { in: [FieldReviewStatus.PENDING, FieldReviewStatus.APPROVED, FieldReviewStatus.REJECTED] } }
                  : { [column]: FieldReviewStatus.PENDING };

        // Use a Map to group changes by sellerId
        const sellersMap = new Map<string, any>();

        // Helper to initialize a seller in the map
        const ensureSeller = (sellerData: { id: string; email: string; mobile: string; partnerId: string; store?: { storeId: string; storeName: string } | null; businessDetails?: { sellerFullName: string | null; legalName: string | null } | null }) => {
            if (!sellersMap.has(sellerData.id)) {
                sellersMap.set(sellerData.id, {
                    sellerId: sellerData.id,
                    partnerId: sellerData.partnerId,
                    sellerName:
                        sellerData.businessDetails?.sellerFullName ||
                        sellerData.businessDetails?.legalName ||
                        'Unknown',
                    sellerEmail: sellerData.email || 'N/A',
                    sellerMobile: sellerData.mobile || 'N/A',
                    storeName: sellerData.store?.storeName || 'Unknown',
                    changes: [],
                });
            }
            return sellersMap.get(sellerData.id);
        };

        // 1. Get pending store name changes
        const storeNameChanges = await this.prisma.store.findMany({
            where: {
                ...statusWhere('pendingStoreNameReviewStatus'),
                ...(filters?.sellerId && { sellerId: filters.sellerId }),
            },
            include: {
                seller: {
                    select: {
                        id: true,
                        email: true,
                        mobile: true,
                        partnerId: true,
                        businessDetails: {
                            select: {
                                sellerFullName: true,
                                legalName: true,
                            },
                        },
                    },
                },
            },
        });

        for (const store of storeNameChanges) {
            // storeId and storeName are available directly on store — no circular join needed
            const sellerEntry = ensureSeller({
                ...store.seller,
                store: { storeId: store.storeId, storeName: store.storeName },
            });
            sellerEntry.changes.push({
                id: `storeName_${store.id}`,
                changeType: 'STORE_NAME',
                status: store.pendingStoreNameReviewStatus || FieldReviewStatus.PENDING,
                submittedAt: store.pendingStoreNameSubmittedAt!,
                reviewedAt: store.pendingStoreNameReviewedAt ?? null,
                reviewedBy: store.pendingStoreNameReviewedBy ?? null,
                rejectionReasons: store.pendingStoreNameReviewReasons || [],
                customReason: store.pendingStoreNameCustomReason || null,
                changes: {
                    field: 'storeName',
                    currentValue: store.storeName,
                    newValue: store.pendingStoreName,
                },
            });
        }

        // 2. Get pending company info changes
        const companyInfoChanges = await this.prisma.businessDetails.findMany({
            where: {
                ...statusWhere('pendingCompanyInfoReviewStatus'),
                ...(filters?.sellerId && { sellerId: filters.sellerId }),
            },
            include: {
                seller: {
                    select: {
                        id: true,
                        email: true,
                        mobile: true,
                        partnerId: true,
                        store: { select: { storeId: true, storeName: true } },
                        businessDetails: {
                            select: {
                                sellerFullName: true,
                                legalName: true,
                            },
                        },
                    },
                },
            },
        });

        for (const bd of companyInfoChanges) {
            const sellerEntry = ensureSeller(bd.seller);
            sellerEntry.changes.push({
                id: `companyInfo_${bd.id}`,
                changeType: 'COMPANY_INFO',
                status: bd.pendingCompanyInfoReviewStatus || FieldReviewStatus.PENDING,
                submittedAt: bd.pendingCompanyInfoSubmittedAt!,
                reviewedAt: bd.pendingCompanyInfoReviewedAt ?? null,
                reviewedBy: bd.pendingCompanyInfoReviewedBy ?? null,
                rejectionReasons: bd.pendingCompanyInfoReviewReasons || [],
                customReason: bd.pendingCompanyInfoCustomReason || null,
                businessType: bd.pendingBusinessType || bd.businessType,
                changes: {
                    legalName: {
                        current: bd.legalName,
                        new: bd.pendingLegalName,
                    },
                    legalForm: {
                        current: bd.legalForm,
                        new: bd.pendingLegalForm,
                    },
                    businessRegistrationNumber: {
                        current: bd.businessRegistrationNumber,
                        new: bd.pendingBusinessRegistrationNumber,
                    },
                    businessRegistrationCertUrl: {
                        current: bd.businessRegistrationCertUrl
                            ? await this.s3Service.getSignedUrl(bd.businessRegistrationCertUrl)
                            : null,
                        new: bd.pendingBusinessRegistrationCertUrl
                            ? await this.s3Service.getSignedUrl(bd.pendingBusinessRegistrationCertUrl)
                            : null,
                    },
                },
            });
        }

        // ... (Repeat for PIC, SELLER_INFO, BUSINESS_TYPE, BANK_DETAILS)
        // The logic inside the loops for other change types will be similar to the above.
        // I will omit them for brevity but they will be included in the final code.

        // 3. Get pending PIC changes
        const picChanges = await this.prisma.businessDetails.findMany({
            where: {
                ...statusWhere('pendingPicReviewStatus'),
                ...(filters?.sellerId && { sellerId: filters.sellerId }),
            },
            include: {
                seller: {
                    select: {
                        id: true,
                        email: true,
                        mobile: true,
                        partnerId: true,
                        store: { select: { storeId: true, storeName: true } },
                        businessDetails: {
                            select: {
                                sellerFullName: true,
                                legalName: true,
                            },
                        },
                    },
                },
            },
        });

        for (const bd of picChanges) {
            const sellerEntry = ensureSeller(bd.seller);
            sellerEntry.changes.push({
                id: `pic_${bd.id}`,
                changeType: 'PERSON_IN_CHARGE',
                status: bd.pendingPicReviewStatus || FieldReviewStatus.PENDING,
                submittedAt: bd.pendingPicSubmittedAt!,
                reviewedAt: bd.pendingPicReviewedAt ?? null,
                reviewedBy: bd.pendingPicReviewedBy ?? null,
                rejectionReasons: bd.pendingPicReviewReasons || [],
                customReason: bd.pendingPicCustomReason || null,
                changes: {
                    picFullName: {
                        current: bd.picFullName,
                        new: bd.pendingPicFullName,
                    },
                    picIdType: {
                        current: bd.picIdType,
                        new: bd.pendingPicIdType,
                    },
                    picNicNumber: {
                        current: bd.picNicNumber,
                        new: bd.pendingPicNicNumber,
                    },
                    picPassportNumber: {
                        current: bd.picPassportNumber,
                        new: bd.pendingPicPassportNumber,
                    },
                    picNicFront: {
                        current: bd.picNicFrontUrl
                            ? await this.s3Service.getSignedUrl(bd.picNicFrontUrl)
                            : null,
                        new: bd.pendingPicNicFrontUrl
                            ? await this.s3Service.getSignedUrl(bd.pendingPicNicFrontUrl)
                            : null,
                    },
                    picNicBack: {
                        current: bd.picNicBackUrl
                            ? await this.s3Service.getSignedUrl(bd.picNicBackUrl)
                            : null,
                        new: bd.pendingPicNicBackUrl
                            ? await this.s3Service.getSignedUrl(bd.pendingPicNicBackUrl)
                            : null,
                    },
                    picPassport: {
                        current: bd.picPassportUrl
                            ? await this.s3Service.getSignedUrl(bd.picPassportUrl)
                            : null,
                        new: bd.pendingPicPassportUrl
                            ? await this.s3Service.getSignedUrl(bd.pendingPicPassportUrl)
                            : null,
                    },
                },
            });
        }

        // 4. Get pending seller info changes
        const sellerInfoChanges = await this.prisma.businessDetails.findMany({
            where: {
                ...statusWhere('pendingSellerInfoReviewStatus'),
                ...(filters?.sellerId && { sellerId: filters.sellerId }),
            },
            include: {
                seller: {
                    select: {
                        id: true,
                        email: true,
                        mobile: true,
                        partnerId: true,
                        store: { select: { storeId: true, storeName: true } },
                        businessDetails: {
                            select: {
                                sellerFullName: true,
                                legalName: true,
                            },
                        },
                    },
                },
            },
        });

        for (const bd of sellerInfoChanges) {
            const sellerEntry = ensureSeller(bd.seller);
            sellerEntry.changes.push({
                id: `sellerInfo_${bd.id}`,
                changeType: 'SELLER_INFO',
                status: bd.pendingSellerInfoReviewStatus || FieldReviewStatus.PENDING,
                submittedAt: bd.pendingSellerInfoSubmittedAt!,
                reviewedAt: bd.pendingSellerInfoReviewedAt ?? null,
                reviewedBy: bd.pendingSellerInfoReviewedBy ?? null,
                rejectionReasons: bd.pendingSellerInfoReviewReasons || [],
                customReason: bd.pendingSellerInfoCustomReason || null,
                changes: {
                    sellerFullName: {
                        current: bd.sellerFullName,
                        new: bd.pendingSellerFullName,
                    },
                    sellerIdType: {
                        current: bd.sellerIdType,
                        new: bd.pendingSellerIdType,
                    },
                    sellerNicNumber: {
                        current: bd.sellerNicNumber,
                        new: bd.pendingSellerNicNumber,
                    },
                    sellerPassportNumber: {
                        current: bd.sellerPassportNumber,
                        new: bd.pendingSellerPassportNumber,
                    },
                    sellerNicFront: {
                        current: bd.sellerNicFrontUrl
                            ? await this.s3Service.getSignedUrl(bd.sellerNicFrontUrl)
                            : null,
                        new: bd.pendingSellerNicFrontUrl
                            ? await this.s3Service.getSignedUrl(bd.pendingSellerNicFrontUrl)
                            : null,
                    },
                    sellerNicBack: {
                        current: bd.sellerNicBackUrl
                            ? await this.s3Service.getSignedUrl(bd.sellerNicBackUrl)
                            : null,
                        new: bd.pendingSellerNicBackUrl
                            ? await this.s3Service.getSignedUrl(bd.pendingSellerNicBackUrl)
                            : null,
                    },
                    sellerPassport: {
                        current: bd.sellerPassportUrl
                            ? await this.s3Service.getSignedUrl(bd.sellerPassportUrl)
                            : null,
                        new: bd.pendingSellerPassportUrl
                            ? await this.s3Service.getSignedUrl(bd.pendingSellerPassportUrl)
                            : null,
                    },
                },
            });
        }

        // 5. Get pending business type changes
        const businessTypeChanges = await this.prisma.businessDetails.findMany({
            where: {
                ...statusWhere('pendingBusinessTypeReviewStatus'),
                ...(filters?.sellerId && { sellerId: filters.sellerId }),
            },
            include: {
                seller: {
                    select: {
                        id: true,
                        email: true,
                        mobile: true,
                        partnerId: true,
                        store: { select: { storeId: true, storeName: true } },
                        businessDetails: {
                            select: {
                                sellerFullName: true,
                                legalName: true,
                            },
                        },
                    },
                },
            },
        });

        for (const bd of businessTypeChanges) {
            const sellerEntry = ensureSeller(bd.seller);
            sellerEntry.changes.push({
                id: `businessType_${bd.id}`,
                changeType: 'BUSINESS_TYPE',
                status: bd.pendingBusinessTypeReviewStatus || FieldReviewStatus.PENDING,
                submittedAt: bd.pendingBusinessTypeSubmittedAt!,
                reviewedAt: bd.pendingBusinessTypeReviewedAt ?? null,
                reviewedBy: bd.pendingBusinessTypeReviewedBy ?? null,
                rejectionReasons: bd.pendingBusinessTypeReviewReasons || [],
                customReason: bd.pendingBusinessTypeCustomReason || null,
                changes: {
                    businessType: {
                        current: bd.businessType,
                        new: bd.pendingBusinessType,
                    },
                },
            });
        }

        // 6. Get pending bank details changes
        const bankDetailsChanges = await this.prisma.bankDetails.findMany({
            where: {
                ...statusWhere('pendingBankDetailsReviewStatus'),
                ...(filters?.sellerId && { sellerId: filters.sellerId }),
            },
            include: {
                bank: { select: { name: true } },
                branch: { select: { name: true } },
                seller: {
                    select: {
                        id: true,
                        email: true,
                        mobile: true,
                        partnerId: true,
                        store: { select: { storeId: true, storeName: true } },
                        businessDetails: {
                            select: {
                                sellerFullName: true,
                                legalName: true,
                            },
                        },
                    },
                },
            },
        });

        for (const bankDet of bankDetailsChanges) {
            const sellerEntry = ensureSeller(bankDet.seller);

            const pendingBank = bankDet.pendingBankId
                ? await this.prisma.bank.findUnique({
                    where: { id: bankDet.pendingBankId },
                    select: { name: true },
                })
                : null;

            const pendingBranch = bankDet.pendingBranchId
                ? await this.prisma.branch.findUnique({
                    where: { id: bankDet.pendingBranchId },
                    select: { name: true },
                })
                : null;

            sellerEntry.changes.push({
                id: `bankDetails_${bankDet.id}`,
                changeType: 'BANK_DETAILS',
                status: bankDet.pendingBankDetailsReviewStatus || FieldReviewStatus.PENDING,
                submittedAt: bankDet.pendingBankDetailsSubmittedAt!,
                reviewedAt: bankDet.pendingBankDetailsReviewedAt ?? null,
                reviewedBy: bankDet.pendingBankDetailsReviewedBy ?? null,
                rejectionReasons: bankDet.pendingBankDetailsReviewReasons || [],
                customReason: bankDet.pendingBankDetailsCustomReason || null,
                changes: {
                    accountHolderName: {
                        current: bankDet.accountHolderName,
                        new: bankDet.pendingAccountHolderName,
                    },
                    accountNumber: {
                        current: bankDet.accountNumber,
                        new: bankDet.pendingAccountNumber,
                    },
                    bankName: {
                        current: bankDet.bank?.name,
                        new: pendingBank?.name,
                    },
                    branchName: {
                        current: bankDet.branch?.name,
                        new: pendingBranch?.name,
                    },
                    bankStatementUrl: {
                        new: bankDet.pendingBankStatementUrl
                            ? await this.s3Service.getSignedUrl(bankDet.pendingBankStatementUrl)
                            : null,
                    },
                },
            });
        }

        // 7. Get pending address details changes
        const addressDetailsChanges = await this.prisma.sellerAddressDetails.findMany({
            where: {
                ...statusWhere('pendingAddressReviewStatus'),
                ...(filters?.sellerId && { sellerId: filters.sellerId }),
            },
            include: {
                // Current live location names
                businessCountry:   { select: { name: true } },
                businessProvince:  { select: { name: true } },
                businessDistrict:  { select: { name: true } },
                businessCity:      { select: { name: true } },
                warehouseCountry:  { select: { name: true } },
                warehouseProvince: { select: { name: true } },
                warehouseDistrict: { select: { name: true } },
                warehouseCity:     { select: { name: true } },
                returnCountry:     { select: { name: true } },
                returnProvince:    { select: { name: true } },
                returnDistrict:    { select: { name: true } },
                returnCity:        { select: { name: true } },
                seller: {
                    select: {
                        id: true,
                        email: true,
                        mobile: true,
                        partnerId: true,
                        store: { select: { storeId: true, storeName: true } },
                        businessDetails: {
                            select: {
                                sellerFullName: true,
                                legalName: true,
                            },
                        },
                    },
                },
            },
        });

        // Collect all unique pending location IDs to resolve names in one batch
        const pendingLocationIds = new Set<string>();
        for (const addr of addressDetailsChanges) {
            [
                (addr as any).pendingBusinessCountryId,
                (addr as any).pendingBusinessProvinceId,
                (addr as any).pendingBusinessDistrictId,
                (addr as any).pendingBusinessCityId,
                (addr as any).pendingWarehouseCountryId,
                (addr as any).pendingWarehouseProvinceId,
                (addr as any).pendingWarehouseDistrictId,
                (addr as any).pendingWarehouseCityId,
                (addr as any).pendingReturnCountryId,
                (addr as any).pendingReturnProvinceId,
                (addr as any).pendingReturnDistrictId,
                (addr as any).pendingReturnCityId,
            ].forEach(id => id && pendingLocationIds.add(id));
        }

        // Resolve all pending location names in parallel
        const locationIds = [...pendingLocationIds];
        const [countries, provinces, districts, cities] = await Promise.all([
            this.prisma.country.findMany({ where: { id: { in: locationIds } }, select: { id: true, name: true } }),
            this.prisma.province.findMany({ where: { id: { in: locationIds } }, select: { id: true, name: true } }),
            this.prisma.district.findMany({ where: { id: { in: locationIds } }, select: { id: true, name: true } }),
            this.prisma.city.findMany({ where: { id: { in: locationIds } }, select: { id: true, name: true } }),
        ]);
        const locationMap = new Map<string, string>();
        [...countries, ...provinces, ...districts, ...cities].forEach(l => locationMap.set(l.id, l.name));

        for (const addr of addressDetailsChanges) {
            const a = addr as any;
            const sellerEntry = ensureSeller(addr.seller);
            sellerEntry.changes.push({
                id: `addressDetails_${addr.id}`,
                changeType: 'ADDRESS_DETAILS',
                status: a.pendingAddressReviewStatus || FieldReviewStatus.PENDING,
                submittedAt: a.pendingAddressSubmittedAt!,
                reviewedAt: a.pendingAddressReviewedAt ?? null,
                reviewedBy: a.pendingAddressReviewedBy ?? null,
                rejectionReasonId: a.pendingAddressRejectReasonId ?? null,
                customReason: a.pendingAddressCustomReason || null,
                changes: {
                    // Business Address
                    businessContactName: {
                        current: addr.businessContactName,
                        new: a.pendingBusinessContactName,
                    },
                    businessContactNumber: {
                        current: addr.businessContactNumber,
                        new: a.pendingBusinessContactNumber,
                    },
                    businessAddressLine1: {
                        current: addr.businessAddressLine1,
                        new: a.pendingBusinessAddressLine1,
                    },
                    businessAddressLine2: {
                        current: addr.businessAddressLine2,
                        new: a.pendingBusinessAddressLine2,
                    },
                    businessLatitude: {
                        current: addr.businessLatitude ? Number(addr.businessLatitude) : null,
                        new: a.pendingBusinessLatitude ? Number(a.pendingBusinessLatitude) : null,
                    },
                    businessLongitude: {
                        current: addr.businessLongitude ? Number(addr.businessLongitude) : null,
                        new: a.pendingBusinessLongitude ? Number(a.pendingBusinessLongitude) : null,
                    },
                    businessCountry: {
                        current: (addr as any).businessCountry?.name ?? null,
                        new: a.pendingBusinessCountryId ? locationMap.get(a.pendingBusinessCountryId) ?? null : null,
                    },
                    businessProvince: {
                        current: (addr as any).businessProvince?.name ?? null,
                        new: a.pendingBusinessProvinceId ? locationMap.get(a.pendingBusinessProvinceId) ?? null : null,
                    },
                    businessDistrict: {
                        current: (addr as any).businessDistrict?.name ?? null,
                        new: a.pendingBusinessDistrictId ? locationMap.get(a.pendingBusinessDistrictId) ?? null : null,
                    },
                    businessCity: {
                        current: (addr as any).businessCity?.name ?? null,
                        new: a.pendingBusinessCityId ? locationMap.get(a.pendingBusinessCityId) ?? null : null,
                    },
                    // Warehouse Address
                    isWarehouseSameAsBusiness: {
                        current: addr.isWarehouseSameAsBusiness,
                        new: a.pendingIsWarehouseSameAsBusiness,
                    },
                    warehouseContactName: {
                        current: addr.warehouseContactName,
                        new: a.pendingWarehouseContactName,
                    },
                    warehouseContactNumber: {
                        current: addr.warehouseContactNumber,
                        new: a.pendingWarehouseContactNumber,
                    },
                    warehouseAddressLine1: {
                        current: addr.warehouseAddressLine1,
                        new: a.pendingWarehouseAddressLine1,
                    },
                    warehouseAddressLine2: {
                        current: addr.warehouseAddressLine2,
                        new: a.pendingWarehouseAddressLine2,
                    },
                    warehouseLatitude: {
                        current: addr.warehouseLatitude ? Number(addr.warehouseLatitude) : null,
                        new: a.pendingWarehouseLatitude ? Number(a.pendingWarehouseLatitude) : null,
                    },
                    warehouseLongitude: {
                        current: addr.warehouseLongitude ? Number(addr.warehouseLongitude) : null,
                        new: a.pendingWarehouseLongitude ? Number(a.pendingWarehouseLongitude) : null,
                    },
                    warehouseCountry: {
                        current: (addr as any).warehouseCountry?.name ?? null,
                        new: a.pendingWarehouseCountryId ? locationMap.get(a.pendingWarehouseCountryId) ?? null : null,
                    },
                    warehouseProvince: {
                        current: (addr as any).warehouseProvince?.name ?? null,
                        new: a.pendingWarehouseProvinceId ? locationMap.get(a.pendingWarehouseProvinceId) ?? null : null,
                    },
                    warehouseDistrict: {
                        current: (addr as any).warehouseDistrict?.name ?? null,
                        new: a.pendingWarehouseDistrictId ? locationMap.get(a.pendingWarehouseDistrictId) ?? null : null,
                    },
                    warehouseCity: {
                        current: (addr as any).warehouseCity?.name ?? null,
                        new: a.pendingWarehouseCityId ? locationMap.get(a.pendingWarehouseCityId) ?? null : null,
                    },
                    // Return Address
                    isReturnSameAsBusiness: {
                        current: addr.isReturnSameAsBusiness,
                        new: a.pendingIsReturnSameAsBusiness,
                    },
                    returnContactName: {
                        current: addr.returnContactName,
                        new: a.pendingReturnContactName,
                    },
                    returnContactNumber: {
                        current: addr.returnContactNumber,
                        new: a.pendingReturnContactNumber,
                    },
                    returnAddressLine1: {
                        current: addr.returnAddressLine1,
                        new: a.pendingReturnAddressLine1,
                    },
                    returnAddressLine2: {
                        current: addr.returnAddressLine2,
                        new: a.pendingReturnAddressLine2,
                    },
                    returnLatitude: {
                        current: addr.returnLatitude ? Number(addr.returnLatitude) : null,
                        new: a.pendingReturnLatitude ? Number(a.pendingReturnLatitude) : null,
                    },
                    returnLongitude: {
                        current: addr.returnLongitude ? Number(addr.returnLongitude) : null,
                        new: a.pendingReturnLongitude ? Number(a.pendingReturnLongitude) : null,
                    },
                    returnCountry: {
                        current: (addr as any).returnCountry?.name ?? null,
                        new: a.pendingReturnCountryId ? locationMap.get(a.pendingReturnCountryId) ?? null : null,
                    },
                    returnProvince: {
                        current: (addr as any).returnProvince?.name ?? null,
                        new: a.pendingReturnProvinceId ? locationMap.get(a.pendingReturnProvinceId) ?? null : null,
                    },
                    returnDistrict: {
                        current: (addr as any).returnDistrict?.name ?? null,
                        new: a.pendingReturnDistrictId ? locationMap.get(a.pendingReturnDistrictId) ?? null : null,
                    },
                    returnCity: {
                        current: (addr as any).returnCity?.name ?? null,
                        new: a.pendingReturnCityId ? locationMap.get(a.pendingReturnCityId) ?? null : null,
                    },
                },
            });
        }

        // Convert map to array and sort sellers by the most recent change
        const allSellers = Array.from(sellersMap.values());
        allSellers.forEach(seller => {
            seller.changes.sort((a: { submittedAt: Date }, b: { submittedAt: Date }) => b.submittedAt.getTime() - a.submittedAt.getTime());
        });
        allSellers.sort((a: { changes: { submittedAt: Date }[] }, b: { changes: { submittedAt: Date }[] }) => {
            const lastChangeA = a.changes[0]?.submittedAt;
            const lastChangeB = b.changes[0]?.submittedAt;
            if (!lastChangeA) return 1;
            if (!lastChangeB) return -1;
            return lastChangeB.getTime() - lastChangeA.getTime();
        });


        // Apply filters if changeType is provided
        let filteredSellers = allSellers;
        if (filters?.changeType) {
            filteredSellers = allSellers.filter(seller =>
                seller.changes.some((c: { changeType: string }) => c.changeType === filters.changeType)
            );
        }


        // Apply pagination
        const total = filteredSellers.length;
        const offset = (page - 1) * limit;
        const paginatedSellers = filteredSellers.slice(offset, offset + limit);
        const totalPages = Math.ceil(total / limit);

        return {
            sellers: paginatedSellers,
            pagination: {
                total,
                page,
                limit,
                totalPages,
            },
        };
    }

    /**
     * Approve store name change
     */
    async approveStoreNameChange(
        changeId: string,
        adminId: string,
        _dto: ApproveChangeDto,
    ): Promise<{ success: boolean; message: string }> {
        const storeId = changeId.replace('storeName_', '');
        const store = await this.prisma.store.findUnique({ where: { id: storeId } });

        if (!store || store.pendingStoreNameReviewStatus !== FieldReviewStatus.PENDING) {
            throw new NotFoundException('Pending store name change not found');
        }

        const now = new Date();
        const canUpdateAfter = new Date(now.getTime() + 180 * 24 * 60 * 60 * 1000); // 180 days

        await this.prisma.store.update({
            where: { id: storeId },
            data: {
                // Apply changes
                storeName: store.pendingStoreName,
                storeNameLower: store.pendingStoreName?.toLowerCase(),
                url: store.pendingStoreNameUrl,
                storeNameLastUpdatedAt: now,
                storeNameCanUpdateAfter: canUpdateAfter,
                // Clear pending fields
                pendingStoreName: null,
                pendingStoreNameUrl: null,
                pendingStoreNameOriginalName: null,
                pendingStoreNameSubmittedAt: null,
                pendingStoreNameReviewStatus: FieldReviewStatus.APPROVED,
                pendingStoreNameReviewReasons: [],
                pendingStoreNameCustomReason: null,
                pendingStoreNameReviewedAt: now,
                pendingStoreNameReviewedBy: adminId,
                pendingStoreNameAutoRevertAt: null,
            },
        });

        this.logger.log(`Admin ${adminId} approved store name change for store ${storeId}`);
        return { success: true, message: 'Store name change approved' };
    }

    /**
     * Reject store name change
     */
    async rejectStoreNameChange(
        changeId: string,
        adminId: string,
        dto: RejectChangeDto,
    ): Promise<{ success: boolean; message: string }> {
        const storeId = changeId.replace('storeName_', '');
        const store = await this.prisma.store.findUnique({ where: { id: storeId } });

        if (!store || store.pendingStoreNameReviewStatus !== FieldReviewStatus.PENDING) {
            throw new NotFoundException('Pending store name change not found');
        }

        const now = new Date();
        const autoRevertAt = new Date(now.getTime() + 48 * 60 * 60 * 1000); // 48 hours

        await this.prisma.store.update({
            where: { id: storeId },
            data: {
                pendingStoreNameReviewStatus: FieldReviewStatus.REJECTED,
                pendingStoreNameReviewReasons: dto.reasons,
                pendingStoreNameCustomReason: dto.customReason,
                pendingStoreNameReviewedAt: now,
                pendingStoreNameReviewedBy: adminId,
                pendingStoreNameAutoRevertAt: autoRevertAt,
            },
        });

        this.logger.log(`Admin ${adminId} rejected store name change for store ${storeId}`);
        return { success: true, message: 'Store name change rejected' };
    }

    // Continue with similar methods for other change types...
    // (Due to length constraints, I'm showing the pattern - the actual implementation
    // would include approveCompanyInfoChange, rejectCompanyInfoChange, etc. for all types)

    // ============================================
    // FIELD MAPPING FUNCTIONS (Registration Pattern)
    // ============================================


    /**
     * Map field names to database column prefixes for BusinessDetails updates
     * Handles: COMPANY_INFO, PERSON_IN_CHARGE, SELLER_INFO, BUSINESS_TYPE
     * Input: field name without "pending" prefix (e.g., "legalName")
     * Output: database column prefix (e.g., "pendingLegalName")
     */
    private getBusinessDetailsUpdateFieldMapping(fieldName: string): string | null {
        const mapping: Record<string, string> = {
            // Company Info fields
            legalName: 'pendingLegalName',
            legalForm: 'pendingLegalForm',
            businessRegistrationNumber: 'pendingBusinessRegistrationNumber',
            businessRegistrationCert: 'pendingBusinessRegistrationCertUrl',

            // Person in Charge fields
            picFullName: 'pendingPicFullName',
            picIdType: 'pendingPicIdType',
            picNicNumber: 'pendingPicNicNumber',
            picPassportNumber: 'pendingPicPassportNumber',
            picNicFront: 'pendingPicNicFrontUrl',
            picNicBack: 'pendingPicNicBackUrl',
            picPassport: 'pendingPicPassportUrl',

            // Seller Info fields (LOCAL_SELLER)
            sellerFullName: 'pendingSellerFullName',
            sellerIdType: 'pendingSellerIdType',
            sellerNicNumber: 'pendingSellerNicNumber',
            sellerPassportNumber: 'pendingSellerPassportNumber',
            sellerNicFront: 'pendingSellerNicFrontUrl',
            sellerNicBack: 'pendingSellerNicBackUrl',
            sellerPassport: 'pendingSellerPassportUrl',

            // Business Type field
            businessType: 'pendingBusinessType',
        };
        return mapping[fieldName] || null;
    }

    /**
     * Map field names to database column prefixes for BankDetails updates
     * Input: field name without "pending" prefix (e.g., "accountHolderName")
     * Output: database column prefix (e.g., "pendingAccountHolderName")
     */
    private getBankDetailsUpdateFieldMapping(fieldName: string): string | null {
        const mapping: Record<string, string> = {
            accountHolderName: 'pendingAccountHolderName',
            accountNumber: 'pendingAccountNumber',
            bankName: 'pendingBankId',
            branchName: 'pendingBranchId',
            bankStatement: 'pendingBankStatementUrl',
        };
        return mapping[fieldName] || null;
    }

    // ============================================
    // FIELD-LEVEL REVIEW METHODS (Registration Pattern)
    // ============================================

    /**
     * Review a pending store name update.
     * Mirrors reviewStore() from seller registration.
     *
     * APPROVE:          Applies pendingStoreName → storeName, clears pending fields, sets 180-day cooldown.
     * EDIT_AND_APPROVE: Applies editedStoreName → storeName (overrides the pending value), same cleanup.
     * REJECT:           Stores rejection reasons, sets 48h auto-revert on the pending change.
     */
    async reviewStoreNameUpdate(
        sellerId: string,
        adminId: string,
        dto: ReviewStoreNameUpdateDto,
    ): Promise<{ success: boolean; message: string }> {
        const seller = await this.prisma.sellerAccount.findUnique({
            where: { id: sellerId },
            include: { store: true },
        });

        if (!seller || !seller.store) {
            throw new NotFoundException('Seller or store not found');
        }

        const store = seller.store;
        if (store.pendingStoreNameReviewStatus !== FieldReviewStatus.PENDING) {
            throw new NotFoundException('No pending store name change found');
        }

        const { action, editedStoreName, storeNameRejectReasons, storeNameReasonIds, storeNameCustomReason } = dto;

        // Validate action-specific requirements
        if (action === 'EDIT_AND_APPROVE' && !editedStoreName) {
            throw new BadRequestException('Edited store name is required for EDIT_AND_APPROVE action');
        }

        if (action === 'REJECT' && !storeNameRejectReasons?.length && !storeNameReasonIds?.length && !storeNameCustomReason) {
            throw new BadRequestException('At least one rejection reason is required for REJECT action');
        }

        const now = new Date();
        const updateData: any = {};
        let fieldDecisionsMap: Record<string, any> = {};

        switch (action) {
            case 'APPROVE':
                updateData.storeName = store.pendingStoreName;
                updateData.storeNameLower = store.pendingStoreName?.toLowerCase();
                updateData.url = store.pendingStoreNameUrl;
                updateData.storeNameLastUpdatedAt = now;
                updateData.storeNameCanUpdateAfter = new Date(now.getTime() + 180 * 24 * 60 * 60 * 1000);
                updateData.pendingStoreName = null;
                updateData.pendingStoreNameUrl = null;
                updateData.pendingStoreNameOriginalName = null;
                updateData.pendingStoreNameSubmittedAt = null;
                updateData.pendingStoreNameReviewStatus = FieldReviewStatus.APPROVED;
                updateData.pendingStoreNameReviewReasons = [];
                updateData.pendingStoreNameCustomReason = null;
                updateData.pendingStoreNameAutoRevertAt = null;
                updateData.pendingStoreNameReviewedAt = now;
                updateData.pendingStoreNameReviewedBy = adminId;
                fieldDecisionsMap = {
                    storeName: { status: 'APPROVED', editedValue: null, reasons: [], customReason: null },
                };
                break;

            case 'EDIT_AND_APPROVE':
                updateData.storeName = editedStoreName;
                updateData.storeNameLower = editedStoreName?.toLowerCase();
                updateData.storeNameLastUpdatedAt = now;
                updateData.storeNameCanUpdateAfter = new Date(now.getTime() + 180 * 24 * 60 * 60 * 1000);
                updateData.pendingStoreName = null;
                updateData.pendingStoreNameUrl = null;
                updateData.pendingStoreNameOriginalName = null;
                updateData.pendingStoreNameSubmittedAt = null;
                updateData.pendingStoreNameReviewStatus = FieldReviewStatus.APPROVED;
                updateData.pendingStoreNameReviewReasons = [];
                updateData.pendingStoreNameCustomReason = null;
                updateData.pendingStoreNameAutoRevertAt = null;
                updateData.pendingStoreNameReviewedAt = now;
                updateData.pendingStoreNameReviewedBy = adminId;
                fieldDecisionsMap = {
                    storeName: { status: 'APPROVED', editedValue: editedStoreName, reasons: [], customReason: null },
                };
                break;

            case 'REJECT': {
                let codesForStorage: string[] = [];
                let storeRejectionReasons: Array<{ id?: string; code?: string | null; label: string }> = [];

                if (storeNameReasonIds && storeNameReasonIds.length) {
                    const rowsById = await this.rejectionReasonsService.findByIds(storeNameReasonIds);
                    const missingIds = storeNameReasonIds.filter((id) => !rowsById.find((r) => r.id === id));
                    if (missingIds.length > 0) {
                        throw new BadRequestException(`Invalid rejection reason ids for storeName: ${missingIds.join(',')}`);
                    }

                    const invalidRows = rowsById.filter((r) => r.section !== 'STORE' || r.fieldName !== 'storeName');
                    if (invalidRows.length > 0) {
                        throw new BadRequestException('One or more selected rejection reasons are not valid for storeName');
                    }

                    storeRejectionReasons = rowsById.map((r) => ({ id: r.id, code: r.code || null, label: r.label }));
                    codesForStorage = rowsById.filter((r) => r.code).map((r) => r.code as string);
                } else if (storeNameRejectReasons && storeNameRejectReasons.length) {
                    const storeReasonResponse = await this.rejectionReasonsService.list('STORE', 'storeName');
                    const storeReasonRows = storeReasonResponse.STORE?.storeName || [];
                    const storeReasonMap: Record<string, string> = {};
                    for (const r of storeReasonRows) {
                        if (r.code) storeReasonMap[r.code] = r.label;
                    }

                    const validCodes = Object.keys(storeReasonMap);
                    const invalidCodes = storeNameRejectReasons.filter((c) => !validCodes.includes(c));
                    if (invalidCodes.length > 0) {
                        throw new BadRequestException(`Invalid rejection reason codes for storeName: ${invalidCodes.join(',')}`);
                    }

                    storeRejectionReasons = storeNameRejectReasons.map((code) => ({
                        code,
                        label: storeReasonMap[code] || code,
                    }));
                    codesForStorage = storeNameRejectReasons;
                }

                updateData.pendingStoreNameReviewStatus = FieldReviewStatus.REJECTED;
                updateData.pendingStoreNameReviewReasons = codesForStorage;
                updateData.pendingStoreNameCustomReason = storeNameCustomReason || null;
                updateData.pendingStoreNameReviewedAt = now;
                updateData.pendingStoreNameReviewedBy = adminId;
                updateData.pendingStoreNameAutoRevertAt = new Date(now.getTime() + 48 * 60 * 60 * 1000);
                fieldDecisionsMap = {
                    storeName: { status: 'REJECTED', reasons: storeRejectionReasons, customReason: storeNameCustomReason || null },
                };
                break;
            }

            default:
                throw new BadRequestException('Invalid action');
        }

        await this.prisma.$transaction(async (tx) => {
            await tx.store.update({
                where: { id: store.id },
                data: updateData,
            });

            await tx.accountUpdateReview.create({
                data: {
                    sellerId,
                    adminId,
                    changeType: 'STORE_NAME',
                    changeId: `storeName_${store.id}`,
                    fieldDecisions: fieldDecisionsMap,
                    adminNotes: storeNameCustomReason || null,
                },
            });
        }, {
            timeout: 10000,
        });

        this.logger.log(`Admin ${adminId} reviewed store name update for seller ${sellerId}: ${action}`);
        return { success: true, message: `Store name ${action.toLowerCase().replace(/_/g, ' ')} successfully` };
    }

    /**
     * Review business details update with field-level decisions
     * Handles: COMPANY_INFO, PERSON_IN_CHARGE, SELLER_INFO, BUSINESS_TYPE
     */
    async reviewBusinessDetailsUpdate(
        sellerId: string,
        adminId: string,
        dto: ReviewBusinessDetailsUpdateDto,
    ): Promise<{ success: boolean; message: string }> {
        const seller = await this.prisma.sellerAccount.findUnique({
            where: { id: sellerId },
            include: { businessDetails: true },
        });

        if (!seller || !seller.businessDetails) {
            throw new NotFoundException('Seller or business details not found');
        }

        const bd = seller.businessDetails;
        const { fieldDecisions, notes } = dto;
        const now = new Date();
        const updateData: any = {};
        let hasApprovedFields: string[] = [];
        let hasRejectedFields: string[] = [];
        const fieldDecisionsMap: Record<string, any> = {};
        const editedValues: Record<string, string> = {};

        // Determine which change type(s) this review affects
        const changeTypes = new Set<string>();
        const companyFields = ['legalName', 'legalForm', 'businessRegistrationNumber', 'businessRegistrationCert'];
        const picFields = ['picFullName', 'picIdType', 'picNicNumber', 'picPassportNumber', 'picNicFront', 'picNicBack', 'picPassport'];
        const sellerFields = ['sellerFullName', 'sellerIdType', 'sellerNicNumber', 'sellerPassportNumber', 'sellerNicFront', 'sellerNicBack', 'sellerPassport'];
        const EDITABLE_BUSINESS_FIELDS = [
            'sellerFullName', 'sellerNicNumber', 'sellerPassportNumber',
            'picFullName', 'picNicNumber', 'picPassportNumber',
            'legalName', 'legalForm', 'businessRegistrationNumber',
        ];

        for (const decision of fieldDecisions) {
            const { fieldName, status, reasonIds, rejectReasons, customReason, editedValue } = decision;

            // Business type is auto-applied based on COMPANY_INFO + PIC outcome — skip explicit review
            if (fieldName === 'businessType') continue;

            const fieldMapping = this.getBusinessDetailsUpdateFieldMapping(fieldName);
            if (!fieldMapping) {
                throw new BadRequestException(`Invalid field name: ${fieldName}`);
            }

            // Determine change type
            if (companyFields.includes(fieldName)) changeTypes.add('COMPANY_INFO');
            else if (picFields.includes(fieldName)) changeTypes.add('PIC');
            else if (sellerFields.includes(fieldName)) changeTypes.add('SELLER_INFO');
            else if (fieldName === 'businessType') changeTypes.add('BUSINESS_TYPE');

            if (status === FieldReviewStatus.APPROVED) {
                hasApprovedFields.push(fieldName);

                // Store field-level decision in map
                fieldDecisionsMap[fieldName] = {
                    status: FieldReviewStatus.APPROVED,
                    reasons: [],
                    customReason: null,
                };
            } else if (status === FieldReviewStatus.REJECTED) {
                hasRejectedFields.push(fieldName);

                let codesForStorage: string[] = [];

                if (reasonIds && reasonIds.length) {
                    const rowsById = await this.rejectionReasonsService.findByIds(reasonIds);
                    const missingIds = reasonIds.filter((id) => !rowsById.find((r) => r.id === id));
                    if (missingIds.length > 0) {
                        throw new BadRequestException(
                            `Invalid rejection reason ids for ${fieldName}`,
                        );
                    }

                    const invalidRows = rowsById.filter((r) => r.section !== 'BUSINESS_DETAILS');
                    if (invalidRows.length > 0) {
                        throw new BadRequestException(
                            'Selected reasons are not valid for business details',
                        );
                    }

                    codesForStorage = rowsById.filter((r) => r.code).map((r) => r.code as string);
                } else if (rejectReasons && rejectReasons.length) {
                    codesForStorage = rejectReasons;
                }

                // Store field-level decision in map
                fieldDecisionsMap[fieldName] = {
                    status: FieldReviewStatus.REJECTED,
                    reasons: codesForStorage,
                    customReason: customReason || null,
                };
            } else if (status === 'EDIT_AND_APPROVE') {
                if (!EDITABLE_BUSINESS_FIELDS.includes(fieldName)) {
                    throw new BadRequestException(`EDIT_AND_APPROVE is not supported for field: ${fieldName}`);
                }
                if (!editedValue || !editedValue.trim()) {
                    throw new BadRequestException(`editedValue is required when using EDIT_AND_APPROVE for field: ${fieldName}`);
                }
                hasApprovedFields.push(fieldName);
                editedValues[fieldName] = editedValue.trim();
                fieldDecisionsMap[fieldName] = {
                    status: 'EDIT_AND_APPROVE',
                    editedValue: editedValue.trim(),
                    reasons: [],
                    customReason: null,
                };
            }
        }

        // Atomic group logic: only apply approved fields to live if there are NO rejections.
        // If any field is rejected, nothing goes live — all pending values stay in DB.
        // The cron will clear all pending fields after 48h if seller doesn't resubmit.
        const hasRejections = hasRejectedFields.length > 0;

        if (!hasRejections) {
            // Apply ALL pending fields for each approved group to live atomically.
            // This is group-scoped (not per-field) so null-valued pending fields (e.g., NIC docs
            // when seller switched to PASSPORT) also clear the live fields correctly.
            if (changeTypes.has('SELLER_INFO')) {
                updateData.sellerFullName = bd.pendingSellerFullName;
                updateData.sellerIdType = bd.pendingSellerIdType;
                updateData.sellerNicNumber = bd.pendingSellerNicNumber;
                updateData.sellerPassportNumber = bd.pendingSellerPassportNumber;
                updateData.sellerNicFrontUrl = bd.pendingSellerNicFrontUrl;
                updateData.sellerNicBackUrl = bd.pendingSellerNicBackUrl;
                updateData.sellerPassportUrl = bd.pendingSellerPassportUrl;
                updateData.sellerInfoLastUpdatedAt = now;
                updateData.sellerInfoCanUpdateAfter = new Date(now.getTime() + 24 * 60 * 60 * 1000);
                updateData.pendingSellerFullName = null;
                updateData.pendingSellerIdType = null;
                updateData.pendingSellerNicNumber = null;
                updateData.pendingSellerPassportNumber = null;
                updateData.pendingSellerNicFrontUrl = null;
                updateData.pendingSellerNicBackUrl = null;
                updateData.pendingSellerPassportUrl = null;
                updateData.pendingSellerInfoSubmittedAt = null;
            }

            if (changeTypes.has('COMPANY_INFO')) {
                updateData.legalName = bd.pendingLegalName;
                updateData.legalForm = bd.pendingLegalForm;
                updateData.businessRegistrationNumber = bd.pendingBusinessRegistrationNumber;
                updateData.businessRegistrationCertUrl = bd.pendingBusinessRegistrationCertUrl;
                updateData.companyInfoLastUpdatedAt = now;
                updateData.companyInfoCanUpdateAfter = new Date(now.getTime() + 24 * 60 * 60 * 1000);
                updateData.pendingLegalName = null;
                updateData.pendingLegalForm = null;
                updateData.pendingBusinessRegistrationNumber = null;
                updateData.pendingBusinessRegistrationCertUrl = null;
                updateData.pendingCompanyInfoSubmittedAt = null;
            }

            if (changeTypes.has('PIC')) {
                updateData.picFullName = bd.pendingPicFullName;
                updateData.picIdType = bd.pendingPicIdType;
                updateData.picNicNumber = bd.pendingPicNicNumber;
                updateData.picPassportNumber = bd.pendingPicPassportNumber;
                updateData.picNicFrontUrl = bd.pendingPicNicFrontUrl;
                updateData.picNicBackUrl = bd.pendingPicNicBackUrl;
                updateData.picPassportUrl = bd.pendingPicPassportUrl;
                updateData.picLastUpdatedAt = now;
                updateData.picCanUpdateAfter = new Date(now.getTime() + 24 * 60 * 60 * 1000);
                updateData.pendingPicFullName = null;
                updateData.pendingPicIdType = null;
                updateData.pendingPicNicNumber = null;
                updateData.pendingPicPassportNumber = null;
                updateData.pendingPicNicFrontUrl = null;
                updateData.pendingPicNicBackUrl = null;
                updateData.pendingPicPassportUrl = null;
                updateData.pendingPicSubmittedAt = null;
            }
        }

        // Override specific live fields with admin-edited values (EDIT_AND_APPROVE)
        // Must run after the group-atomic apply block so edited values take precedence
        const editedValueLiveFieldMap: Record<string, string> = {
            sellerFullName: 'sellerFullName',
            sellerNicNumber: 'sellerNicNumber',
            sellerPassportNumber: 'sellerPassportNumber',
            picFullName: 'picFullName',
            picNicNumber: 'picNicNumber',
            picPassportNumber: 'picPassportNumber',
            legalName: 'legalName',
            legalForm: 'legalForm',
            businessRegistrationNumber: 'businessRegistrationNumber',
        };
        for (const [fieldName, value] of Object.entries(editedValues)) {
            if (editedValueLiveFieldMap[fieldName]) {
                updateData[editedValueLiveFieldMap[fieldName]] = value;
            }
        }

        // Set group-level review status and metadata for each affected change type
        const autoRevertAt = hasRejections ? new Date(now.getTime() + 48 * 60 * 60 * 1000) : null;

        const getReasonsForGroup = (fields: string[]) => {
            const reasons = fields
                .filter(f => fieldDecisionsMap[f]?.status === FieldReviewStatus.REJECTED)
                .flatMap(f => fieldDecisionsMap[f].reasons);
            return [...new Set(reasons)];
        };

        const companyInfoReasons = getReasonsForGroup(companyFields);
        const picReasons = getReasonsForGroup(picFields);
        const sellerInfoReasons = getReasonsForGroup(sellerFields);

        // Build group-scoped fieldDecisions subsets so each column only contains its own fields
        const buildGroupDecisions = (fields: string[]) =>
            Object.fromEntries(fields.filter(f => fieldDecisionsMap[f]).map(f => [f, fieldDecisionsMap[f]]));

        if (changeTypes.has('COMPANY_INFO')) {
            updateData.pendingCompanyInfoReviewedAt = now;
            updateData.pendingCompanyInfoReviewedBy = adminId;
            updateData.pendingCompanyInfoFieldDecisions = buildGroupDecisions(companyFields);
            updateData.pendingCompanyInfoReviewStatus = hasRejections ? FieldReviewStatus.REJECTED : FieldReviewStatus.APPROVED;
            updateData.pendingCompanyInfoAutoRevertAt = autoRevertAt;
            updateData.pendingCompanyInfoReviewReasons = hasRejections ? companyInfoReasons : [];
        }

        if (changeTypes.has('PIC')) {
            updateData.pendingPicReviewedAt = now;
            updateData.pendingPicReviewedBy = adminId;
            updateData.pendingPicFieldDecisions = buildGroupDecisions(picFields);
            updateData.pendingPicReviewStatus = hasRejections ? FieldReviewStatus.REJECTED : FieldReviewStatus.APPROVED;
            updateData.pendingPicAutoRevertAt = autoRevertAt;
            updateData.pendingPicReviewReasons = hasRejections ? picReasons : [];
        }

        if (changeTypes.has('SELLER_INFO')) {
            updateData.pendingSellerInfoReviewedAt = now;
            updateData.pendingSellerInfoReviewedBy = adminId;
            updateData.pendingSellerInfoFieldDecisions = buildGroupDecisions(sellerFields);
            updateData.pendingSellerInfoReviewStatus = hasRejections ? FieldReviewStatus.REJECTED : FieldReviewStatus.APPROVED;
            updateData.pendingSellerInfoAutoRevertAt = autoRevertAt;
            updateData.pendingSellerInfoReviewReasons = hasRejections ? sellerInfoReasons : [];
        }

        // (BUSINESS_TYPE is no longer reviewed explicitly — handled below)

        // Auto-handle business type upgrade (LOCAL_SELLER → COMPANY)
        // businessType is applied automatically when BOTH COMPANY_INFO and PIC are approved.
        // Works for same-call or separate-call reviews:
        //   - Same call: effectiveXxxStatus comes from updateData set above
        //   - Separate calls: effectiveXxxStatus comes from DB (already reviewed)
        if (bd.pendingBusinessType) {
            const effectiveCompanyInfoStatus: FieldReviewStatus | null = changeTypes.has('COMPANY_INFO')
                ? updateData.pendingCompanyInfoReviewStatus
                : bd.pendingCompanyInfoReviewStatus;

            const effectivePicStatus: FieldReviewStatus | null = changeTypes.has('PIC')
                ? updateData.pendingPicReviewStatus
                : bd.pendingPicReviewStatus;

            const bothApproved =
                effectiveCompanyInfoStatus === FieldReviewStatus.APPROVED &&
                effectivePicStatus === FieldReviewStatus.APPROVED;

            const anyRejected =
                effectiveCompanyInfoStatus === FieldReviewStatus.REJECTED ||
                effectivePicStatus === FieldReviewStatus.REJECTED;

            if (bothApproved) {
                // businessType is already COMPANY (applied at submission) — confirm it, set cooldown, clear pending
                updateData.businessTypeLastUpdatedAt = now;
                updateData.businessTypeCanUpdateAfter = new Date(now.getTime() + 24 * 60 * 60 * 1000);
                updateData.pendingBusinessType = null;
                updateData.pendingBusinessTypeReviewStatus = FieldReviewStatus.APPROVED;
                updateData.pendingBusinessTypeReviewedAt = now;
                updateData.pendingBusinessTypeReviewedBy = adminId;
                updateData.pendingBusinessTypeAutoRevertAt = null;
                updateData.pendingBusinessTypeReviewReasons = [];
                updateData.pendingBusinessTypeFieldDecisions = null;

                // Apply the OTP-verified business WhatsApp, clear the old seller WhatsApp
                updateData.businessWhatsappNumber = bd.pendingBusinessTypeWhatsappNumber;
                updateData.businessWhatsappVerified = true;
                updateData.sellerWhatsappNumber = null;
                updateData.sellerWhatsappVerified = false;
                // Clear the pending WhatsApp tracking fields
                updateData.pendingBusinessTypeWhatsappNumber = null;

                changeTypes.add('BUSINESS_TYPE');
            } else if (anyRejected) {
                // Upgrade denied: mark as rejected, businessType stays COMPANY for 48h (cron will revert)
                // pendingBusinessTypeWhatsappNumber is kept so the seller can see it during the 48h window
                updateData.pendingBusinessTypeReviewStatus = FieldReviewStatus.REJECTED;
                updateData.pendingBusinessTypeReviewedAt = now;
                updateData.pendingBusinessTypeReviewedBy = adminId;
                updateData.pendingBusinessTypeAutoRevertAt = new Date(now.getTime() + 48 * 60 * 60 * 1000);
                updateData.pendingBusinessTypeReviewReasons = [];
                changeTypes.add('BUSINESS_TYPE');
            }
            // else: some groups still PENDING (not reviewed yet) → don't touch businessType status
        }

        // Use transaction to update business details and create audit record(s)
        await this.prisma.$transaction(async (tx) => {
            await tx.businessDetails.update({
                where: { id: bd.id },
                data: updateData,
            });

            // Create audit record for each change type affected
            for (const changeType of changeTypes) {
                const changeTypeMapping: Record<string, string> = {
                    'COMPANY_INFO': 'companyInfo',
                    'PIC': 'personInCharge',
                    'SELLER_INFO': 'sellerInfo',
                    'BUSINESS_TYPE': 'businessType',
                };

                const prismaChangeTypeMapping: Record<string, string> = {
                    'COMPANY_INFO': 'COMPANY_INFO',
                    'PIC': 'PERSON_IN_CHARGE',
                    'SELLER_INFO': 'SELLER_INFO',
                    'BUSINESS_TYPE': 'BUSINESS_TYPE',
                };

                await tx.accountUpdateReview.create({
                    data: {
                        sellerId,
                        adminId,
                        changeType: prismaChangeTypeMapping[changeType] as any,
                        changeId: `${changeTypeMapping[changeType]}_${bd.id}`,
                        fieldDecisions: fieldDecisionsMap,
                        adminNotes: notes || null,
                    },
                });
            }
        }, {
            timeout: 10000,
        });

        this.logger.log(
            `Admin ${adminId} reviewed business details update for seller ${sellerId}: ${hasApprovedFields.length} approved, ${hasRejectedFields.length} rejected`,
        );

        return {
            success: true,
            message: `Business details reviewed: ${hasApprovedFields.length} approved, ${hasRejectedFields.length} rejected`,
        };
    }

    /**
     * Review bank details update with field-level decisions
     */
    async reviewBankDetailsUpdate(
        sellerId: string,
        adminId: string,
        dto: ReviewBankDetailsUpdateDto,
    ): Promise<{ success: boolean; message: string }> {
        const seller = await this.prisma.sellerAccount.findUnique({
            where: { id: sellerId },
            include: { bankDetails: true },
        });

        if (!seller || !seller.bankDetails) {
            throw new NotFoundException('Seller or bank details not found');
        }

        const bank = seller.bankDetails;
        if (bank.pendingBankDetailsReviewStatus !== FieldReviewStatus.PENDING) {
            throw new NotFoundException('No pending bank details change found');
        }

        const { fieldDecisions, notes } = dto;
        const now = new Date();
        const updateData: any = {};
        let hasApprovedFields: string[] = [];
        let hasRejectedFields: string[] = [];
        const fieldDecisionsMap: Record<string, any> = {};
        const editedBankValues: Record<string, string> = {};
        let editedBankName: string | null = null;   // EDIT_AND_APPROVE value for bank name
        let editedBranchName: string | null = null; // EDIT_AND_APPROVE value for branch name

        // bankName/branchName are master-data relations (Bank/Branch). EDIT_AND_APPROVE lets the
        // admin override the pending selection with a corrected name (find-or-create the record).
        const EDITABLE_BANK_FIELDS = ['accountHolderName', 'accountNumber', 'bankName', 'branchName'];

        // Collect approved fields for deferred application (atomic group logic)
        const approvedBankFieldsToApply: Array<{ fieldName: string; fieldMapping: string; actualField: string; pendingValue: any }> = [];

        const fieldNameToActualMapping: Record<string, string> = {
            accountHolderName: 'accountHolderName',
            accountNumber: 'accountNumber',
            bankName: 'bankId',
            branchName: 'branchId',
            bankStatement: 'bankStatementUrl',
        };

        for (const decision of fieldDecisions) {
            const { fieldName, status, reasonIds, rejectReasons, customReason, editedValue } = decision;

            const fieldMapping = this.getBankDetailsUpdateFieldMapping(fieldName);
            if (!fieldMapping) {
                throw new BadRequestException(`Invalid field name: ${fieldName}`);
            }

            if (status === FieldReviewStatus.APPROVED) {
                hasApprovedFields.push(fieldName);

                const actualField = fieldNameToActualMapping[fieldName];
                if (actualField && bank[fieldMapping as keyof typeof bank] !== undefined) {
                    approvedBankFieldsToApply.push({
                        fieldName,
                        fieldMapping,
                        actualField,
                        pendingValue: bank[fieldMapping as keyof typeof bank],
                    });
                }

                // Store field-level decision in map
                fieldDecisionsMap[fieldName] = {
                    status: FieldReviewStatus.APPROVED,
                    reasons: [],
                    customReason: null,
                };
            } else if (status === FieldReviewStatus.REJECTED) {
                hasRejectedFields.push(fieldName);

                let codesForStorage: string[] = [];

                if (reasonIds && reasonIds.length) {
                    const rowsById = await this.rejectionReasonsService.findByIds(reasonIds);
                    const missingIds = reasonIds.filter((id) => !rowsById.find((r) => r.id === id));
                    if (missingIds.length > 0) {
                        throw new BadRequestException(
                            `Invalid rejection reason ids for ${fieldName}`,
                        );
                    }

                    const invalidRows = rowsById.filter((r) => r.section !== 'BANK_DETAILS');
                    if (invalidRows.length > 0) {
                        throw new BadRequestException(
                            'Selected reasons are not valid for bank details',
                        );
                    }

                    codesForStorage = rowsById.filter((r) => r.code).map((r) => r.code as string);
                } else if (rejectReasons && rejectReasons.length) {
                    codesForStorage = rejectReasons;
                }

                // Store field-level decision in map
                fieldDecisionsMap[fieldName] = {
                    status: FieldReviewStatus.REJECTED,
                    reasons: codesForStorage,
                    customReason: customReason || null,
                };
            } else if (status === 'EDIT_AND_APPROVE') {
                if (!EDITABLE_BANK_FIELDS.includes(fieldName)) {
                    throw new BadRequestException(`EDIT_AND_APPROVE is not supported for field: ${fieldName}`);
                }
                if (!editedValue || !editedValue.trim()) {
                    throw new BadRequestException(`editedValue is required when using EDIT_AND_APPROVE for field: ${fieldName}`);
                }
                hasApprovedFields.push(fieldName);
                if (fieldName === 'bankName') {
                    editedBankName = editedValue.trim();
                } else if (fieldName === 'branchName') {
                    editedBranchName = editedValue.trim();
                } else {
                    editedBankValues[fieldName] = editedValue.trim();
                }
                fieldDecisionsMap[fieldName] = {
                    status: 'EDIT_AND_APPROVE',
                    editedValue: editedValue.trim(),
                    reasons: [],
                    customReason: null,
                };
            }
        }

        // Atomic group logic: only apply approved fields to live if there are NO rejections.
        const hasRejections = hasRejectedFields.length > 0;

        if (!hasRejections) {
            for (const { actualField, fieldMapping, pendingValue } of approvedBankFieldsToApply) {
                // Handle relation fields (bank and branch) with connect syntax
                if (actualField === 'bankId' && pendingValue) {
                    updateData.bank = { connect: { id: pendingValue as string } };
                } else if (actualField === 'branchId' && pendingValue) {
                    updateData.branch = { connect: { id: pendingValue as string } };
                } else {
                    updateData[actualField] = pendingValue;
                }
                updateData[fieldMapping] = null; // clear pending field
            }

            // Apply admin-edited bank values (EDIT_AND_APPROVE) and clear their pending fields
            const pendingFieldMap: Record<string, string> = {
                accountHolderName: 'pendingAccountHolderName',
                accountNumber: 'pendingAccountNumber',
            };
            for (const [fieldName, value] of Object.entries(editedBankValues)) {
                updateData[fieldName] = value;
                if (pendingFieldMap[fieldName]) {
                    updateData[pendingFieldMap[fieldName]] = null;
                }
            }
        }

        // Set group-level review status and metadata
        updateData.pendingBankDetailsReviewedAt = now;
        updateData.pendingBankDetailsReviewedBy = adminId;
        updateData.pendingBankDetailsFieldDecisions = fieldDecisionsMap;

        if (hasRejections) {
            updateData.pendingBankDetailsReviewStatus = FieldReviewStatus.REJECTED;
            updateData.pendingBankDetailsAutoRevertAt = new Date(now.getTime() + 48 * 60 * 60 * 1000);
            const allReasons = Object.values(fieldDecisionsMap)
                .filter((d: any) => d.status === FieldReviewStatus.REJECTED)
                .flatMap((d: any) => d.reasons);
            updateData.pendingBankDetailsReviewReasons = [...new Set(allReasons)];
        } else {
            updateData.pendingBankDetailsReviewStatus = FieldReviewStatus.APPROVED;
            updateData.pendingBankDetailsAutoRevertAt = null;
            updateData.pendingBankDetailsReviewReasons = [];
        }

        // Use transaction to update bank details and create audit record
        await this.prisma.$transaction(async (tx) => {
            // EDIT_AND_APPROVE for bankName/branchName: resolve (find-or-create) the master-data
            // Bank/Branch that matches the edited name and override the pending selection.
            // Guarded by !hasRejections to keep the atomic group logic (nothing applies on rejection).
            if (!hasRejections && (editedBankName || editedBranchName)) {
                let resolvedBankId: string | null = null;

                if (editedBankName) {
                    resolvedBankId = await this.resolveBankIdByName(tx, editedBankName);
                    updateData.bank = { connect: { id: resolvedBankId } };
                    updateData.pendingBankId = null;
                }

                if (editedBranchName) {
                    // Attach the edited branch to the edited bank (if any), else the pending/current bank.
                    const bankIdForBranch = resolvedBankId || bank.pendingBankId || bank.bankId;
                    if (!bankIdForBranch) {
                        throw new BadRequestException('Cannot resolve a bank for the edited branch name');
                    }
                    const resolvedBranchId = await this.resolveBranchIdByName(tx, bankIdForBranch, editedBranchName);
                    updateData.branch = { connect: { id: resolvedBranchId } };
                    updateData.pendingBranchId = null;
                }
            }

            await tx.bankDetails.update({
                where: { id: bank.id },
                data: updateData,
            });

            await tx.accountUpdateReview.create({
                data: {
                    sellerId,
                    adminId,
                    changeType: 'BANK_DETAILS',
                    changeId: `bankDetails_${bank.id}`,
                    fieldDecisions: fieldDecisionsMap,
                    adminNotes: notes || null,
                },
            });
        }, {
            timeout: 10000,
        });

        this.logger.log(
            `Admin ${adminId} reviewed bank details update for seller ${sellerId}: ${hasApprovedFields.length} approved, ${hasRejectedFields.length} rejected`,
        );

        return {
            success: true,
            message: `Bank details reviewed: ${hasApprovedFields.length} approved, ${hasRejectedFields.length} rejected`,
        };
    }

    /**
     * Find an existing Bank by name (case-insensitive) or create a new one with a unique code.
     * Returns the bank id. Used for EDIT_AND_APPROVE of the bank name.
     */
    private async resolveBankIdByName(tx: Prisma.TransactionClient, name: string): Promise<string> {
        const existing = await tx.bank.findFirst({
            where: { name: { equals: name, mode: 'insensitive' } },
            select: { id: true },
        });
        if (existing) return existing.id;

        // No matching master-data bank — create an ad-hoc one with a unique code.
        const created = await tx.bank.create({
            data: {
                name,
                bankCode: await this.generateUniqueBankCode(tx),
            },
            select: { id: true },
        });
        return created.id;
    }

    /**
     * Find an existing Branch by name under the given bank, or create a new one with a unique
     * (per-bank) branch code. Returns the branch id. Used for EDIT_AND_APPROVE of the branch name.
     */
    private async resolveBranchIdByName(tx: Prisma.TransactionClient, bankId: string, name: string): Promise<string> {
        const existing = await tx.branch.findFirst({
            where: {
                bankId,
                name: { equals: name, mode: 'insensitive' },
            },
            select: { id: true },
        });
        if (existing) return existing.id;

        const created = await tx.branch.create({
            data: {
                bankId,
                name,
                branchCode: await this.generateUniqueBranchCode(tx, bankId),
            },
            select: { id: true },
        });
        return created.id;
    }

    /**
     * Generate a unique bankCode for a newly created ad-hoc Bank.
     */
    private async generateUniqueBankCode(tx: Prisma.TransactionClient): Promise<string> {
        for (let i = 0; i < 20; i++) {
            const code = `9${String(Date.now()).slice(-7)}${Math.floor(Math.random() * 10)}`;
            const exists = await tx.bank.findUnique({ where: { bankCode: code }, select: { id: true } });
            if (!exists) return code;
        }
        throw new BadRequestException('Unable to generate a unique bank code');
    }

    /**
     * Generate a unique branchCode for a newly created ad-hoc Branch (unique within its bank).
     */
    private async generateUniqueBranchCode(tx: Prisma.TransactionClient, bankId: string): Promise<string> {
        for (let i = 0; i < 20; i++) {
            const code = `E${String(Date.now()).slice(-8)}${Math.floor(Math.random() * 10)}`;
            const exists = await tx.branch.findFirst({
                where: { bankId, branchCode: code },
                select: { id: true },
            });
            if (!exists) return code;
        }
        throw new BadRequestException('Unable to generate a unique branch code');
    }

    /**
     * Review address details update (post-registration pending change only)
     * POST /admin/seller-accounts/:sellerId/review/address-details
     */
    async reviewAddressDetailsUpdate(
        sellerId: string,
        adminId: string,
        dto: ReviewAddressDetailsUpdateDto,
    ): Promise<{ success: boolean; message: string }> {
        const seller = await this.prisma.sellerAccount.findUnique({
            where: { id: sellerId },
            include: { addressDetails: true },
        });

        if (!seller || !seller.addressDetails) {
            throw new NotFoundException('Seller or address details not found');
        }

        const addr = seller.addressDetails as any;

        if (addr.pendingAddressReviewStatus !== FieldReviewStatus.PENDING) {
            throw new NotFoundException('No pending address details change found');
        }

        // Validate rejection reason if provided
        if (dto.action === 'REJECT' && dto.addressRejectReasonId) {
            const reason = await this.prisma.rejectionReason.findUnique({
                where: { id: dto.addressRejectReasonId },
            });
            if (!reason || reason.section !== 'ADDRESS_DETAILS') {
                throw new BadRequestException('Invalid rejection reason for address details');
            }
        }

        const now = new Date();

        if (dto.action === 'APPROVE') {
            // Promote all pending fields to live
            await this.prisma.sellerAddressDetails.update({
                where: { sellerId },
                data: {
                    // Promote pending → live
                    businessContactName:   addr.pendingBusinessContactName,
                    businessContactNumber: addr.pendingBusinessContactNumber,
                    businessAddressLine1:  addr.pendingBusinessAddressLine1,
                    businessAddressLine2:  addr.pendingBusinessAddressLine2,
                    businessLatitude:      addr.pendingBusinessLatitude,
                    businessLongitude:     addr.pendingBusinessLongitude,
                    businessCountryId:     addr.pendingBusinessCountryId,
                    businessProvinceId:    addr.pendingBusinessProvinceId,
                    businessDistrictId:    addr.pendingBusinessDistrictId,
                    businessCityId:        addr.pendingBusinessCityId,

                    isWarehouseSameAsBusiness: addr.pendingIsWarehouseSameAsBusiness,
                    warehouseContactName:   addr.pendingWarehouseContactName,
                    warehouseContactNumber: addr.pendingWarehouseContactNumber,
                    warehouseAddressLine1:  addr.pendingWarehouseAddressLine1,
                    warehouseAddressLine2:  addr.pendingWarehouseAddressLine2,
                    warehouseLatitude:      addr.pendingWarehouseLatitude,
                    warehouseLongitude:     addr.pendingWarehouseLongitude,
                    warehouseCountryId:     addr.pendingWarehouseCountryId,
                    warehouseProvinceId:    addr.pendingWarehouseProvinceId,
                    warehouseDistrictId:    addr.pendingWarehouseDistrictId,
                    warehouseCityId:        addr.pendingWarehouseCityId,

                    isReturnSameAsBusiness: addr.pendingIsReturnSameAsBusiness,
                    returnContactName:   addr.pendingReturnContactName,
                    returnContactNumber: addr.pendingReturnContactNumber,
                    returnAddressLine1:  addr.pendingReturnAddressLine1,
                    returnAddressLine2:  addr.pendingReturnAddressLine2,
                    returnLatitude:      addr.pendingReturnLatitude,
                    returnLongitude:     addr.pendingReturnLongitude,
                    returnCountryId:     addr.pendingReturnCountryId,
                    returnProvinceId:    addr.pendingReturnProvinceId,
                    returnDistrictId:    addr.pendingReturnDistrictId,
                    returnCityId:        addr.pendingReturnCityId,

                    // Clear all pending fields
                    pendingAddressReviewStatus:   'APPROVED',
                    pendingAddressRejectReasonId: null,
                    pendingAddressCustomReason:   null,
                    pendingAddressReviewedAt:     now,
                    pendingAddressReviewedBy:     adminId,
                    pendingAddressAutoRevertAt:   null,

                    pendingBusinessContactName: null, pendingBusinessContactNumber: null,
                    pendingBusinessAddressLine1: null, pendingBusinessAddressLine2: null,
                    pendingBusinessLatitude: null, pendingBusinessLongitude: null,
                    pendingBusinessCountryId: null, pendingBusinessProvinceId: null,
                    pendingBusinessDistrictId: null, pendingBusinessCityId: null,
                    pendingIsWarehouseSameAsBusiness: null,
                    pendingWarehouseContactName: null, pendingWarehouseContactNumber: null,
                    pendingWarehouseAddressLine1: null, pendingWarehouseAddressLine2: null,
                    pendingWarehouseLatitude: null, pendingWarehouseLongitude: null,
                    pendingWarehouseCountryId: null, pendingWarehouseProvinceId: null,
                    pendingWarehouseDistrictId: null, pendingWarehouseCityId: null,
                    pendingIsReturnSameAsBusiness: null,
                    pendingReturnContactName: null, pendingReturnContactNumber: null,
                    pendingReturnAddressLine1: null, pendingReturnAddressLine2: null,
                    pendingReturnLatitude: null, pendingReturnLongitude: null,
                    pendingReturnCountryId: null, pendingReturnProvinceId: null,
                    pendingReturnDistrictId: null, pendingReturnCityId: null,
                },
            });

            return { success: true, message: 'Address details update approved and applied' };
        } else {
            // REJECT — clear pending fields, set auto-revert at 48h, live data stays
            const autoRevertAt = new Date(now.getTime() + 48 * 60 * 60 * 1000);

            await this.prisma.sellerAddressDetails.update({
                where: { sellerId },
                data: {
                    pendingAddressReviewStatus:   'REJECTED',
                    pendingAddressRejectReasonId: dto.addressRejectReasonId || null,
                    pendingAddressCustomReason:   dto.addressCustomReason || null,
                    pendingAddressReviewedAt:     now,
                    pendingAddressReviewedBy:     adminId,
                    pendingAddressAutoRevertAt:   autoRevertAt,
                },
            });

            return { success: true, message: 'Address details update rejected' };
        }
    }
}