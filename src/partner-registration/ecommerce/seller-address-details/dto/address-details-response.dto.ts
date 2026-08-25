/**
 * Response DTO for seller address details
 */
export class AddressDetailsResponseDto {
    id: string;
    partnerId: string;
    storeId: string;

    // Business Address
    businessContactName: string | null;
    businessContactNumber: string | null;
    businessAddressLine1: string | null;
    businessAddressLine2: string | null;
    businessLatitude: number | null;
    businessLongitude: number | null;
    businessCountryId: string | null;
    businessCountryName: string | null;
    businessProvinceId: string | null;
    businessProvinceName: string | null;
    businessDistrictId: string | null;
    businessDistrictName: string | null;
    businessCityId: string | null;
    businessCityName: string | null;

    // Warehouse Address
    isWarehouseSameAsBusiness: boolean;
    warehouseContactName: string | null;
    warehouseContactNumber: string | null;
    warehouseAddressLine1: string | null;
    warehouseAddressLine2: string | null;
    warehouseLatitude: number | null;
    warehouseLongitude: number | null;
    warehouseCountryId: string | null;
    warehouseCountryName: string | null;
    warehouseProvinceId: string | null;
    warehouseProvinceName: string | null;
    warehouseDistrictId: string | null;
    warehouseDistrictName: string | null;
    warehouseCityId: string | null;
    warehouseCityName: string | null;

    // Return Address
    isReturnSameAsBusiness: boolean;
    returnContactName: string | null;
    returnContactNumber: string | null;
    returnAddressLine1: string | null;
    returnAddressLine2: string | null;
    returnLatitude: number | null;
    returnLongitude: number | null;
    returnCountryId: string | null;
    returnCountryName: string | null;
    returnProvinceId: string | null;
    returnProvinceName: string | null;
    returnDistrictId: string | null;
    returnDistrictName: string | null;
    returnCityId: string | null;
    returnCityName: string | null;

    // Status and Admin Actions
    status: string;
    adminCommands: any | null;

    // Admin Review Status
    addressReviewStatus: string | null;
    addressRejectReasonId: string | null;
    addressCustomReason: string | null;

    // Timestamps
    createdAt: Date;
    updatedAt: Date;
    submittedAt: Date | null;
    approvedAt: Date | null;
    rejectedAt: Date | null;
}
