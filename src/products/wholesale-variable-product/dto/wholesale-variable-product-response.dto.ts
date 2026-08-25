import {
    ProductStatus,
    ProductType,
    ConditionType,
    VideoType,
    WarrantyType,
    WarrantyUnit,
    ProductVariantStatus,
    WholesaleDiscountType,
} from '@prisma/client';

// ============================================
// NESTED RESPONSE DTOs
// ============================================

export class WholesaleBoxItemResponseDto {
    name: string;
    quantity: number;

    constructor(partial: Partial<WholesaleBoxItemResponseDto>) {
        Object.assign(this, partial);
    }
}

export class WholesaleVariableSpecificationResponseDto {
    name: string;
    value: string;

    constructor(partial: Partial<WholesaleVariableSpecificationResponseDto>) {
        Object.assign(this, partial);
    }
}

export class WholesaleVariantOptionImageResponseDto {
    id: string;
    mediaFileId: string;
    mediaFileUrl: string;
    sortOrder: number;
    isPrimary: boolean;

    constructor(partial: Partial<WholesaleVariantOptionImageResponseDto>) {
        Object.assign(this, partial);
    }
}

export class WholesaleVariantOptionResponseDto {
    id: string;
    name: string;
    sortOrder: number;
    images: WholesaleVariantOptionImageResponseDto[];
    videoType: VideoType | null;
    videoUrl: string | null;
    videoFileId: string | null;
    videoFileUrl: string | null;

    constructor(partial: Partial<WholesaleVariantOptionResponseDto>) {
        Object.assign(this, partial);
    }
}

export class WholesaleVariantLevelResponseDto {
    id: string;
    name: string;
    sortOrder: number;
    hasImages: boolean;
    options: WholesaleVariantOptionResponseDto[];

    constructor(partial: Partial<WholesaleVariantLevelResponseDto>) {
        Object.assign(this, partial);
    }
}

/**
 * Per-variant response — NO price fields (pricing is at product level via tiers).
 */
export class WholesaleProductVariantResponseDto {
    id: string;
    variantName: string;
    variantSlug: string | null;

    // Option references
    level1OptionId: string | null;
    level1OptionName: string | null;
    level2OptionId: string | null;
    level2OptionName: string | null;
    level3OptionId: string | null;
    level3OptionName: string | null;

    // Per-variant availability & stock
    availability: boolean;
    stock: number;
    lowStockThreshold: number;

    // Seller SKU
    hasSellerSku: boolean;
    sellerSku: string | null;

    // Logistics
    packageWeight: number;
    packageLength: number;
    packageWidth: number;
    packageHeight: number;
    volumetricWeight: number | null;

    // Status
    status: ProductVariantStatus;

    createdAt: Date;
    updatedAt: Date;

    constructor(partial: Partial<WholesaleProductVariantResponseDto>) {
        Object.assign(this, partial);
    }
}

// ============================================
// MAIN RESPONSE DTOs
// ============================================

/**
 * Full wholesale variable product response.
 */
export class WholesaleVariableProductResponseDto {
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
    condition: ConditionType | null;

    // Wholesale Pricing (product-level — shared by ALL variants)
    discountType: WholesaleDiscountType;
    priceTiers: any[];
    minimumOrderQuantity: number;

    // Variant configuration
    imageBearingLevelId: string | null;

    // Default values ("Apply To All Variants")
    defaultStock: number | null;
    defaultHasSellerSku: boolean;
    defaultSellerSku: string | null;
    defaultPackageWeight: number | null;
    defaultPackageLength: number | null;
    defaultPackageWidth: number | null;
    defaultPackageHeight: number | null;

    // Variant levels + options
    variantLevels: WholesaleVariantLevelResponseDto[];

    // Per-variant configurations
    variants: WholesaleProductVariantResponseDto[];

    // Variant statistics
    totalVariants: number;
    totalStock: number;

    // Media — product-level images (used when no variant level has hasImages=true)
    images: WholesaleVariantOptionImageResponseDto[];

    // Media — video
    videoUrl: string | null;
    videoType: VideoType | null;
    videoFileId: string | null;
    videoFileUrl: string | null;

    // Media — size guide
    hasSizeGuide: boolean;
    sizeGuideImageId: string | null;
    sizeGuideImageUrl: string | null;

    // Common product details
    highlights: string[];
    specifications: WholesaleVariableSpecificationResponseDto[];
    overview: string;
    whatInBox: WholesaleBoxItemResponseDto[] | null;
    freeItems: WholesaleBoxItemResponseDto[] | null;

    // Import information
    isImported: boolean;
    importCountryId: string | null;
    importCountryName: string | null;
    estimatedShippingDays: number | null;

    // Warranty
    warrantyType: WarrantyType | null;
    warrantyPeriod: number | null;
    warrantyUnit: WarrantyUnit | null;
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

    constructor(partial: Partial<WholesaleVariableProductResponseDto>) {
        Object.assign(this, partial);
    }
}

/**
 * Lightweight list item response for wholesale variable products.
 */
export class WholesaleVariableProductListItemResponseDto {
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

    totalVariants: number;
    totalStock: number;

    createdAt: Date;
    updatedAt: Date;
    publishedAt: Date | null;

    constructor(partial: Partial<WholesaleVariableProductListItemResponseDto>) {
        Object.assign(this, partial);
    }
}

/**
 * Paginated response for wholesale variable product list.
 */
export class PaginatedWholesaleVariableProductResponseDto {
    data: WholesaleVariableProductListItemResponseDto[];
    meta: {
        total: number;
        page: number;
        limit: number;
        totalPages: number;
        hasNextPage: boolean;
        hasPreviousPage: boolean;
    };

    constructor(
        data: WholesaleVariableProductListItemResponseDto[],
        total: number,
        page: number,
        limit: number,
    ) {
        this.data = data;
        this.meta = {
            total,
            page,
            limit,
            totalPages: Math.ceil(total / limit),
            hasNextPage: page < Math.ceil(total / limit),
            hasPreviousPage: page > 1,
        };
    }
}

/**
 * Result of a bulk edit operation on wholesale variants.
 */
export class WholesaleBulkEditResultDto {
    success: boolean;
    updatedCount: number;
    failedCount: number;
    errors: {
        variantId: string;
        variantName: string;
        error: string;
    }[];

    constructor(partial: Partial<WholesaleBulkEditResultDto>) {
        Object.assign(this, partial);
    }
}
