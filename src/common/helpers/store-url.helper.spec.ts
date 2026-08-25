import { buildStoreUrl } from './store-url.helper';

describe('buildStoreUrl', () => {
  it('builds a deep-linkable store URL with the seller CUID', () => {
    expect(buildStoreUrl('Nethma Store 🎨', 'cmsrfybct001mmt0xa3deqxhk')).toBe(
      'https://portal.lk/store/nethma-store/cmsrfybct001mmt0xa3deqxhk',
    );
  });

  it('normalizes repeated separators in the store slug', () => {
    expect(buildStoreUrl('  Tech---Mart & More  ', 'seller-cuid')).toBe(
      'https://portal.lk/store/tech-mart-more/seller-cuid',
    );
  });
});
