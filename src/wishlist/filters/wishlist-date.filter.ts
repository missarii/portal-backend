import { WishlistDateFilter } from '../dto/wishlist.dto';

export function buildWishlistDateFilter(filter?: WishlistDateFilter, year?: number): Record<string, Date> | null {
    if (year) {
        return {
            gte: new Date(`${year}-01-01T00:00:00.000Z`),
            lt: new Date(`${year + 1}-01-01T00:00:00.000Z`),
        };
    }
    if (!filter || filter === WishlistDateFilter.ALL) return null;

    const now = new Date();
    switch (filter) {
        case WishlistDateFilter.LAST_1_MONTH:
            return { gte: new Date(now.getFullYear(), now.getMonth() - 1, now.getDate()) };
        case WishlistDateFilter.LAST_3_MONTH:
            return { gte: new Date(now.getFullYear(), now.getMonth() - 3, now.getDate()) };
        case WishlistDateFilter.LAST_6_MONTH:
            return { gte: new Date(now.getFullYear(), now.getMonth() - 6, now.getDate()) };
        default:
            return null;
    }
}
