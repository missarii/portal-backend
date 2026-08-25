import { ProductType, ProductStatus, WholesaleDiscountType } from '@prisma/client';

/**
 * Unified product list item — works for all 4 product types.
 */
export class SellerProductListItemDto {
    id: string;
    productId: string | null;
    productType: ProductType;
    title: string;
    slug: string | null;
    status: ProductStatus;
    availability: boolean;

    primaryImage: { url: string; thumbnailUrl: string | null } | null;

    categoryLevel1Name: string | null;
    categoryLevel2Name: string | null;
    categoryLevel3Name: string;

    brandName: string | null;

    /** Starting/minimum price across variants (null for wholesale where tiers define pricing) */
    priceFrom: number | null;
    /** Maximum price across variants — only for VARIABLE type, null otherwise */
    priceTo: number | null;

    /** For wholesale products: the discount type (e.g., CARTON_FIXED_PRICE, FIXED_PRICE, etc.) */
    discountType: WholesaleDiscountType | null;
    /** For wholesale products: the complete price tiers array */
    priceTiers: any[] | null;

    totalStock: number;
    variantCount: number;

    rejectionReasons: string[];
    rejectionCustomReason: string | null;

    stats: {
        views: number;
        wishlists: number;
        carts: number;
        orders: number;
    };

    createdAt: Date;
    updatedAt: Date;
    submittedAt: Date | null;
    approvedAt: Date | null;
    rejectedAt: Date | null;
    lastEditedAt: Date | null;

    constructor(partial: Partial<SellerProductListItemDto>) {
        Object.assign(this, partial);
    }
}

export class SellerProductStatusCountsDto {
    all: number;
    active: number;       // APPROVED
    inactive: number;     // INACTIVE
    outOfStock: number;   // OUT_OF_STOCK
    underReview: number;  // UNDER_REVIEW + PENDING combined
    pending: number;      // PENDING only (submitted, not yet claimed)
    draft: number;
    rejected: number;
    deleted: number;
    violation: number;
}

export class SellerProductListResponseDto {
    success: boolean = true;
    message: string = 'Products retrieved successfully';
    data: SellerProductListItemDto[];
    statusCounts: SellerProductStatusCountsDto;
    pagination: {
        page: number;
        limit: number;
        total: number;
        totalPages: number;
        hasNext: boolean;
        hasPrev: boolean;
    };

    constructor(
        data: SellerProductListItemDto[],
        total: number,
        page: number,
        limit: number,
        statusCounts: SellerProductStatusCountsDto,
    ) {
        this.data = data;
        this.statusCounts = statusCounts;
        this.pagination = {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit) || 1,
            hasNext: page < Math.ceil(total / limit),
            hasPrev: page > 1,
        };
    }
}