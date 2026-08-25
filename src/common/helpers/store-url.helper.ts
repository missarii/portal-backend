const PORTAL_STORE_BASE_URL = 'https://portal.lk/store';

/**
 * Builds the public seller store URL used by web and mobile deep links.
 *
 * Format: `https://portal.lk/store/{store-slug}/{sellerId}`.
 */
export function buildStoreUrl(storeName: string, sellerId: string): string {
  const slug = storeName
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');

  return `${PORTAL_STORE_BASE_URL}/${slug}/${sellerId}`;
}
