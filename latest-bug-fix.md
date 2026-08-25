# Latest Bug Fix — Media Center Images/Videos Not Displaying in Wholesale Variant Product Preview

## Bug Report (QA)
> 1. Login to the Seller account.
> 2. Navigate to **Add Product → Wholesale Variant Product**.
> 3. Add required product details.
> 4. Add product images and videos from the **Media Center**.
> 5. Open **Product Preview**.
>
> **Expected:** Media Center images and videos display correctly in the Product Preview.
> **Actual:** Media Center images and videos are **not** displayed in the Product Preview.
>
> This is under **SellerProducts** and is **backend-related** (as the frontend team indicated).

---

## Root Cause

Media Center files are stored in Cloudflare R2. **Private** files (the default for files
added through the Media Center) are persisted in the database with an **empty**
`MediaFile.s3Url` — only `MediaFile.s3Key` is stored (see `media-s3.service.ts`:
`s3Url = isPublic ? publicUrl : ''`). To return a usable URL for a private file, the backend
must generate a **pre-signed URL** at read time (the media-center service already does this
in its own `resolveFileUrl`).

However, all four **seller product** preview/list mappers (Single, Variable,
Wholesale Single, and Wholesale Variable) returned the raw `MediaFile.s3Url` **directly**
(e.g. `mediaFileUrl: img.mediaFile.s3Url`, `videoFileUrl: product.videoFile?.s3Url`).

- For **public** files this worked (s3Url is populated).
- For **private / Media Center** files `s3Url` is empty → the API returned empty
  `mediaFileUrl` / `videoFileUrl`, so the frontend had no URL to render and the images and
  videos did **not** appear in the Product Preview.

This bug was still present (not previously solved) in the Wholesale Variant flow.

---

## Fix

### 1. `src/media-center/services/media-center.service.ts`
Added a public helper **`resolveMediaFileUrl(mediaFile)`**:

- `null`/`undefined` file → returns `null`.
- Public file (or file without a key) → returns the stored public URL.
- Private file → returns a **pre-signed URL** (1-hour TTL), so it renders/downloads.

```ts
async resolveMediaFileUrl(
  mediaFile: { s3Key?: string | null; isPublic?: boolean; s3Url?: string | null } | null | undefined,
): Promise<string | null> {
  if (!mediaFile) return null;
  if (!mediaFile.s3Key) return mediaFile.s3Url || null;
  return this.resolveFileUrl(mediaFile.s3Key, !!mediaFile.isPublic, mediaFile.s3Url || '');
}
```

### 2. Seller product services — resolve all Media Center URLs
The response mappers are now **async** and resolve every Media Center URL through
`mediaCenterService.resolveMediaFileUrl(...)`:

- `src/products/wholesale-variable-product/services/wholesale-variable-product.service.ts`
- `src/products/wholesale-single-product/services/wholesale-single-product.service.ts`
- `src/products/variable-product/services/variable-product.service.ts`
- `src/products/single-product/services/single-product.service.ts`

Each service resolves the following fields (per product type):

| Field | Before | After |
|---|---|---|
| Product-level images | `img.mediaFile.s3Url` | `resolveMediaFileUrl(img.mediaFile)` |
| Product-level video | `product.videoFile?.s3Url` | `resolveMediaFileUrl(product.videoFile)` |
| Size-guide image | `sizeGuideImage?.s3Url` | `resolveMediaFileUrl(sizeGuideImage)` |
| Variant option images (variable/wholesale-variable) | `img.mediaFile.s3Url` | `resolveMediaFileUrl(img.mediaFile)` |
| Variant option video (variable/wholesale-variable) | `opt.videoFile?.s3Url` | `resolveMediaFileUrl(opt.videoFile)` |
| List primary image | `img.mediaFile.s3Url` | `resolveMediaFileUrl(img.mediaFile)` |

Callers were updated to await the now-async mappers (`listProducts`/`list` use
`Promise.all`, and the `getProduct...ById` methods return the async mappers). DTO field
names and shapes are **unchanged** — only the returned URL values now resolve private files
correctly.

---

## API / Logic Change Summary

- **Endpoints:** the seller product **detail / Product Preview** and **list** endpoints for
  all four types — Single, Variable, Wholesale Single, Wholesale Variable. Routes, methods,
  auth, and response **shapes are unchanged**.
- **Behavior fix only:** `mediaFileUrl`, `videoFileUrl`, and `sizeGuideImageUrl` now return
  real, renderable URLs (public URL or pre-signed URL) instead of empty strings for private
  Media Center files.
- **No frontend changes required** — the frontend already reads the same fields.

---

## Files Changed

- `src/media-center/services/media-center.service.ts` — added public
  `resolveMediaFileUrl()`.
- `src/products/wholesale-variable-product/services/wholesale-variable-product.service.ts`
- `src/products/wholesale-single-product/services/wholesale-single-product.service.ts`
- `src/products/variable-product/services/variable-product.service.ts`
- `src/products/single-product/services/single-product.service.ts`

All four product services: resolve Media Center URLs in `mapToProductResponse` /
`mapToListItemResponse` (made async; nested maps use `Promise.all`).

---

## Verification Notes

- Backend: calling the product detail/preview endpoint returns non-empty `mediaFileUrl` /
  `videoFileUrl` / `sizeGuideImageUrl` for Media Center (private) files; private-file URLs
  are pre-signed R2 URLs (`X-Amz-Signature=...`).
- Frontend: media images and videos render in the Product Preview for all seller product
  types.
- Public files continue to return their static public URL unchanged.
- No DB schema change; no migration required.

