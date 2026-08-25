import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../../../prisma/prisma.service';
import { AddressDetailsResponseDto } from '../dto/address-details-response.dto';
import { UpdateAddressDetailsDto } from '../dto/update-address-details.dto';

@Injectable()
export class AddressDetailsService {
    constructor(private prisma: PrismaService) {}

    /**
     * Get current address details
     */
    async getAddressDetails(
        sellerId: string,
    ): Promise<AddressDetailsResponseDto> {
        const addressDetails =
            await this.prisma.sellerAddressDetails.findUnique({
                where: { sellerId },
                include: {
                    businessCountry: true,
                    businessProvince: true,
                    businessDistrict: true,
                    businessCity: true,
                    warehouseCountry: true,
                    warehouseProvince: true,
                    warehouseDistrict: true,
                    warehouseCity: true,
                    returnCountry: true,
                    returnProvince: true,
                    returnDistrict: true,
                    returnCity: true,
                    seller: {
                        include: {
                            store: true,
                        },
                    },
                },
            });

        if (!addressDetails) {
            throw new NotFoundException('Address details not found');
        }

        // Fetch rejection reason label if rejected
        let pendingAddressRejectReasonLabel: string | null = null;
        const addr = addressDetails as any;
        if (addr.pendingAddressRejectReasonId) {
            const reason = await this.prisma.rejectionReason.findUnique({
                where: { id: addr.pendingAddressRejectReasonId },
                select: { label: true },
            });
            pendingAddressRejectReasonLabel = reason?.label ?? null;
        }

        return this.mapToResponse({ ...addressDetails, pendingAddressRejectReasonLabel });
    }

    /**
     * Submit address update as a pending change (same pattern as store/bank/business).
     * Live fields are untouched until admin approves.
     */
    async updateAddressDetails(
        sellerId: string,
        dto: UpdateAddressDetailsDto,
    ): Promise<{
        success: boolean;
        message: string;
        data: AddressDetailsResponseDto;
    }> {
        const addressDetails =
            await this.prisma.sellerAddressDetails.findUnique({
                where: { sellerId },
            });

        if (!addressDetails) {
            throw new NotFoundException('Address details not found');
        }

        if (addressDetails.pendingAddressReviewStatus === 'PENDING') {
            throw new Error('You already have a pending address change awaiting admin review');
        }

        const now = new Date();
        if (addressDetails.pendingAddressReviewStatus === 'REJECTED') {
            const autoRevertAt = addressDetails.pendingAddressAutoRevertAt;
            if (!autoRevertAt || autoRevertAt < now) {
                throw new Error('Your address change was rejected and the resubmission window has expired. Please contact support.');
            }
        }

        const pendingWarehouseLatitude = dto.isWarehouseSameAsBusiness
            ? dto.businessLatitude
            : dto.warehouseLatitude || null;
        const pendingWarehouseLongitude = dto.isWarehouseSameAsBusiness
            ? dto.businessLongitude
            : dto.warehouseLongitude || null;
        const pendingReturnLatitude = dto.isReturnSameAsBusiness
            ? dto.businessLatitude
            : dto.returnLatitude || null;
        const pendingReturnLongitude = dto.isReturnSameAsBusiness
            ? dto.businessLongitude
            : dto.returnLongitude || null;

        const updated = await this.prisma.sellerAddressDetails.update({
            where: { sellerId },
            data: {
                // Store to pending fields only — live fields untouched
                pendingBusinessContactName:   dto.businessContactName,
                pendingBusinessContactNumber: dto.businessContactNumber,
                pendingBusinessAddressLine1:  dto.businessAddressLine1,
                pendingBusinessAddressLine2:  dto.businessAddressLine2 || null,
                pendingBusinessLatitude:      dto.businessLatitude,
                pendingBusinessLongitude:     dto.businessLongitude,
                pendingBusinessCountryId:     dto.businessCountryId,
                pendingBusinessProvinceId:    dto.businessProvinceId,
                pendingBusinessDistrictId:    dto.businessDistrictId,
                pendingBusinessCityId:        dto.businessCityId,

                pendingIsWarehouseSameAsBusiness: dto.isWarehouseSameAsBusiness,
                pendingWarehouseContactName:   dto.isWarehouseSameAsBusiness ? dto.businessContactName         : dto.warehouseContactName || null,
                pendingWarehouseContactNumber: dto.isWarehouseSameAsBusiness ? dto.businessContactNumber       : dto.warehouseContactNumber || null,
                pendingWarehouseAddressLine1:  dto.isWarehouseSameAsBusiness ? dto.businessAddressLine1        : dto.warehouseAddressLine1 || null,
                pendingWarehouseAddressLine2:  dto.isWarehouseSameAsBusiness ? dto.businessAddressLine2 || null : dto.warehouseAddressLine2 || null,
                pendingWarehouseLatitude:      pendingWarehouseLatitude,
                pendingWarehouseLongitude:     pendingWarehouseLongitude,
                pendingWarehouseCountryId:     dto.isWarehouseSameAsBusiness ? dto.businessCountryId           : dto.warehouseCountryId || null,
                pendingWarehouseProvinceId:    dto.isWarehouseSameAsBusiness ? dto.businessProvinceId          : dto.warehouseProvinceId || null,
                pendingWarehouseDistrictId:    dto.isWarehouseSameAsBusiness ? dto.businessDistrictId          : dto.warehouseDistrictId || null,
                pendingWarehouseCityId:        dto.isWarehouseSameAsBusiness ? dto.businessCityId              : dto.warehouseCityId || null,

                pendingIsReturnSameAsBusiness: dto.isReturnSameAsBusiness,
                pendingReturnContactName:   dto.isReturnSameAsBusiness ? dto.businessContactName         : dto.returnContactName || null,
                pendingReturnContactNumber: dto.isReturnSameAsBusiness ? dto.businessContactNumber       : dto.returnContactNumber || null,
                pendingReturnAddressLine1:  dto.isReturnSameAsBusiness ? dto.businessAddressLine1        : dto.returnAddressLine1 || null,
                pendingReturnAddressLine2:  dto.isReturnSameAsBusiness ? dto.businessAddressLine2 || null : dto.returnAddressLine2 || null,
                pendingReturnLatitude:      pendingReturnLatitude,
                pendingReturnLongitude:     pendingReturnLongitude,
                pendingReturnCountryId:     dto.isReturnSameAsBusiness ? dto.businessCountryId           : dto.returnCountryId || null,
                pendingReturnProvinceId:    dto.isReturnSameAsBusiness ? dto.businessProvinceId          : dto.returnProvinceId || null,
                pendingReturnDistrictId:    dto.isReturnSameAsBusiness ? dto.businessDistrictId          : dto.returnDistrictId || null,
                pendingReturnCityId:        dto.isReturnSameAsBusiness ? dto.businessCityId              : dto.returnCityId || null,

                // Mark as pending review
                pendingAddressReviewStatus:   'PENDING',
                pendingAddressRejectReasonId: null,
                pendingAddressCustomReason:   null,
                pendingAddressSubmittedAt:    new Date(),
                pendingAddressReviewedAt:     null,
                pendingAddressReviewedBy:     null,
                pendingAddressAutoRevertAt:   null,

                updatedAt: new Date(),
            },
            include: {
                businessCountry: true,
                businessProvince: true,
                businessDistrict: true,
                businessCity: true,
                warehouseCountry: true,
                warehouseProvince: true,
                warehouseDistrict: true,
                warehouseCity: true,
                returnCountry: true,
                returnProvince: true,
                returnDistrict: true,
                returnCity: true,
                seller: {
                    include: {
                        store: true,
                    },
                },
            },
        });

        return {
            success: true,
            message: 'Address change submitted for admin review',
            data: this.mapToResponse(updated),
        };
    }

    /**
     * Map database record to response DTO
     */
    private mapToResponse(data: any): AddressDetailsResponseDto {
        return {
            id: data.id,
            partnerId: data.seller!.partnerId,
            storeId: data.seller!.store!.id,

            // Business Address
            businessContactName: data.businessContactName,
            businessContactNumber: data.businessContactNumber,
            businessAddressLine1: data.businessAddressLine1,
            businessAddressLine2: data.businessAddressLine2,
            businessLatitude: data.businessLatitude ? Number(data.businessLatitude) : null,
            businessLongitude: data.businessLongitude ? Number(data.businessLongitude) : null,
            businessCountryId: data.businessCountryId,
            businessCountryName: data.businessCountry?.name || null,
            businessProvinceId: data.businessProvinceId,
            businessProvinceName: data.businessProvince?.name || null,
            businessDistrictId: data.businessDistrictId,
            businessDistrictName: data.businessDistrict?.name || null,
            businessCityId: data.businessCityId,
            businessCityName: data.businessCity?.name || null,

            // Warehouse Address
            isWarehouseSameAsBusiness: data.isWarehouseSameAsBusiness,
            warehouseContactName: data.warehouseContactName,
            warehouseContactNumber: data.warehouseContactNumber,
            warehouseAddressLine1: data.warehouseAddressLine1,
            warehouseAddressLine2: data.warehouseAddressLine2,
            warehouseLatitude: data.warehouseLatitude ? Number(data.warehouseLatitude) : null,
            warehouseLongitude: data.warehouseLongitude ? Number(data.warehouseLongitude) : null,
            warehouseCountryId: data.warehouseCountryId,
            warehouseCountryName: data.warehouseCountry?.name || null,
            warehouseProvinceId: data.warehouseProvinceId,
            warehouseProvinceName: data.warehouseProvince?.name || null,
            warehouseDistrictId: data.warehouseDistrictId,
            warehouseDistrictName: data.warehouseDistrict?.name || null,
            warehouseCityId: data.warehouseCityId,
            warehouseCityName: data.warehouseCity?.name || null,

            // Return Address
            isReturnSameAsBusiness: data.isReturnSameAsBusiness,
            returnContactName: data.returnContactName,
            returnContactNumber: data.returnContactNumber,
            returnAddressLine1: data.returnAddressLine1,
            returnAddressLine2: data.returnAddressLine2,
            returnLatitude: data.returnLatitude ? Number(data.returnLatitude) : null,
            returnLongitude: data.returnLongitude ? Number(data.returnLongitude) : null,
            returnCountryId: data.returnCountryId,
            returnCountryName: data.returnCountry?.name || null,
            returnProvinceId: data.returnProvinceId,
            returnProvinceName: data.returnProvince?.name || null,
            returnDistrictId: data.returnDistrictId,
            returnDistrictName: data.returnDistrict?.name || null,
            returnCityId: data.returnCityId,
            returnCityName: data.returnCity?.name || null,

            // Pending Change review status
            pendingAddressReviewStatus:   data.pendingAddressReviewStatus ?? null,
            pendingAddressRejectReasonId: data.pendingAddressRejectReasonId ?? null,
            pendingAddressRejectReasonLabel: data.pendingAddressRejectReasonLabel ?? null,
            pendingAddressCustomReason:   data.pendingAddressCustomReason ?? null,
            pendingAddressSubmittedAt:    data.pendingAddressSubmittedAt ?? null,
            pendingAddressRejectedAt:     data.pendingAddressReviewedAt ?? null,
            pendingAddressAutoRevertAt:   data.pendingAddressAutoRevertAt ?? null,
            pendingAddressHoursRemaining: data.pendingAddressAutoRevertAt
                ? Math.max(0, Math.ceil((new Date(data.pendingAddressAutoRevertAt).getTime() - Date.now()) / (1000 * 60 * 60)))
                : null,
            pendingAddressCanResubmit: data.pendingAddressReviewStatus === 'REJECTED'
                ? (data.pendingAddressAutoRevertAt ? new Date(data.pendingAddressAutoRevertAt).getTime() > Date.now() : false)
                : null,

            pendingBusinessContactName:   data.pendingBusinessContactName ?? null,
            pendingBusinessContactNumber: data.pendingBusinessContactNumber ?? null,
            pendingBusinessAddressLine1:  data.pendingBusinessAddressLine1 ?? null,
            pendingBusinessAddressLine2:  data.pendingBusinessAddressLine2 ?? null,
            pendingBusinessLatitude:      data.pendingBusinessLatitude ? Number(data.pendingBusinessLatitude) : null,
            pendingBusinessLongitude:     data.pendingBusinessLongitude ? Number(data.pendingBusinessLongitude) : null,
            pendingBusinessCountryId:     data.pendingBusinessCountryId ?? null,
            pendingBusinessProvinceId:    data.pendingBusinessProvinceId ?? null,
            pendingBusinessDistrictId:    data.pendingBusinessDistrictId ?? null,
            pendingBusinessCityId:        data.pendingBusinessCityId ?? null,

            pendingIsWarehouseSameAsBusiness: data.pendingIsWarehouseSameAsBusiness ?? null,
            pendingWarehouseContactName:   data.pendingWarehouseContactName ?? null,
            pendingWarehouseContactNumber: data.pendingWarehouseContactNumber ?? null,
            pendingWarehouseAddressLine1:  data.pendingWarehouseAddressLine1 ?? null,
            pendingWarehouseAddressLine2:  data.pendingWarehouseAddressLine2 ?? null,
            pendingWarehouseLatitude:      data.pendingWarehouseLatitude ? Number(data.pendingWarehouseLatitude) : null,
            pendingWarehouseLongitude:     data.pendingWarehouseLongitude ? Number(data.pendingWarehouseLongitude) : null,
            pendingWarehouseCountryId:     data.pendingWarehouseCountryId ?? null,
            pendingWarehouseProvinceId:    data.pendingWarehouseProvinceId ?? null,
            pendingWarehouseDistrictId:    data.pendingWarehouseDistrictId ?? null,
            pendingWarehouseCityId:        data.pendingWarehouseCityId ?? null,

            pendingIsReturnSameAsBusiness: data.pendingIsReturnSameAsBusiness ?? null,
            pendingReturnContactName:   data.pendingReturnContactName ?? null,
            pendingReturnContactNumber: data.pendingReturnContactNumber ?? null,
            pendingReturnAddressLine1:  data.pendingReturnAddressLine1 ?? null,
            pendingReturnAddressLine2:  data.pendingReturnAddressLine2 ?? null,
            pendingReturnLatitude:      data.pendingReturnLatitude ? Number(data.pendingReturnLatitude) : null,
            pendingReturnLongitude:     data.pendingReturnLongitude ? Number(data.pendingReturnLongitude) : null,
            pendingReturnCountryId:     data.pendingReturnCountryId ?? null,
            pendingReturnProvinceId:    data.pendingReturnProvinceId ?? null,
            pendingReturnDistrictId:    data.pendingReturnDistrictId ?? null,
            pendingReturnCityId:        data.pendingReturnCityId ?? null,

            // Computed canUpdate flag (status-aware)
            canUpdateAddressDetails: this.computeCanUpdate(
                data.pendingAddressReviewStatus,
                data.pendingAddressAutoRevertAt,
            ),

            createdAt: data.createdAt,
            updatedAt: data.updatedAt,
        };
    }

    private computeCanUpdate(
        reviewStatus: any,
        autoRevertAt: Date | null,
    ): boolean {
        if (reviewStatus === 'PENDING') {
            return false;
        }

        if (reviewStatus === 'REJECTED' && autoRevertAt) {
            const hoursRemaining = (autoRevertAt.getTime() - Date.now()) / (1000 * 60 * 60);
            return hoursRemaining > 0;
        }

        return true;
    }
}
