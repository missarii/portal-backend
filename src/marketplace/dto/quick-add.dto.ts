export interface QuickAddOptionImage {
    url: string;
    thumbnailUrl: string | null;
    isPrimary: boolean;
    sortOrder: number;
}

export interface QuickAddVariantOption {
    id: string;
    name: string;
    sortOrder: number;
    images: QuickAddOptionImage[];
}

export interface QuickAddVariantLevel {
    id: string;
    name: string;
    sortOrder: number;
    hasImages: boolean;
    options: QuickAddVariantOption[];
}

export interface QuickAddProductImage {
    url: string;
    thumbnailUrl: string | null;
    isPrimary: boolean;
    sortOrder: number;
}

// ─── Variable ─────────────────────────────────────────────────────────────────

export interface QuickAddVariant {
    id: string;
    variantName: string;
    /** Populated when changeTitleWithVariant=true or seller set a custom title */
    customTitle: string | null;
    level1Option: { id: string; name: string } | null;
    level2Option: { id: string; name: string } | null;
    level3Option: { id: string; name: string } | null;
    price: number;
    offerPrice: number | null;
    discountPercentage: number | null;
    stock: number;
    isEnabled: boolean;
    purchaseLimit: number | null;
}

export interface VariableQuickAddDto {
    id: string;
    productId: string | null;
    productType: 'VARIABLE';
    title: string;
    /** When true, use customTitle per variant as the display title */
    changeTitleWithVariant: boolean;
    currency: string;
    hasSizeGuide: boolean;
    sizeGuideImageUrl: string | null;
    /** Product-level images — used when no variant level has hasImages=true */
    images: QuickAddProductImage[];
    variantLevels: QuickAddVariantLevel[];
    variants: QuickAddVariant[];
}

// ─── Wholesale Variable ───────────────────────────────────────────────────────

export interface QuickAddWholesaleVariant {
    id: string;
    variantName: string;
    level1Option: { id: string; name: string } | null;
    level2Option: { id: string; name: string } | null;
    level3Option: { id: string; name: string } | null;
    availability: boolean;
    stock: number;
}

export interface WholesaleVariableQuickAddDto {
    id: string;
    productId: string | null;
    productType: 'WHOLESALE_VARIABLE';
    title: string;
    currency: string;
    discountType: string;
    priceTiers: any[];
    minimumOrderQuantity: number;
    hasSizeGuide: boolean;
    sizeGuideImageUrl: string | null;
    /** Product-level images — used when no variant level has hasImages=true */
    images: QuickAddProductImage[];
    variantLevels: QuickAddVariantLevel[];
    variants: QuickAddWholesaleVariant[];
}

// ─── Union ────────────────────────────────────────────────────────────────────

export type QuickAddResponseDto = VariableQuickAddDto | WholesaleVariableQuickAddDto;
