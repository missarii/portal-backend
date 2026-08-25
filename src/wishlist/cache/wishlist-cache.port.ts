export const WISHLIST_CACHE = Symbol('WISHLIST_CACHE');

export interface WishlistCachePort {
    getProductIds(userId: string): Promise<string[] | null>;
    setProductIds(userId: string, productIds: string[]): Promise<void>;
    isProductWishlisted(userId: string, productId: string): Promise<boolean | null>;
    getCount(userId: string): Promise<number | null>;
    invalidate(userId: string): Promise<void>;
}
