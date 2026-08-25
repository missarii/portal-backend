export class AddressDetailsResponseDto {
    id: string;
    partnerId: string;
    storeId: string;

    // ==================== APPROVED LIVE ADDRESS ====================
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

    // ==================== PENDING CHANGE ====================
    pendingAddressReviewStatus: string | null;
    pendingAddressRejectReasonId: string | null;
    pendingAddressRejectReasonLabel: string | null;
    pendingAddressCustomReason: string | null;
    pendingAddressSubmittedAt: Date | null;
    pendingAddressRejectedAt: Date | null;
    pendingAddressAutoRevertAt: Date | null;
    pendingAddressHoursRemaining: number | null;
    pendingAddressCanResubmit: boolean | null;
    canUpdateAddressDetails: boolean;

    pendingBusinessContactName: string | null;
    pendingBusinessContactNumber: string | null;
    pendingBusinessAddressLine1: string | null;
    pendingBusinessAddressLine2: string | null;
    pendingBusinessLatitude: number | null;
    pendingBusinessLongitude: number | null;
    pendingBusinessCountryId: string | null;
    pendingBusinessProvinceId: string | null;
    pendingBusinessDistrictId: string | null;
    pendingBusinessCityId: string | null;

    pendingIsWarehouseSameAsBusiness: boolean | null;
    pendingWarehouseContactName: string | null;
    pendingWarehouseContactNumber: string | null;
    pendingWarehouseAddressLine1: string | null;
    pendingWarehouseAddressLine2: string | null;
    pendingWarehouseLatitude: number | null;
    pendingWarehouseLongitude: number | null;
    pendingWarehouseCountryId: string | null;
    pendingWarehouseProvinceId: string | null;
    pendingWarehouseDistrictId: string | null;
    pendingWarehouseCityId: string | null;

    pendingIsReturnSameAsBusiness: boolean | null;
    pendingReturnContactName: string | null;
    pendingReturnContactNumber: string | null;
    pendingReturnAddressLine1: string | null;
    pendingReturnAddressLine2: string | null;
    pendingReturnLatitude: number | null;
    pendingReturnLongitude: number | null;
    pendingReturnCountryId: string | null;
    pendingReturnProvinceId: string | null;
    pendingReturnDistrictId: string | null;
    pendingReturnCityId: string | null;

    createdAt: Date;
    updatedAt: Date;
}
