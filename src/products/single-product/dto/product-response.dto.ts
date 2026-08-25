import {
    ProductStatus,
    ProductType,
    ConditionType,
    VideoType,
    WarrantyType,
    WarrantyUnit,
} from '@prisma/client';

/**
 * Response DTO for Box Item
 */
export class BoxItemResponseDto {
    name: string;
    quantity: number;

    constructor(partial: Partial<BoxItemResponseDto>) {
        Object.assign(this, partial);
    }
}

/**
 * Response DTO for Specification
 */
export class SpecificationResponseDto {
    name: string;
    value: string;

    constructor(partial: Partial<SpecificationResponseDto>) {
        Object.assign(this, partial);
    }
}

/**
 * Response DTO for Product Image
 */
export class ProductImageResponseDto {
    id: string;
    mediaFileId: string;
    mediaFileUrl: string;
    sortOrder: number;
    isPrimary: boolean;

    constructor(partial: Partial<ProductImageResponseDto>) {
        Object.assign(this, partial);
    }
}

/**
 * Response DTO for Single Product (detailed view)
 */
export class SingleProductResponseDto {
    // Product base info
    id: string;
    productId: string;
    productType: ProductType;
    title: string;
    slug: string | null;
    status: ProductStatus;
    availability: boolean;

    // Category information
    categoryLevel1Id: string | null;
    categoryLevel2Id: string | null;
    categoryLevel3Id: string;
    categoryName: string; // Leaf category name

    // Brand information
    brandId: string | null;
    brandName: string | null;
    isBrandPending: boolean;
    pendingBrandName: string | null;

    // Item condition
    condition: ConditionType;

    // Media - Images
    images: ProductImageResponseDto[];

    // Media - Video
    videoUrl: string | null;
    videoType: VideoType | null;
    videoFileId: string | null;
    videoFileUrl: string | null;

    // Media - Size Guide
    hasSizeGuide: boolean;
    sizeGuideImageId: string | null;
    sizeGuideImageUrl: string | null;

    // Product details
    highlights: string[];
    specifications: SpecificationResponseDto[];
    overview: string;
    whatInBox: BoxItemResponseDto[] | null;
    freeItems: BoxItemResponseDto[] | null;

    // Pricing (from SingleProduct)
    price: number;
    hasOfferPrice: boolean;
    offerPrice: number | null;
    offerValidFrom: Date | null;
    offerValidTo: Date | null;
    discountPercentage: number | null;

    // Stock management
    stock: number;
    lowStockThreshold: number;
    hasPurchaseLimit: boolean;
    purchaseLimit: number | null;

    // Logistics
    hasSellerSku: boolean;
    sellerSku: string | null;
    packageWeight: number;
    packageLength: number;
    packageWidth: number;
    packageHeight: number;
    volumetricWeight: number | null;

    // Import information
    isImported: boolean;
    importCountryId: string | null;
    importCountryName: string | null;
    estimatedShippingDays: number | null;

    // Warranty information
    warrantyType: WarrantyType;
    warrantyPeriod: number | null;
    warrantyUnit: WarrantyUnit | null;
    warrantyPolicy: string | null;

    // Admin review
    reviewedBy: string | null;
    reviewedAt: Date | null;
    reviewNotes: string | null;
    rejectionReasons: string[];
    rejectionCustomReason: string | null;

    // SEO
    metaTitle: string | null;
    metaDescription: string | null;
    searchKeywords: string[];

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

    constructor(partial: Partial<SingleProductResponseDto>) {
        Object.assign(this, partial);
    }
}

/**
 * Response DTO for Product List Item (summary view)
 */
export class ProductListItemResponseDto {
    id: string;
    productId: string;
    title: string;
    slug: string | null;
    status: ProductStatus;
    availability: boolean;

    // Primary image
    primaryImage: {
        mediaFileId: string;
        mediaFileUrl: string;
    } | null;

    // Category
    categoryName: string;

    // Brand
    brandName: string | null;

    // Pricing
    price: number;
    offerPrice: number | null;
    discountPercentage: number | null;

    // Stock
    stock: number;

    // Timestamps
    createdAt: Date;
    updatedAt: Date;
    publishedAt: Date | null;

    constructor(partial: Partial<ProductListItemResponseDto>) {
        Object.assign(this, partial);
    }
}

/**
 * Response DTO for Paginated Product List
 */
export class PaginatedProductResponseDto {
    success: boolean;
    message: string;
    data: ProductListItemResponseDto[];
    pagination: {
        page: number;
        limit: number;
        total: number;
        totalPages: number;
        hasNext: boolean;
        hasPrev: boolean;
    };

    constructor(
        data: ProductListItemResponseDto[],
        total: number,
        page: number,
        limit: number,
    ) {
        this.success = true;
        this.message = 'Products retrieved successfully';
        this.data = data;
        this.pagination = {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit),
            hasNext: page < Math.ceil(total / limit),
            hasPrev: page > 1,
        };
    }
}