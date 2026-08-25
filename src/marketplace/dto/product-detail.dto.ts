// ─── Shared primitives ────────────────────────────────────────────────────────

export interface CategoryHierarchy {
    level1: { id: string; name: string } | null;
    level2: { id: string; name: string } | null;
    level3: { id: string; name: string } | null;
}

export interface ProductImageItem {
    url: string;
    thumbnailUrl: string | null;
    isPrimary: boolean;
    sortOrder: number;
}

export interface OptionImageItem {
    url: string;
    thumbnailUrl: string | null;
    isPrimary: boolean;
    sortOrder: number;
}

// ─── Type-specific details ────────────────────────────────────────────────────

/**
 * Details for ProductType = SINGLE
 */
export interface SingleProductDetails {
    price: number;
    hasOfferPrice: boolean;
    offerPrice: number | null;
    offerValidFrom: Date | null;
    offerValidTo: Date | null;
    discountPercentage: number | null;
    stock: number;
    hasPurchaseLimit: boolean;
    purchaseLimit: number | null;
    hasSellerSku: boolean;
    sellerSku: string | null;
    packageWeight: number;
    packageLength: number;
    packageWidth: number;
    packageHeight: number;
    volumetricWeight: number | null;
}

/**
 * One option within a variant level (e.g. "Red", "Large").
 * Only the level with hasImages=true will have image/video data.
 */
export interface VariantOptionItem {
    id: string;
    name: string;
    sortOrder: number;
    images: OptionImageItem[];
    /** YOUTUBE | UPLOAD | null — tells the frontend how to render the video */
    videoType: 'YOUTUBE' | 'UPLOAD' | null;
    /** Resolved video URL: YouTube link (YOUTUBE) or S3 URL (UPLOAD) */
    videoUrl: string | null;
}

export interface VariantLevelItem {
    id: string;
    name: string;
    sortOrder: number;
    hasImages: boolean;
    options: VariantOptionItem[];
}

/**
 * A single variant combination (e.g. Red + L + Cotton).
 * customHighlights/customSpecifications etc. are only populated when hasCustomInfo=true.
 */
export interface VariantItem {
    id: string;
    variantName: string;
    variantSlug: string | null;
    /** Full title including base product title — only set when changeTitleWithVariant=true or seller provided a custom title */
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
    sellerSku: string | null;
    packageWeight: number;
    packageLength: number;
    packageWidth: number;
    packageHeight: number;
    volumetricWeight: number | null;
    hasCustomInfo: boolean;
    // Custom content overrides (non-null only when hasCustomInfo=true)
    customHighlights: string[] | null;
    customSpecifications: any | null;
    customOverview: string | null;
    customWhatInBox: any[] | null;
    customFreeItems: any[] | null;
    customWarranty: {
        type: string;
        period: number | null;
        unit: string | null;
        policy: string | null;
    } | null;
}

/**
 * Details for ProductType = VARIABLE
 */
export interface VariableProductDetails {
    /** When true, each variant's customTitle holds the full display title (base title + options) */
    changeTitleWithVariant: boolean;
    /** Min/max across all enabled variants */
    priceRange: { min: number; max: number } | null;
    offerPriceRange: { min: number; max: number } | null;
    totalStock: number;
    totalVariants: number;
    enabledVariants: number;
    variantLevels: VariantLevelItem[];
    variants: VariantItem[];
}

/**
 * Details for ProductType = WHOLESALE_SINGLE
 * priceTiers structure varies by discountType:
 *   FIXED_PRICE:             { minQuantity, unitPrice }
 *   DISCOUNT_AMOUNT:         { minQuantity, unitPrice, discountAmount, finalUnitPrice }
 *   DISCOUNT_PERCENTAGE:     { minQuantity, unitPrice, discountPercentage, finalUnitPrice }
 *   CARTON_FIXED_PRICE:      { minCartons, cartonPrice, unitsPerCarton, unitPrice }
 *   CARTON_DISCOUNT_AMOUNT:  { minCartons, cartonPrice, unitsPerCarton, discountAmount, unitPrice, finalCartonPrice }
 *   CARTON_DISCOUNT_PERCENTAGE: { minCartons, cartonPrice, unitsPerCarton, discountPercentage, unitPrice, finalCartonPrice }
 */
export interface WholesaleSingleDetails {
    discountType: string;
    priceTiers: any[];
    minimumOrderQuantity: number;
    stock: number;
    hasSellerSku: boolean;
    sellerSku: string | null;
    packageWeight: number;
    packageLength: number;
    packageWidth: number;
    packageHeight: number;
    volumetricWeight: number | null;
}

export interface WholesaleVariantItem {
    id: string;
    variantName: string;
    variantSlug: string | null;
    level1Option: { id: string; name: string } | null;
    level2Option: { id: string; name: string } | null;
    level3Option: { id: string; name: string } | null;
    /** Seller toggle — buyer should check this before placing order */
    availability: boolean;
    stock: number;
    hasSellerSku: boolean;
    sellerSku: string | null;
    packageWeight: number;
    packageLength: number;
    packageWidth: number;
    packageHeight: number;
    volumetricWeight: number | null;
}

/**
 * Details for ProductType = WHOLESALE_VARIABLE
 * Price tiers are SHARED by all variants — variants only differ by stock/logistics.
 */
export interface WholesaleVariableDetails {
    discountType: string;
    priceTiers: any[];
    minimumOrderQuantity: number;
    variantLevels: VariantLevelItem[];
    variants: WholesaleVariantItem[];
    totalVariants: number;
    totalStock: number;
}

// ─── Return policy ────────────────────────────────────────────────────────────

export interface ReturnPolicyDto {
    /** Condition code C1–C8 for this product's L3 category */
    conditionCode: string;
    /** true = returnable category (Tag B); false = non-returnable category (Tag A) */
    returnable: boolean;
    tag: {
        /** 'A' = "This Item Cannot Be Returned"; 'B' = "14 Days Return Window" */
        type: 'A' | 'B';
        title: string;
        description: string;
    };
    /** Human-readable condition text for this code */
    conditionText: string;
    /** Fixed 14-day window for Tag B categories */
    returnWindowDays: number;
    /** Reasons shown on the return form (Tag B: full list; Tag A: exceptions only) */
    validReturnReasons: string[];
    /** Extra note for non-returnable categories (e.g. contact Customer Care); null for returnable */
    exceptionNote: string | null;
}

// ─── Delivery summary (inline on the product view) ─────────────────────────────

export interface DeliveryAddressDto {
    id: string;
    userId: string;
    type: string;
    isDefault: boolean;
    contactName: string;
    contactNumber: string;
    addressLine1: string;
    addressLine2: string | null;
    countryId: string;
    provinceId: string;
    districtId: string;
    cityId: string;
    createdAt: Date;
    updatedAt: Date;
    country: { id: string; name: string; code: string; phoneCode: string; flagEmoji: string | null } | null;
    province: { id: string; name: string; code: string } | null;
    district: { id: string; name: string; code: string } | null;
    city: { id: string; name: string } | null;
}

export interface DeliveryInfoDto {
    /** Logged-in buyer's full default address, or null for guest / no address */
    deliverTo: DeliveryAddressDto | null;
    /** Fallback location label shown when deliverTo is null (frontend shows "Change") */
    defaultLocation: string;
    deliveryFee: number;
    estimatedDelivery: { earliest: string; latest: string };
    codAvailable: boolean;
    isImported: boolean;
    importCountry: string | null;
}

// ─── Top-level product detail ─────────────────────────────────────────────────

export interface ProductDetailDto {
    id: string;
    productId: string | null;
    productType: string;
    title: string;
    slug: string | null;
    condition: string;
    highlights: string[];
    specifications: any | null;
    overview: string;
    whatInBox: any[] | null;
    freeItems: any[] | null;
    warranty: {
        type: string;
        period: number | null;
        unit: string | null;
        policy: string | null;
    };
    hasSizeGuide: boolean;
    sizeGuideImageUrl: string | null;
    /** YOUTUBE | UPLOAD | null — tells the frontend how to render the video */
    videoType: 'YOUTUBE' | 'UPLOAD' | null;
    /** Resolved video URL: YouTube link (YOUTUBE) or S3 URL (UPLOAD) */
    videoUrl: string | null;
    images: ProductImageItem[];
    category: CategoryHierarchy;
    brand: { id: string; name: string } | null;
    seller: {
        id: string;
        storeName: string | null;
        storeId: string;
        logo: string | null;
        banner: string | null;
        description: string | null;
        isHolidayMode: boolean;
        holidayModeEndDate: Date | null;
        joinedAt: Date;
    } | null;
    shipping: {
        isImported: boolean;
        importCountry: string | null;
        estimatedShippingDays: number | null;
    };
    returnPolicy: ReturnPolicyDto;
    delivery: DeliveryInfoDto;
    availability: boolean;
    currency: string;
    publishedAt: Date | null;
    updatedAt: Date;

    // Exactly one of the four type-specific blocks will be non-null
    singleDetails: SingleProductDetails | null;
    variableDetails: VariableProductDetails | null;
    wholesaleSingleDetails: WholesaleSingleDetails | null;
    wholesaleVariableDetails: WholesaleVariableDetails | null;

    // true when the authenticated user has this product in their wishlist; false for guests
    isWishlisted: boolean;
}
