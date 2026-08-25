export interface SellerProfileDto {
    id: string;
    partnerId: string;
    storeName: string | null;
    storeId: string;
    description: string | null;
    logo: string | null;
    banner: string | null;
    isHolidayMode: boolean;
    holidayModeEndDate: Date | null;
    totalProducts: number;
    approvedProducts: number;
    joinedAt: Date;
}

export interface SellerProductItem {
    id: string;
    productId: string | null;
    productType: string;
    title: string;
    slug: string | null;
    condition: string;
    displayPrice: number;
    offerPrice: number | null;
    currency: string;
    availability: boolean;
    primaryImage: string | null;
    thumbnailImage: string | null;
    publishedAt: Date | null;
}

export interface SellerProductsResponseDto {
    seller: SellerProfileDto;
    products: SellerProductItem[];
    pagination: {
        total: number;
        page: number;
        limit: number;
        totalPages: number;
        hasNext: boolean;
        hasPrev: boolean;
    };
}
