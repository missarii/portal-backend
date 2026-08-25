import { ProductStatus, ProductType, WholesaleDiscountType } from '@prisma/client';

export class WholesaleProductImageResponseDto {
    id: string;
    mediaFileId: string;
    mediaFileUrl: string;
    sortOrder: number;
    isPrimary: boolean;

    constructor(data: Partial<WholesaleProductImageResponseDto>) {
        Object.assign(this, data);
    }
}

export class WholesaleSpecificationResponseDto {
    name: string;
    value: string;

    constructor(data: Partial<WholesaleSpecificationResponseDto>) {
        Object.assign(this, data);
    }
}

export class WholesaleBoxItemResponseDto {
    name: string;
    quantity: number;

    constructor(data: Partial<WholesaleBoxItemResponseDto>) {
        Object.assign(this, data);
    }
}

/**
 * Full response DTO for a Wholesale Single Product
 */
export class WholesaleSingleProductResponseDto {
    // Base product identifiers
    id: string;
    productId: string | null;
    productType: ProductType;

    // Basic info
    title: string;
    slug: string | null;
    status: ProductStatus;
    availability: boolean;

    // Category
    categoryLevel1Id: string | null;
    categoryLevel2Id: string | null;
    categoryLevel3Id: string;
    categoryName: string;

    // Brand
    brandId: string | null;
    brandName: string | null;
    isBrandPending: boolean;
    pendingBrandName: string | null;

    // Condition
    condition: string | null;

    // Media
    images: WholesaleProductImageResponseDto[];
    videoUrl: string | null;
    videoType: string | null;
    videoFileId: string | null;
    videoFileUrl: string | null;
    hasSizeGuide: boolean;
    sizeGuideImageId: string | null;
    sizeGuideImageUrl: string | null;

    // Product details
    highlights: string[];
    specifications: WholesaleSpecificationResponseDto[];
    overview: string;
    whatInBox: WholesaleBoxItemResponseDto[] | null;
    freeItems: WholesaleBoxItemResponseDto[] | null;

    // Wholesale Pricing
    discountType: WholesaleDiscountType;
    priceTiers: any[]; // Computed tier objects stored as JSON
    minimumOrderQuantity: number;

    // Stock
    stock: number;
    lowStockThreshold: number;

    // Logistics
    hasSellerSku: boolean;
    sellerSku: string | null;
    packageWeight: number;
    packageLength: number;
    packageWidth: number;
    packageHeight: number;
    volumetricWeight: number | null;

    // Import info
    isImported: boolean;
    importCountryId: string | null;
    importCountryName: string | null;
    estimatedShippingDays: number | null;

    // Warranty
    warrantyType: string;
    warrantyPeriod: number | null;
    warrantyUnit: string | null;
    warrantyPolicy: string | null;

    // Admin review
    reviewedBy: string | null;
    reviewedAt: Date | null;
    reviewNotes: string | null;
    rejectionReasons: string[];
    rejectionCustomReason: string | null;

    // Ownership
    sellerId: string;
    storeId: string;
    storeName: string;

    // Timestamps
    createdAt: Date;
    updatedAt: Date;
    publishedAt: Date | null;
    submittedAt: Date | null;
    approvedAt: Date | null;
    rejectedAt: Date | null;
    lastEditedAt: Date | null;

    constructor(data: Partial<WholesaleSingleProductResponseDto>) {
        Object.assign(this, data);
    }
}

/**
 * List item response DTO (lightweight — for product list views)
 */
export class WholesaleProductListItemResponseDto {
    id: string;
    productId: string | null;
    title: string;
    slug: string | null;
    status: ProductStatus;
    availability: boolean;
    primaryImage: { mediaFileId: string; mediaFileUrl: string } | null;
    categoryName: string;
    brandName: string | null;
    discountType: WholesaleDiscountType;
    minimumOrderQuantity: number;
    stock: number;
    createdAt: Date;
    updatedAt: Date;
    publishedAt: Date | null;

    constructor(data: Partial<WholesaleProductListItemResponseDto>) {
        Object.assign(this, data);
    }
}

/**
 * Paginated product list response
 */
export class PaginatedWholesaleProductResponseDto {
    data: WholesaleProductListItemResponseDto[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;

    constructor(
        data: WholesaleProductListItemResponseDto[],
        total: number,
        page: number,
        limit: number,
    ) {
        this.data = data;
        this.total = total;
        this.page = page;
        this.limit = limit;
        this.totalPages = Math.ceil(total / limit);
    }
}
