import {
    ProductStatus,
    ProductType,
    ConditionType,
    VideoType,
    WarrantyType,
    WarrantyUnit,
    ProductVariantStatus,
} from '@prisma/client';

// ============================================
// NESTED RESPONSE DTOs
// ============================================

export class BoxItemResponseDto {
    name: string;
    quantity: number;

    constructor(partial: Partial<BoxItemResponseDto>) {
        Object.assign(this, partial);
    }
}

export class SpecificationResponseDto {
    name: string;
    value: string;

    constructor(partial: Partial<SpecificationResponseDto>) {
        Object.assign(this, partial);
    }
}

export class VariantOptionImageResponseDto {
    id: string;
    mediaFileId: string;
    mediaFileUrl: string;
    sortOrder: number;
    isPrimary: boolean;

    constructor(partial: Partial<VariantOptionImageResponseDto>) {
        Object.assign(this, partial);
    }
}

export class VariantOptionResponseDto {
    id: string;
    name: string;
    sortOrder: number;
    images: VariantOptionImageResponseDto[];
    videoType: VideoType | null;
    videoUrl: string | null;
    videoFileId: string | null;
    videoFileUrl: string | null;

    constructor(partial: Partial<VariantOptionResponseDto>) {
        Object.assign(this, partial);
    }
}

export class VariantLevelResponseDto {
    id: string;
    name: string;
    sortOrder: number;
    hasImages: boolean;
    options: VariantOptionResponseDto[];

    constructor(partial: Partial<VariantLevelResponseDto>) {
        Object.assign(this, partial);
    }
}

export class ProductVariantResponseDto {
    id: string;
    variantName: string;
    variantSlug: string | null;
    customTitle: string | null;

    // Option references
    level1OptionId: string | null;
    level1OptionName: string | null;
    level2OptionId: string | null;
    level2OptionName: string | null;
    level3OptionId: string | null;
    level3OptionName: string | null;

    // Pricing
    price: number;
    offerPrice: number | null;
    offerValidFrom: Date | null;
    offerValidTo: Date | null;
    discountPercentage: number | null;

    // Stock
    stock: number;
    lowStockThreshold: number;
    purchaseLimit: number | null;

    // Logistics
    sellerSku: string | null;
    packageWeight: number;
    packageLength: number;
    packageWidth: number;
    packageHeight: number;
    volumetricWeight: number | null;

    // Custom info (overrides)
    hasCustomInfo: boolean;
    customHighlights: string[];
    customSpecifications: SpecificationResponseDto[] | null;
    customOverview: string | null;
    customWhatInBox: BoxItemResponseDto[] | null;
    customFreeItems: BoxItemResponseDto[] | null;
    customWarrantyType: WarrantyType | null;
    customWarrantyPeriod: number | null;
    customWarrantyUnit: WarrantyUnit | null;
    customWarrantyPolicy: string | null;

    // Status
    isEnabled: boolean;
    status: ProductVariantStatus;

    createdAt: Date;
    updatedAt: Date;

    constructor(partial: Partial<ProductVariantResponseDto>) {
        Object.assign(this, partial);
    }
}

// ============================================
// MAIN RESPONSE DTOs
// ============================================

/**
 * Full variable product response with all details
 */
export class VariableProductResponseDto {
    // Base Product Info
    id: string;
    productId: string | null;
    productType: ProductType;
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

    // Variable Product Settings
    changeTitleWithVariant: boolean;
    imageBearingLevelId: string | null;

    // Default Values
    defaultPrice: number | null;
    defaultOfferPrice: number | null;
    defaultOfferValidFrom: Date | null;
    defaultOfferValidTo: Date | null;
    defaultStock: number;
    defaultPurchaseLimit: number | null;
    defaultPackageWeight: number | null;
    defaultPackageLength: number | null;
    defaultPackageWidth: number | null;
    defaultPackageHeight: number | null;

    // Variant Levels & Options
    variantLevels: VariantLevelResponseDto[];

    // All Variants
    variants: ProductVariantResponseDto[];

    // Variant Statistics
    totalVariants: number;
    enabledVariants: number;
    totalStock: number;
    priceRange: {
        min: number;
        max: number;
    } | null;

    // Media - Product-level Images (used when no variant level has hasImages=true)
    images: VariantOptionImageResponseDto[];

    // Media - Video
    videoUrl: string | null;
    videoType: VideoType | null;
    videoFileId: string | null;
    videoFileUrl: string | null;

    // Media - Size Guide
    hasSizeGuide: boolean;
    sizeGuideImageId: string | null;
    sizeGuideImageUrl: string | null;

    // Common Product Details
    highlights: string[];
    specifications: SpecificationResponseDto[];
    overview: string;
    whatInBox: BoxItemResponseDto[] | null;
    freeItems: BoxItemResponseDto[] | null;

    // Import Information
    isImported: boolean;
    importCountryId: string | null;
    importCountryName: string | null;
    estimatedShippingDays: number | null;

    // Warranty
    warrantyType: WarrantyType | null;
    warrantyPeriod: number | null;
    warrantyUnit: WarrantyUnit | null;
    warrantyPolicy: string | null;

    // Review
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

    constructor(partial: Partial<VariableProductResponseDto>) {
        Object.assign(this, partial);
    }
}

/**
 * List item response for variable products (summary view)
 */
export class VariableProductListItemResponseDto {
    id: string;
    productId: string | null;
    title: string;
    slug: string | null;
    status: ProductStatus;
    availability: boolean;

    // Primary Image (from first variant's images or default)
    primaryImage: {
        mediaFileId: string;
        mediaFileUrl: string;
    } | null;

    // Category & Brand
    categoryName: string;
    brandName: string | null;

    // Price Range
    priceRange: {
        min: number;
        max: number;
    } | null;

    // Variant Statistics
    totalVariants: number;
    enabledVariants: number;
    totalStock: number;

    // Timestamps
    createdAt: Date;
    updatedAt: Date;
    publishedAt: Date | null;

    constructor(partial: Partial<VariableProductListItemResponseDto>) {
        Object.assign(this, partial);
    }
}

/**
 * Paginated response for variable product list
 */
export class PaginatedVariableProductResponseDto {
    data: VariableProductListItemResponseDto[];
    meta: {
        total: number;
        page: number;
        limit: number;
        totalPages: number;
        hasNextPage: boolean;
        hasPreviousPage: boolean;
    };

    constructor(
        data: VariableProductListItemResponseDto[],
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
 * Response for bulk edit operation
 */
export class BulkEditResultDto {
    success: boolean;
    updatedCount: number;
    failedCount: number;
    errors: {
        variantId: string;
        variantName: string;
        error: string;
    }[];

    constructor(partial: Partial<BulkEditResultDto>) {
        Object.assign(this, partial);
    }
}
