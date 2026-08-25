import { Injectable, Logger, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../../../prisma/prisma.service';
import { SubmitAddressDetailsDto, AddressDetailsResponseDto } from '../dto';
import { AddressDetailsStatus } from '@prisma/client';
import { SellerManagementService } from '../../../../admin/seller-management/services/seller-management.service';

@Injectable()
export class AddressDetailsService {
    private readonly logger = new Logger(AddressDetailsService.name);

    constructor(private prisma: PrismaService, private sellerManagementService: SellerManagementService) { }

    /**
     * Create address details with DISABLED status (called during seller signup)
     */
    async createAddressDetailsDisabled(sellerId: string, partnerId: string, storeId: string): Promise<AddressDetailsResponseDto> {
        this.logger.log(`Creating address details (DISABLED) for seller: ${sellerId}`);

        // Check if address details already exist
        const existing = await this.prisma.sellerAddressDetails.findUnique({
            where: { sellerId },
        });

        if (existing) {
            this.logger.log(`Address details already exist for seller: ${sellerId}`);
            return this.mapToResponse(existing);
        }

        // Create new address details with DISABLED status
        const addressDetails = await this.prisma.sellerAddressDetails.create({
            data: {
                sellerId,
                partnerId,
                storeId,
                status: AddressDetailsStatus.DISABLED,
                isWarehouseSameAsBusiness: false,
                isReturnSameAsBusiness: false,
            },
        });

        this.logger.log(`Address details created (DISABLED) for seller: ${sellerId}`);
        return this.mapToResponse(addressDetails);
    }

    /**
     * Initialize address details (DISABLED -> ACTIVE) when bank details is submitted
     * If address details don't exist, creates them first
     */
    async initializeAddressDetails(sellerId: string, partnerId?: string, storeId?: string): Promise<void> {
        try {
            const addressDetails = await this.prisma.sellerAddressDetails.findUnique({
                where: { sellerId },
            });

            if (!addressDetails) {
                // If address details don't exist, we need to create them first
                // This can happen during testing or if creation failed during signup
                if (!partnerId || !storeId) {
                    // Fetch seller account with store relation to get partnerId and storeId
                    const seller = await this.prisma.sellerAccount.findUnique({
                        where: { id: sellerId },
                        select: {
                            partnerId: true,
                            store: {
                                select: { storeId: true }
                            }
                        },
                    });

                    if (!seller) {
                        throw new NotFoundException('Seller account not found');
                    }

                    if (!seller.store) {
                        throw new NotFoundException('Store not found for seller');
                    }

                    partnerId = seller.partnerId;
                    storeId = seller.store.storeId;
                }

                // Create address details with ACTIVE status directly
                await this.prisma.sellerAddressDetails.create({
                    data: {
                        sellerId,
                        partnerId,
                        storeId,
                        status: AddressDetailsStatus.ACTIVE,
                        isWarehouseSameAsBusiness: false,
                        isReturnSameAsBusiness: false,
                    },
                });

                this.logger.log(`Address details created and activated for seller: ${sellerId}`);
                return;
            }

            // Only activate if currently DISABLED
            if (addressDetails.status === AddressDetailsStatus.DISABLED) {
                await this.prisma.sellerAddressDetails.update({
                    where: { sellerId },
                    data: {
                        status: AddressDetailsStatus.ACTIVE,
                    },
                });

                this.logger.log(`Address details activated for seller: ${sellerId}`);
            }
        } catch (error) {
            this.logger.error(`Failed to initialize address details: ${error.message}`, error.stack);
            // Don't throw error here - this is called as part of bank details submission
            // We log the error but continue
        }
    }

    /**
     * Get address details by seller ID
     */
    async getAddressDetails(sellerId: string): Promise<AddressDetailsResponseDto> {
        const addressDetails = await this.prisma.sellerAddressDetails.findUnique({
            where: { sellerId },
            include: {
                businessCountry: { select: { name: true } },
                businessProvince: { select: { name: true } },
                businessDistrict: { select: { name: true } },
                businessCity: { select: { name: true } },
                warehouseCountry: { select: { name: true } },
                warehouseProvince: { select: { name: true } },
                warehouseDistrict: { select: { name: true } },
                warehouseCity: { select: { name: true } },
                returnCountry: { select: { name: true } },
                returnProvince: { select: { name: true } },
                returnDistrict: { select: { name: true } },
                returnCity: { select: { name: true } },
            },
        });

        if (!addressDetails) {
            throw new NotFoundException('Address details not found');
        }

        return this.mapToResponse(addressDetails);
    }

    /**
     * Submit address details
     * Automatically approves and marks registration as complete
     */
    async submitAddressDetails(
        sellerId: string,
        dto: SubmitAddressDetailsDto
    ): Promise<AddressDetailsResponseDto> {
        // 1. Get address details and verify status
        const addressDetails = await this.prisma.sellerAddressDetails.findUnique({
            where: { sellerId },
        });

        if (!addressDetails) {
            throw new NotFoundException('Address details not found');
        }

        // Only allow submission if status is ACTIVE or REJECTED
        if (addressDetails.status !== AddressDetailsStatus.ACTIVE && addressDetails.status !== AddressDetailsStatus.REJECTED) {
            throw new BadRequestException(
                `Cannot submit address details. Current status: ${addressDetails.status}. Address details must be in ACTIVE or REJECTED status.`
            );
        }

        const isResubmission = addressDetails.status === AddressDetailsStatus.REJECTED;

        // 2. Validate business address fields
        this.validateBusinessAddress(dto);

        // 3. Validate warehouse address (if not same as business)
        if (!dto.isWarehouseSameAsBusiness) {
            this.validateWarehouseAddress(dto);
        }

        // 4. Validate return address (if not same as business)
        if (!dto.isReturnSameAsBusiness) {
            this.validateReturnAddress(dto);
        }

        // 5. Validate location IDs exist
        await this.validateLocations(dto);

        // 6. Prepare warehouse data (copy from business if same)
        const warehouseData = dto.isWarehouseSameAsBusiness ? {
            warehouseContactName: dto.businessContactName,
            warehouseContactNumber: dto.businessContactNumber,
            warehouseAddressLine1: dto.businessAddressLine1,
            warehouseAddressLine2: dto.businessAddressLine2,
            warehouseLatitude: dto.businessLatitude,
            warehouseLongitude: dto.businessLongitude,
            warehouseCountryId: dto.businessCountryId,
            warehouseProvinceId: dto.businessProvinceId,
            warehouseDistrictId: dto.businessDistrictId,
            warehouseCityId: dto.businessCityId,
        } : {
            warehouseContactName: dto.warehouseContactName,
            warehouseContactNumber: dto.warehouseContactNumber,
            warehouseAddressLine1: dto.warehouseAddressLine1,
            warehouseAddressLine2: dto.warehouseAddressLine2,
            warehouseLatitude: dto.warehouseLatitude,
            warehouseLongitude: dto.warehouseLongitude,
            warehouseCountryId: dto.warehouseCountryId,
            warehouseProvinceId: dto.warehouseProvinceId,
            warehouseDistrictId: dto.warehouseDistrictId,
            warehouseCityId: dto.warehouseCityId,
        };

        // 7. Prepare return data (copy from business if same)
        const returnData = dto.isReturnSameAsBusiness ? {
            returnContactName: dto.businessContactName,
            returnContactNumber: dto.businessContactNumber,
            returnAddressLine1: dto.businessAddressLine1,
            returnAddressLine2: dto.businessAddressLine2,
            returnLatitude: dto.businessLatitude,
            returnLongitude: dto.businessLongitude,
            returnCountryId: dto.businessCountryId,
            returnProvinceId: dto.businessProvinceId,
            returnDistrictId: dto.businessDistrictId,
            returnCityId: dto.businessCityId,
        } : {
            returnContactName: dto.returnContactName,
            returnContactNumber: dto.returnContactNumber,
            returnAddressLine1: dto.returnAddressLine1,
            returnAddressLine2: dto.returnAddressLine2,
            returnLatitude: dto.returnLatitude,
            returnLongitude: dto.returnLongitude,
            returnCountryId: dto.returnCountryId,
            returnProvinceId: dto.returnProvinceId,
            returnDistrictId: dto.returnDistrictId,
            returnCityId: dto.returnCityId,
        };

        const now = new Date();

        // 8. Update address details and mark as PENDING for admin review (no auto-approval)
        const updatedAddressDetails = await this.prisma.sellerAddressDetails.update({
            where: { sellerId },
            data: {
                // Business Address
                businessContactName: dto.businessContactName,
                businessContactNumber: dto.businessContactNumber,
                businessAddressLine1: dto.businessAddressLine1,
                businessAddressLine2: dto.businessAddressLine2,
                businessLatitude: dto.businessLatitude,
                businessLongitude: dto.businessLongitude,
                businessCountryId: dto.businessCountryId,
                businessProvinceId: dto.businessProvinceId,
                businessDistrictId: dto.businessDistrictId,
                businessCityId: dto.businessCityId,

                // Warehouse Address
                isWarehouseSameAsBusiness: dto.isWarehouseSameAsBusiness,
                ...warehouseData,

                // Return Address
                isReturnSameAsBusiness: dto.isReturnSameAsBusiness,
                ...returnData,

                // Mark as PENDING or RESUBMITTED depending on whether this is first submission or resubmission
                status: isResubmission ? AddressDetailsStatus.RESUBMITTED : AddressDetailsStatus.PENDING,
                submittedAt: isResubmission ? addressDetails.submittedAt : now,
                ...(isResubmission && {
                    resubmittedAt: now,
                    // Clear old rejection info on resubmission
                    adminCommands: null,
                    addressReviewStatus: null,
                    addressRejectReasonId: null,
                    addressCustomReason: null,
                    rejectedAt: null,
                }),
            },
            include: {
                businessCountry: { select: { name: true } },
                businessProvince: { select: { name: true } },
                businessDistrict: { select: { name: true } },
                businessCity: { select: { name: true } },
                warehouseCountry: { select: { name: true } },
                warehouseProvince: { select: { name: true } },
                warehouseDistrict: { select: { name: true } },
                warehouseCity: { select: { name: true } },
                returnCountry: { select: { name: true } },
                returnProvince: { select: { name: true } },
                returnDistrict: { select: { name: true } },
                returnCity: { select: { name: true } },
            },
        });

        this.logger.log(`Address details submitted for admin review - seller: ${sellerId}`);

        // Recalculate registration status after submission
        try {
            await this.sellerManagementService.recalculateRegistrationStatus(sellerId);
        } catch (err) {
            this.logger.error(`Failed to recalculate registration status: ${err.message}`);
        }

        return this.mapToResponse(updatedAddressDetails);
    }

    /**
     * Validate business address fields
     */
    private validateBusinessAddress(dto: SubmitAddressDetailsDto): void {
        if (!dto.businessContactName) {
            throw new BadRequestException('Business contact name is required');
        }
        if (!dto.businessContactNumber) {
            throw new BadRequestException('Business contact number is required');
        }
        if (!dto.businessAddressLine1) {
            throw new BadRequestException('Business address line 1 is required');
        }
        if (!dto.businessCountryId) {
            throw new BadRequestException('Business country is required');
        }
        if (!dto.businessProvinceId) {
            throw new BadRequestException('Business province is required');
        }
        if (!dto.businessDistrictId) {
            throw new BadRequestException('Business district is required');
        }
        if (!dto.businessCityId) {
            throw new BadRequestException('Business city is required');
        }
    }

    /**
     * Validate warehouse address fields (when not same as business)
     */
    private validateWarehouseAddress(dto: SubmitAddressDetailsDto): void {
        if (!dto.warehouseContactName) {
            throw new BadRequestException('Warehouse contact name is required when warehouse address is different from business address');
        }
        if (!dto.warehouseContactNumber) {
            throw new BadRequestException('Warehouse contact number is required when warehouse address is different from business address');
        }
        if (!dto.warehouseAddressLine1) {
            throw new BadRequestException('Warehouse address line 1 is required when warehouse address is different from business address');
        }
        if (!dto.warehouseCountryId) {
            throw new BadRequestException('Warehouse country is required when warehouse address is different from business address');
        }
        if (!dto.warehouseProvinceId) {
            throw new BadRequestException('Warehouse province is required when warehouse address is different from business address');
        }
        if (!dto.warehouseDistrictId) {
            throw new BadRequestException('Warehouse district is required when warehouse address is different from business address');
        }
        if (!dto.warehouseCityId) {
            throw new BadRequestException('Warehouse city is required when warehouse address is different from business address');
        }
    }

    /**
     * Validate return address fields (when not same as business)
     */
    private validateReturnAddress(dto: SubmitAddressDetailsDto): void {
        if (!dto.returnContactName) {
            throw new BadRequestException('Return contact name is required when return address is different from business address');
        }
        if (!dto.returnContactNumber) {
            throw new BadRequestException('Return contact number is required when return address is different from business address');
        }
        if (!dto.returnAddressLine1) {
            throw new BadRequestException('Return address line 1 is required when return address is different from business address');
        }
        if (!dto.returnCountryId) {
            throw new BadRequestException('Return country is required when return address is different from business address');
        }
        if (!dto.returnProvinceId) {
            throw new BadRequestException('Return province is required when return address is different from business address');
        }
        if (!dto.returnDistrictId) {
            throw new BadRequestException('Return district is required when return address is different from business address');
        }
        if (!dto.returnCityId) {
            throw new BadRequestException('Return city is required when return address is different from business address');
        }
    }

    /**
     * Validate all location IDs exist in database
     */
    private async validateLocations(dto: SubmitAddressDetailsDto): Promise<void> {
        // Validate business address locations
        const businessCountry = await this.prisma.country.findUnique({ where: { id: dto.businessCountryId } });
        if (!businessCountry) {
            throw new BadRequestException('Invalid business country selected');
        }

        const businessProvince = await this.prisma.province.findFirst({
            where: { id: dto.businessProvinceId, countryId: dto.businessCountryId }
        });
        if (!businessProvince) {
            throw new BadRequestException('Invalid business province selected for the chosen country');
        }

        const businessDistrict = await this.prisma.district.findFirst({
            where: { id: dto.businessDistrictId, provinceId: dto.businessProvinceId }
        });
        if (!businessDistrict) {
            throw new BadRequestException('Invalid business district selected for the chosen province');
        }

        const businessCity = await this.prisma.city.findFirst({
            where: { id: dto.businessCityId, districtId: dto.businessDistrictId }
        });
        if (!businessCity) {
            throw new BadRequestException('Invalid business city selected for the chosen district');
        }

        // Validate warehouse locations if different from business
        if (!dto.isWarehouseSameAsBusiness) {
            const warehouseCountry = await this.prisma.country.findUnique({ where: { id: dto.warehouseCountryId } });
            if (!warehouseCountry) {
                throw new BadRequestException('Invalid warehouse country selected');
            }

            const warehouseProvince = await this.prisma.province.findFirst({
                where: { id: dto.warehouseProvinceId, countryId: dto.warehouseCountryId }
            });
            if (!warehouseProvince) {
                throw new BadRequestException('Invalid warehouse province selected for the chosen country');
            }

            const warehouseDistrict = await this.prisma.district.findFirst({
                where: { id: dto.warehouseDistrictId, provinceId: dto.warehouseProvinceId }
            });
            if (!warehouseDistrict) {
                throw new BadRequestException('Invalid warehouse district selected for the chosen province');
            }

            const warehouseCity = await this.prisma.city.findFirst({
                where: { id: dto.warehouseCityId, districtId: dto.warehouseDistrictId }
            });
            if (!warehouseCity) {
                throw new BadRequestException('Invalid warehouse city selected for the chosen district');
            }
        }

        // Validate return locations if different from business
        if (!dto.isReturnSameAsBusiness) {
            const returnCountry = await this.prisma.country.findUnique({ where: { id: dto.returnCountryId } });
            if (!returnCountry) {
                throw new BadRequestException('Invalid return country selected');
            }

            const returnProvince = await this.prisma.province.findFirst({
                where: { id: dto.returnProvinceId, countryId: dto.returnCountryId }
            });
            if (!returnProvince) {
                throw new BadRequestException('Invalid return province selected for the chosen country');
            }

            const returnDistrict = await this.prisma.district.findFirst({
                where: { id: dto.returnDistrictId, provinceId: dto.returnProvinceId }
            });
            if (!returnDistrict) {
                throw new BadRequestException('Invalid return district selected for the chosen province');
            }

            const returnCity = await this.prisma.city.findFirst({
                where: { id: dto.returnCityId, districtId: dto.returnDistrictId }
            });
            if (!returnCity) {
                throw new BadRequestException('Invalid return city selected for the chosen district');
            }
        }
    }

    /**
     * Map to response DTO
     */
    private mapToResponse(addressDetails: any): AddressDetailsResponseDto {
        return {
            id: addressDetails.id,
            partnerId: addressDetails.partnerId,
            storeId: addressDetails.storeId,

            // Business Address
            businessContactName: addressDetails.businessContactName,
            businessContactNumber: addressDetails.businessContactNumber,
            businessAddressLine1: addressDetails.businessAddressLine1,
            businessAddressLine2: addressDetails.businessAddressLine2,
            businessLatitude: addressDetails.businessLatitude ? Number(addressDetails.businessLatitude) : null,
            businessLongitude: addressDetails.businessLongitude ? Number(addressDetails.businessLongitude) : null,
            businessCountryId: addressDetails.businessCountryId,
            businessCountryName: addressDetails.businessCountry?.name,
            businessProvinceId: addressDetails.businessProvinceId,
            businessProvinceName: addressDetails.businessProvince?.name,
            businessDistrictId: addressDetails.businessDistrictId,
            businessDistrictName: addressDetails.businessDistrict?.name,
            businessCityId: addressDetails.businessCityId,
            businessCityName: addressDetails.businessCity?.name,

            // Warehouse Address
            isWarehouseSameAsBusiness: addressDetails.isWarehouseSameAsBusiness,
            warehouseContactName: addressDetails.warehouseContactName,
            warehouseContactNumber: addressDetails.warehouseContactNumber,
            warehouseAddressLine1: addressDetails.warehouseAddressLine1,
            warehouseAddressLine2: addressDetails.warehouseAddressLine2,
            warehouseLatitude: addressDetails.warehouseLatitude ? Number(addressDetails.warehouseLatitude) : null,
            warehouseLongitude: addressDetails.warehouseLongitude ? Number(addressDetails.warehouseLongitude) : null,
            warehouseCountryId: addressDetails.warehouseCountryId,
            warehouseCountryName: addressDetails.warehouseCountry?.name,
            warehouseProvinceId: addressDetails.warehouseProvinceId,
            warehouseProvinceName: addressDetails.warehouseProvince?.name,
            warehouseDistrictId: addressDetails.warehouseDistrictId,
            warehouseDistrictName: addressDetails.warehouseDistrict?.name,
            warehouseCityId: addressDetails.warehouseCityId,
            warehouseCityName: addressDetails.warehouseCity?.name,

            // Return Address
            isReturnSameAsBusiness: addressDetails.isReturnSameAsBusiness,
            returnContactName: addressDetails.returnContactName,
            returnContactNumber: addressDetails.returnContactNumber,
            returnAddressLine1: addressDetails.returnAddressLine1,
            returnAddressLine2: addressDetails.returnAddressLine2,
            returnLatitude: addressDetails.returnLatitude ? Number(addressDetails.returnLatitude) : null,
            returnLongitude: addressDetails.returnLongitude ? Number(addressDetails.returnLongitude) : null,
            returnCountryId: addressDetails.returnCountryId,
            returnCountryName: addressDetails.returnCountry?.name,
            returnProvinceId: addressDetails.returnProvinceId,
            returnProvinceName: addressDetails.returnProvince?.name,
            returnDistrictId: addressDetails.returnDistrictId,
            returnDistrictName: addressDetails.returnDistrict?.name,
            returnCityId: addressDetails.returnCityId,
            returnCityName: addressDetails.returnCity?.name,

            // Status and Admin Actions
            status: addressDetails.status,
            adminCommands: addressDetails.adminCommands,

            // Admin Review Status
            addressReviewStatus: addressDetails.addressReviewStatus,
            addressRejectReasonId: addressDetails.addressRejectReasonId,
            addressCustomReason: addressDetails.addressCustomReason,

            // Timestamps
            createdAt: addressDetails.createdAt,
            updatedAt: addressDetails.updatedAt,
            submittedAt: addressDetails.submittedAt,
            approvedAt: addressDetails.approvedAt,
            rejectedAt: addressDetails.rejectedAt,
        };
    }

    /**
     * Check if all registration steps are approved and update isRegistrationComplete flag
     * Should be called after any admin approval action
     */
    async checkAndUpdateRegistrationComplete(sellerId: string): Promise<void> {
        try {
            // Fetch all registration details
            const seller = await this.prisma.sellerAccount.findUnique({
                where: { id: sellerId },
                select: {
                    isRegistrationComplete: true,
                    store: {
                        select: { status: true }
                    },
                    businessDetails: {
                        select: { status: true }
                    },
                    bankDetails: {
                        select: { status: true }
                    },
                    addressDetails: {
                        select: { status: true }
                    }
                }
            });

            if (!seller) {
                this.logger.warn(`Seller not found: ${sellerId}`);
                return;
            }

            // Check if all steps are approved
            const allApproved =
                seller.store?.status === 'APPROVED' &&
                seller.businessDetails?.status === 'APPROVED' &&
                seller.bankDetails?.status === 'APPROVED' &&
                seller.addressDetails?.status === 'APPROVED';

            // Update flag if all approved and not already complete
            if (allApproved && !seller.isRegistrationComplete) {
                await this.prisma.sellerAccount.update({
                    where: { id: sellerId },
                    data: { isRegistrationComplete: true }
                });
                this.logger.log(`✅ Registration completed for seller: ${sellerId}`);
            } else if (!allApproved && seller.isRegistrationComplete) {
                // If previously complete but now something is not approved (e.g., rejected)
                await this.prisma.sellerAccount.update({
                    where: { id: sellerId },
                    data: { isRegistrationComplete: false }
                });
                this.logger.log(`⚠️ Registration status reverted for seller: ${sellerId}`);
            }
        } catch (error) {
            this.logger.error(`Failed to check registration complete: ${error.message}`, error.stack);
        }
    }
}
