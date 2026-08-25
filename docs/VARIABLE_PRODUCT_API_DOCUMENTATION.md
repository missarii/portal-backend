# Variable Product API Documentation

**Base URL:** `/api/products/variable`
**Authentication:** Required (Seller JWT Token)
**Content-Type:** `multipart/form-data` for create, `application/json` for others

---

## Endpoints Summary

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/` | Create variable product (draft or publish) |
| `GET` | `/` | List variable products |
| `GET` | `/:id` | Get product details |
| `PUT` | `/:id` | Update product |
| `PATCH` | `/variants/:variantId` | Update single variant |
| `POST` | `/:id/bulk-edit` | Bulk edit variants |

---

## 1. Create Variable Product

Creates a new variable product with variant levels, options, and configurations.

### Request

```http
POST /api/products/variable?action=draft
POST /api/products/variable?action=publish
Authorization: Bearer <seller_token>
Content-Type: multipart/form-data
```

### Query Parameters

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `action` | `draft` \| `publish` | `draft` | Save as draft or submit for admin review |

---

### Form Data Fields

#### Basic Information

| Field | Type | Publish Required | Validation | Description |
|-------|------|----------|------------|-------------|
| `title` | string | **Yes** | 10–140 chars | Product base title |
| `categoryLevel3Id` | string | **Yes** | CUID format | Level 3 (leaf) category ID |
| `brandId` | string | No | CUID format | Existing brand ID |
| `pendingBrandName` | string | No | 2–50 chars | New brand name (pending admin approval) |
| `condition` | enum | **Yes** | `NEW`, `USED`, `REFURBISHED` | Item condition |
| `changeTitleWithVariant` | boolean | No | `true`/`false` | Auto-append variant option names to product title |
| `availability` | boolean | No | `true`/`false` | Product availability toggle |

#### Default Values (applied to all variants as baseline)

| Field | Type | Publish Required | Validation | Description |
|-------|------|----------|------------|-------------|
| `defaultPrice` | number | No | > 0, max 2 decimals | Default price for all variants |
| `defaultHasOfferPrice` | boolean | No | `true`/`false` | Toggle default offer/sale price |
| `defaultOfferPrice` | number | No | > 0, < price | Default offer/sale price |
| `defaultOfferValidFrom` | ISO date | No | ISO 8601 | Offer start date |
| `defaultOfferValidTo` | ISO date | No | ISO 8601 | Offer end date |
| `defaultStock` | integer | No | >= 0 | Default stock quantity |
| `defaultHasPurchaseLimit` | boolean | No | `true`/`false` | Toggle default purchase limit |
| `defaultPurchaseLimit` | integer | No | >= 1 | Default max quantity per order |
| `defaultHasSellerSku` | boolean | No | `true`/`false` | Toggle default seller SKU |
| `defaultSellerSku` | string | No | max 50 chars | Default seller SKU (applied on reset to defaults) |
| `defaultPackageWeight` | number | No | 0.001–1000 kg | Default package weight |
| `defaultPackageLength` | number | No | 0.01–200 cm | Default package length |
| `defaultPackageWidth` | number | No | 0.01–200 cm | Default package width |
| `defaultPackageHeight` | number | No | 0.01–200 cm | Default package height |

#### Variant Configuration (JSON strings)

| Field | Type | Publish Required | Description |
|-------|------|----------|-------------|
| `variantLevels` | JSON string | **Yes** | Array of variant levels (Color, Size, etc.) with options. Supports images and video per option. See structure below. |
| `variants` | JSON string | **Yes** | Array of variant pricing & logistics (price, stock, SKU, package dimensions). One entry per combination. |
| `variantInfo` | JSON string | No | Array of per-variant content overrides (highlights, specifications, overview, warranty). Only include entries for variants that need custom content. Each entry must include a `variantCombination` key matching one in `variants[]`. |

#### Product-Level Media

> **Only available when ALL variant levels have `hasImages: false`.**
> When any level has `hasImages: true`, use per-option media fields instead (`optionImage_*`, `optionVideo_*`, option JSON). Mixing both will return a `400` error.

##### Product Images (hasImages=false only)

| Field | Type | Publish Required | Validation | Description |
|-------|------|----------|------------|-------------|
| `images` | **File** (repeatable) | **Yes** | Max 100MB, `image/*` | Direct image upload (repeat field for multiple, max 8 total) |
| `imageIds` | string[] | **Yes** | CUID each | Media Center image IDs (repeated field or comma values, max 8 total) |

> Both `images` and `imageIds` are merged (uploads first, then IDs). Total must not exceed **8**. First image becomes primary.
> At least **1 image** is required for publish when all levels have `hasImages: false`.

##### Product Video (hasImages=false only)

| Field | Type | Publish Required | Validation | Description |
|-------|------|----------|------------|-------------|
| `videoType` | enum | No | `YOUTUBE`, `UPLOAD` | Product video source type |
| `videoUrl` | string | If `YOUTUBE` | Valid YouTube URL | YouTube video URL |
| `videoId` | string | No | CUID | MediaFile ID of an already-uploaded product video |
| `video` | **File** | No | Max 100MB, `video/*` | Direct product video upload |

##### Size Guide (always available)

| Field | Type | Publish Required | Validation | Description |
|-------|------|----------|------------|-------------|
| `hasSizeGuide` | boolean | No | — | Whether a size guide image exists |
| `sizeGuideImage` | **File** | If `hasSizeGuide=true` | Max 10MB, `image/*` | Size guide image upload |

#### Variant Option Media (File Uploads)

> **Only available when at least one variant level has `hasImages: true`.**
> When all levels have `hasImages: false`, use the product-level `images` / `video` fields above instead.

These file fields allow direct image/video uploads for each variant option.
The field name encodes only the **option index** (0-based) within the `hasImages: true` level's options array.
Only the level with `hasImages: true` supports image and video uploads — the backend automatically identifies this level.

| Field Pattern | Type | Max Count | Validation | Description |
|---------------|------|-----------|------------|-------------|
| `optionImage_{optionIndex}` | **File** | 8 per option | Max 100MB, `image/*` | Direct image upload for a specific option (hasImages=true level only) |
| `optionVideo_{optionIndex}` | **File** | 1 per option | Max 100MB, `video/*` | Direct video upload for a specific option (hasImages=true level only) |

> **Example:** For Color (hasImages=true) with options Black (index 0) and Blue (index 1):
> - `optionImage_0` → images for **Black**
> - `optionImage_1` → images for **Blue**
> - `optionVideo_0` → video for **Black**
> - `optionVideo_1` → video for **Blue**

> **Note:** You can send multiple files with the same `optionImage_*` field name to upload multiple images for one option in a single request.

#### Product Details (Common Info)

> These fields apply to **all variants** by default. Individual variants can override them using `custom*` fields inside the `variants[]` JSON array. See [Per-Variant Custom Overrides](#per-variant-custom-overrides) below.

| Field | Type | Publish Required | Validation | Description |
|-------|------|----------|------------|-------------|
| `highlights` | string[] | **Yes** | 1–10 items, 10–100 chars each | Product highlights (shared across all variants) |
| `specifications` | JSON string | **Yes** | Array of `{name, value}` | Product specifications (shared across all variants) |
| `overview` | string | **Yes** | 50–10,000 chars | Product description (shared across all variants) |
| `whatInBox` | JSON string | No | Array of `{name, quantity}` | Box contents (shared across all variants) |
| `freeItems` | JSON string | No | Array of `{name, quantity}` | Free items included (shared across all variants) |

#### Import Information

> Applies at product level. Not overridable per variant.

| Field | Type | Publish Required | Validation | Description |
|-------|------|----------|------------|-------------|
| `isImported` | boolean | No | — | Is this an imported product |
| `importCountryId` | string | If imported | CUID | Origin country ID |
| `estimatedShippingDays` | integer | If imported | 1–30 | Estimated shipping days |

#### Warranty

> Default warranty applies to all variants. Each variant can override using `customWarranty*` fields inside `variants[]`.

| Field | Type | Publish Required | Validation | Description |
|-------|------|----------|------------|-------------|
| `warrantyType` | enum | **Yes** | `NO_WARRANTY`, `SELLER_WARRANTY`, `MANUFACTURER_WARRANTY` | Warranty type |
| `warrantyPeriod` | integer | If warranty | >= 1 | Warranty duration |
| `warrantyUnit` | enum | If warranty | `MONTHS`, `YEARS` | Duration unit |
| `warrantyPolicy` | string | If warranty | >= 50 chars | Warranty terms |

#### Per-Variant Custom Overrides

Each entry in `variantInfo[]` can optionally override the product-level common info **for that specific variant only**. If a `custom*` field is omitted, the variant inherits the product-level value. The variant's `hasCustomInfo` flag is automatically set to `true` when any override is provided.

| Field in `variantInfo[]` | Overrides | Validation | Description |
|--------------------------|-----------|------------|-------------|
| `customTitle` | auto-generated title | 10–200 chars | Seller-defined display title for this variant (takes priority over `changeTitleWithVariant` auto-title) |
| `customHighlights` | `highlights` | 1–10 items, 10–100 chars each | Variant-specific highlights |
| `customSpecifications` | `specifications` | Array of `{name, value}` | Variant-specific specifications |
| `customOverview` | `overview` | 50–10,000 chars | Variant-specific description |
| `customWhatInBox` | `whatInBox` | Array of `{name, quantity}` | Variant-specific box contents |
| `customFreeItems` | `freeItems` | Array of `{name, quantity}` | Variant-specific free items |
| `customWarrantyType` | `warrantyType` | `NO_WARRANTY`, `SELLER_WARRANTY`, `MANUFACTURER_WARRANTY` | Variant-specific warranty type |
| `customWarrantyPeriod` | `warrantyPeriod` | >= 1 | Variant-specific warranty duration |
| `customWarrantyUnit` | `warrantyUnit` | `DAYS`, `MONTHS`, `YEARS` | Variant-specific warranty unit |
| `customWarrantyPolicy` | `warrantyPolicy` | >= 50 chars | Variant-specific warranty terms |

> **Example use case:** A "Premium" size variant may include extra items in the box and a longer warranty than the standard sizes — set `customWhatInBox` and `customWarrantyPeriod` only for that variant, leave others to inherit the common info.

---

### variantLevels JSON Structure

Each level has a list of options. Each option supports:
- **Images** — via `images[]` (media center IDs) AND/OR `optionImage_{oi}` file fields (both merged, max 8 total). Only available on the `hasImages: true` level.
- **Video** — via `optionVideo_{oi}` file field OR `videoFileId` (media center) OR `videoUrl` (YouTube). Only available on the `hasImages: true` level.

```javascript
variantLevels: JSON.stringify([
  {
    "name": "Color",           // Level name (max 20 chars)
    "sortOrder": 1,            // Level order: 1, 2, or 3
    "hasImages": true,         // true = this level's options have images (only ONE level can be true)
    "options": [
      {
        "name": "Black",       // Option name (max 20 chars)
        "sortOrder": 0,        // Display order within level

        // --- IMAGES (max 8 total per option, both sources merged) ---
        // Option A: Select existing files from Media Center
        "images": [
          {
            "mediaFileId": "cuid_of_existing_image",
            "sortOrder": 0,
            "isPrimary": true
          }
        ],
        // Option B: Upload new images directly → use optionImage_0 file field (this is option index 0 = Black)
        // Option C: Both — uploaded files are added first, then images[] are appended

        // --- VIDEO (max 1 per option) ---
        // Option A: Upload directly → use optionVideo_0 file field (takes priority)
        // Option B: Select from Media Center
        "videoType": "UPLOAD",
        "videoFileId": "cuid_of_existing_video",
        // Option C: YouTube URL
        // "videoType": "YOUTUBE",
        // "videoUrl": "https://youtube.com/watch?v=..."
      },
      {
        "name": "Blue",
        "sortOrder": 1
        // Images uploaded via optionImage_1 file field (option index 1 = Blue, no JSON images needed)
        // Video uploaded via optionVideo_1 file field
      }
    ]
  },
  {
    "name": "Size",
    "sortOrder": 2,
    "hasImages": false,        // No images for Size options
    "options": [
      { "name": "S", "sortOrder": 0 },
      { "name": "M", "sortOrder": 1 },
      { "name": "L", "sortOrder": 2 },
      { "name": "XL", "sortOrder": 3 }
    ]
  }
])
```

#### Option Video Priority (when multiple sources provided)

| Priority | Source | Condition |
|----------|--------|-----------|
| 1st | Direct file upload (`optionVideo_{oi}`) | Overrides everything |
| 2nd | `videoFileId` in JSON (media center) | Used if no direct upload |
| 3rd | `videoUrl` (YouTube) | Used when `videoType: "YOUTUBE"` |

#### Option Image Merge Order

When both direct uploads and `images[]` mediaFileIds are provided for the same option:
1. Directly uploaded files are saved first (sortOrder starts at 0)
2. `images[]` mediaFileIds are appended after (sortOrder offset by upload count)
3. Total must not exceed **8 images**

---

### variants JSON Structure

```javascript
variants: JSON.stringify([
  {
    "variantCombination": "Black|S",  // Pipe-separated option names matching level order
    "isEnabled": true,
    "price": 2500.00,                 // Required: variant price
    "hasOfferPrice": true,            // Toggle: set true to enable offer/sale price fields below
    "offerPrice": 2200.00,            // Required when hasOfferPrice=true: sale price (< price)
    "offerValidFrom": "2026-03-01T00:00:00.000Z",  // Required when hasOfferPrice=true
    "offerValidTo": "2026-03-31T23:59:59.999Z",    // Required when hasOfferPrice=true
    "stock": 50,
    "hasPurchaseLimit": true,         // Toggle: set true to enable purchase limit
    "purchaseLimit": 3,               // Required when hasPurchaseLimit=true
    "hasSellerSku": true,             // Toggle: set true to enable seller SKU
    "sellerSku": "SHIRT-BLK-S",      // Required when hasSellerSku=true
    "packageWeight": 0.2,
    "packageLength": 30,
    "packageWidth": 25,
    "packageHeight": 2,
  },
  {
    "variantCombination": "Black|M",
    "price": 2500.00,
    "stock": 60,
    "packageWeight": 0.22,
    "packageLength": 30,
    "packageWidth": 25,
    "packageHeight": 2
  },
  {
    "variantCombination": "Blue|S",
    "price": 2600.00,
    "stock": 40,
    "packageWeight": 0.2,
    "packageLength": 30,
    "packageWidth": 25,
    "packageHeight": 2
  }
])
```

---

### variantInfo JSON Structure

Optional. Submitted as a **separate** `variantInfo` form field alongside `variants`.
Only include entries for variants that need custom content — other variants inherit the product-level common info.

```javascript
variantInfo: JSON.stringify([
  {
    // Must match a variantCombination value in variants[]
    "variantCombination": "Black|S",

    // Optional: seller-defined title — takes priority over changeTitleWithVariant auto-title
    "customTitle": "Men's Premium Black Small Cotton T-Shirt - Special Edition",

    // Any/all of these are optional — only include what needs to differ from product-level defaults
    "customHighlights": [
      "Special feature for Black Small only",
      "Breathable fabric"
    ],
    "customSpecifications": [
      { "name": "Chest", "value": "36 inches" },
      { "name": "Length", "value": "28 inches" }
    ],
    "customOverview": "This Black Small variant has a unique fit and finish...",
    "customWhatInBox": [
      { "name": "T-Shirt", "quantity": 1 },
      { "name": "Extra Button", "quantity": 2 }
    ],
    "customFreeItems": [
      { "name": "Sticker Pack", "quantity": 1 }
    ],
    "customWarrantyType": "SELLER_WARRANTY",
    "customWarrantyPeriod": 30,
    "customWarrantyUnit": "DAYS",
    "customWarrantyPolicy": "We cover all stitching defects within 30 days of purchase..."
  }
  // Other variants (Black|M, Blue|S, Blue|M) are not listed here
  // — they will inherit the product-level highlights, specs, overview, and warranty.
])
```

> **Key rules:**
> - `variantInfo` is completely optional. If omitted, all variants inherit product-level common info.
> - Only include entries for variants that need to differ.
> - Each entry must have a `variantCombination` matching one in `variants[]`. Unmatched entries are ignored.
> - Within each entry, all `custom*` fields are optional — include only the fields that need overriding.

---

### Complete cURL Example

Example: Color (Black, Blue) × Size (S, M) — with direct image uploads for Black and Blue, and a YouTube video for Black.

```bash
curl -X POST "http://localhost:3000/api/products/variable?action=publish" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  \
  # Basic Info
  -F "title=Men's Premium Cotton T-Shirt" \
  -F "categoryLevel3Id=clx1abc123def456ghi789jkl" \
  -F "brandId=clx2abc123def456ghi789jkl" \
  -F "condition=NEW" \
  -F "changeTitleWithVariant=true" \
  -F "availability=true" \
  \
  # Defaults
  -F "defaultPrice=2500.00" \
  -F "defaultStock=50" \
  -F "defaultPackageWeight=0.2" \
  -F "defaultPackageLength=30" \
  -F "defaultPackageWidth=25" \
  -F "defaultPackageHeight=2" \
  \
  # Highlights (array)
  -F "highlights[]=100% premium cotton" \
  -F "highlights[]=Breathable fabric" \
  -F "highlights[]=Machine washable" \
  \
  # JSON fields
  -F 'specifications=[{"name":"Material","value":"100% Cotton"},{"name":"Fabric","value":"Jersey"}]' \
  -F "overview=Premium quality cotton t-shirt with superior comfort and durability. Perfect for everyday wear." \
  -F 'whatInBox=[{"name":"T-Shirt","quantity":1}]' \
  \
  # Warranty
  -F "warrantyType=SELLER_WARRANTY" \
  -F "warrantyPeriod=30" \
  -F "warrantyUnit=DAYS" \
  -F "warrantyPolicy=We offer a 30-day return policy for all items in original condition." \
  \
  # Variant levels JSON (2 levels: Color × Size)
  -F 'variantLevels=[{"name":"Color","sortOrder":1,"hasImages":true,"options":[{"name":"Black","sortOrder":0,"videoType":"YOUTUBE","videoUrl":"https://youtube.com/watch?v=abc123"},{"name":"Blue","sortOrder":1}]},{"name":"Size","sortOrder":2,"hasImages":false,"options":[{"name":"S","sortOrder":0},{"name":"M","sortOrder":1}]}]' \
  \
  # Variants (4 combinations: Black|S, Black|M, Blue|S, Blue|M)
  -F 'variants=[{"variantCombination":"Black|S","price":2500.00,"stock":50,"packageWeight":0.2,"packageLength":30,"packageWidth":25,"packageHeight":2},{"variantCombination":"Black|M","price":2500.00,"stock":60,"packageWeight":0.22,"packageLength":30,"packageWidth":25,"packageHeight":2},{"variantCombination":"Blue|S","price":2600.00,"stock":40,"packageWeight":0.2,"packageLength":30,"packageWidth":25,"packageHeight":2},{"variantCombination":"Blue|M","price":2600.00,"stock":50,"packageWeight":0.22,"packageLength":30,"packageWidth":25,"packageHeight":2}]' \
  \
  # Direct image uploads for Color options (hasImages=true level)
  # optionImage_{optionIndex} — Black=option 0, Blue=option 1 within the Color (hasImages=true) level
  -F "optionImage_0=@/path/to/black-front.jpg" \
  -F "optionImage_0=@/path/to/black-back.jpg" \
  -F "optionImage_0=@/path/to/black-side.jpg" \
  -F "optionImage_1=@/path/to/blue-front.jpg" \
  -F "optionImage_1=@/path/to/blue-back.jpg" \
  \
  # Direct video upload for Blue option
  -F "optionVideo_1=@/path/to/blue-promo.mp4"
  # (Black gets its video from YouTube URL set in variantLevels JSON above)
```

---

### JavaScript/TypeScript Example (FormData)

```typescript
const formData = new FormData();

// Basic info
formData.append('title', "Men's Premium Cotton T-Shirt");
formData.append('categoryLevel3Id', 'clx1abc123def456ghi789jkl');
formData.append('brandId', 'clx2abc123def456ghi789jkl');
formData.append('condition', 'NEW');
formData.append('changeTitleWithVariant', 'true');
formData.append('availability', 'true');

// Defaults
formData.append('defaultPrice', '2500.00');
formData.append('defaultStock', '50');
formData.append('defaultPackageWeight', '0.2');
formData.append('defaultPackageLength', '30');
formData.append('defaultPackageWidth', '25');
formData.append('defaultPackageHeight', '2');

// Highlights (array)
formData.append('highlights[]', '100% premium cotton');
formData.append('highlights[]', 'Breathable fabric');
formData.append('highlights[]', 'Machine washable');

// JSON fields
formData.append('specifications', JSON.stringify([
  { name: 'Material', value: '100% Cotton' },
  { name: 'Fabric', value: 'Jersey' },
]));
formData.append('overview', 'Premium quality cotton t-shirt with superior comfort.');
formData.append('whatInBox', JSON.stringify([{ name: 'T-Shirt', quantity: 1 }]));

// Warranty
formData.append('warrantyType', 'SELLER_WARRANTY');
formData.append('warrantyPeriod', '30');
formData.append('warrantyUnit', 'DAYS');
formData.append('warrantyPolicy', 'We offer a 30-day return policy for all items in original condition.');

// ─── Variant Levels ───────────────────────────────────────────────────────────
// Scenario: Color (Black, Blue) × Size (S, M)
//
// For each option in the hasImages=true level you can mix 3 image sources and 3 video sources:
//   Images: optionImage_{oi} files  +  images[].mediaFileId (both merged, max 8)
//   Video:  optionVideo_{oi} file   OR  videoFileId (media center)  OR  videoUrl (YouTube)
//   where {oi} is the 0-based index of the option within the hasImages=true level
formData.append('variantLevels', JSON.stringify([
  {
    name: 'Color',
    sortOrder: 1,
    hasImages: true,   // This level's options have images
    options: [
      {
        name: 'Black',
        sortOrder: 0,
        // Images: 2 direct uploads (optionImage_0 below, option index 0 = Black) + 1 from media center
        images: [
          { mediaFileId: 'cuid_existing_black_img', sortOrder: 0, isPrimary: true }
        ],
        // Video: YouTube URL
        videoType: 'YOUTUBE',
        videoUrl: 'https://youtube.com/watch?v=abc123',
      },
      {
        name: 'Blue',
        sortOrder: 1,
        // Images: 2 direct uploads via optionImage_1 (option index 1 = Blue, no JSON images needed)
        // Video: 1 direct upload via optionVideo_1 (no JSON video needed)
      },
    ],
  },
  {
    name: 'Size',
    sortOrder: 2,
    hasImages: false,
    options: [
      { name: 'S', sortOrder: 0 },
      { name: 'M', sortOrder: 1 },
    ],
  },
]));

// ─── Variants ─────────────────────────────────────────────────────────────────
formData.append('variants', JSON.stringify([
  { variantCombination: 'Black|S', price: 2500, stock: 50, packageWeight: 0.20, packageLength: 30, packageWidth: 25, packageHeight: 2 },
  { variantCombination: 'Black|M', price: 2500, stock: 60, packageWeight: 0.22, packageLength: 30, packageWidth: 25, packageHeight: 2 },
  { variantCombination: 'Blue|S',  price: 2600, stock: 40, packageWeight: 0.20, packageLength: 30, packageWidth: 25, packageHeight: 2 },
  { variantCombination: 'Blue|M',  price: 2600, stock: 50, packageWeight: 0.22, packageLength: 30, packageWidth: 25, packageHeight: 2 },
]));

// ─── Product-level Media ──────────────────────────────────────────────────────
if (productVideoFile) {
  formData.append('video', productVideoFile);            // Direct upload
}
if (sizeGuideFile) {
  formData.append('sizeGuideImage', sizeGuideFile);
}

// ─── Variant Option Images ────────────────────────────────────────────────────
// Field pattern: optionImage_{optionIndex}
// Multiple files with same field name = multiple images for that option
// optionIndex: 0-based index within the hasImages=true level's options array (Black=0, Blue=1)
// Only applies to the hasImages=true level (Color in this example)

formData.append('optionImage_0', blackFrontImageFile);  // Black (index 0), image 1
formData.append('optionImage_0', blackBackImageFile);   // Black (index 0), image 2
formData.append('optionImage_1', blueFrontImageFile);   // Blue (index 1), image 1
formData.append('optionImage_1', blueBackImageFile);    // Blue (index 1), image 2

// ─── Variant Option Videos ────────────────────────────────────────────────────
// Field pattern: optionVideo_{optionIndex}
// Max 1 video per option. Direct upload takes priority over videoFileId in JSON.
// Only applies to the hasImages=true level (Color in this example)

formData.append('optionVideo_1', bluePromoVideoFile);   // Blue (index 1) option video

// Send request
const response = await fetch('http://localhost:3000/api/products/variable?action=publish', {
  method: 'POST',
  headers: { 'Authorization': `Bearer ${token}` },
  body: formData,
});
```

---

### Response

**Status:** `201 Created`

```json
{
  "success": true,
  "message": "Variable product submitted for review successfully",
  "data": {
    "id": "clx1abc123def456ghi789jkl",
    "productId": "PR0000000001",
    "productType": "VARIABLE",
    "title": "Men's Premium Cotton T-Shirt",
    "slug": "mens-premium-cotton-t-shirt-00000001",
    "status": "PENDING",
    "availability": true,
    "condition": "NEW",
    "changeTitleWithVariant": true,
    "defaultPrice": 2500,
    "defaultStock": 50,
    "variantLevels": [
      {
        "id": "clx...",
        "name": "Color",
        "sortOrder": 1,
        "hasImages": true,
        "options": [
          {
            "id": "clx...",
            "name": "Black",
            "sortOrder": 0,
            "images": [
              {
                "id": "clx...",
                "mediaFileId": "clx...",
                "mediaFileUrl": "https://s3.amazonaws.com/.../black-front.jpg",
                "sortOrder": 0,
                "isPrimary": true
              },
              {
                "id": "clx...",
                "mediaFileId": "clx...",
                "mediaFileUrl": "https://s3.amazonaws.com/.../black-back.jpg",
                "sortOrder": 1,
                "isPrimary": false
              }
            ],
            "videoType": "YOUTUBE",
            "videoUrl": "https://youtube.com/watch?v=abc123",
            "videoFileId": null,
            "videoFileUrl": null
          },
          {
            "id": "clx...",
            "name": "Blue",
            "sortOrder": 1,
            "images": [
              {
                "id": "clx...",
                "mediaFileId": "clx...",
                "mediaFileUrl": "https://s3.amazonaws.com/.../blue-front.jpg",
                "sortOrder": 0,
                "isPrimary": true
              }
            ],
            "videoType": "UPLOAD",
            "videoUrl": null,
            "videoFileId": "clx...",
            "videoFileUrl": "https://s3.amazonaws.com/.../blue-promo.mp4"
          }
        ]
      },
      {
        "id": "clx...",
        "name": "Size",
        "sortOrder": 2,
        "hasImages": false,
        "options": [
          { "id": "clx...", "name": "S", "sortOrder": 0, "images": [], "videoType": null, "videoUrl": null, "videoFileId": null, "videoFileUrl": null },
          { "id": "clx...", "name": "M", "sortOrder": 1, "images": [], "videoType": null, "videoUrl": null, "videoFileId": null, "videoFileUrl": null }
        ]
      }
    ],
    "variants": [
      {
        "id": "clx...",
        "variantName": "Black - S",
        "variantSlug": "black-s",
        "customTitle": "Men's Premium Cotton T-Shirt - Black - S",
        "level1OptionId": "clx...",
        "level1OptionName": "Black",
        "level2OptionId": "clx...",
        "level2OptionName": "S",
        "level3OptionId": null,
        "level3OptionName": null,
        "price": 2500.00,
        "offerPrice": null,
        "discountPercentage": null,
        "stock": 50,
        "lowStockThreshold": 5,
        "purchaseLimit": null,
        "sellerSku": null,
        "packageWeight": 0.2,
        "packageLength": 30,
        "packageWidth": 25,
        "packageHeight": 2,
        "volumetricWeight": 0.3,
        "hasCustomInfo": false,
        "isEnabled": true,
        "status": "ACTIVE",
        "createdAt": "2026-02-17T10:00:00.000Z",
        "updatedAt": "2026-02-17T10:00:00.000Z"
      }
    ],
    "totalVariants": 4,
    "enabledVariants": 4,
    "totalStock": 200,
    "priceRange": { "min": 2500, "max": 2600 },
    "images": [],
    "videoUrl": null,
    "videoType": null,
    "videoFileId": null,
    "videoFileUrl": null,
    "hasSizeGuide": false,
    "sizeGuideImageId": null,
    "sizeGuideImageUrl": null,
    "highlights": ["100% premium cotton", "Breathable fabric", "Machine washable"],
    "specifications": [{ "name": "Material", "value": "100% Cotton" }],
    "overview": "Premium quality cotton t-shirt...",
    "warrantyType": "SELLER_WARRANTY",
    "warrantyPeriod": 30,
    "warrantyUnit": "DAYS",
    "warrantyPolicy": "We offer a 30-day return policy...",
    "sellerId": "clx...",
    "storeId": "STR-LK-EC-00000001",
    "storeName": "My Store",
    "createdAt": "2026-02-17T10:00:00.000Z",
    "updatedAt": "2026-02-17T10:00:00.000Z",
    "submittedAt": "2026-02-17T10:00:00.000Z"
  }
}
```

### Error Responses

```json
{ "statusCode": 400, "message": "At least one variant level is required", "error": "Bad Request" }
{ "statusCode": 400, "message": "Maximum 3 variant levels allowed", "error": "Bad Request" }
{ "statusCode": 400, "message": "Only one variant level can have images", "error": "Bad Request" }
{ "statusCode": 400, "message": "Too many variant combinations (1500). Maximum allowed is 1000", "error": "Bad Request" }
{ "statusCode": 400, "message": "Option \"Black\" exceeds maximum of 8 images (9 provided)", "error": "Bad Request" }
{ "statusCode": 400, "message": "Only image files are allowed for optionImage_0", "error": "Bad Request" }
{ "statusCode": 400, "message": "Only video files are allowed for optionVideo_1", "error": "Bad Request" }
{ "statusCode": 400, "message": "Failed to upload option image: <reason>", "error": "Bad Request" }
{ "statusCode": 400, "message": "Failed to upload option video: <reason>", "error": "Bad Request" }
{ "statusCode": 400, "message": "Product-level images (images / imageIds) cannot be used when a variant level has hasImages=true. Use optionImage_{optionIndex} file fields for per-option images.", "error": "Bad Request" }
{ "statusCode": 400, "message": "Product-level video (video / videoId / videoType / videoUrl) cannot be used when a variant level has hasImages=true. Set video per option inside the variantLevels JSON.", "error": "Bad Request" }
{ "statusCode": 400, "message": "At least 1 product image is required when no variant level has images. Upload images via the \"images\" field or provide imageIds from media center.", "error": "Bad Request" }
{ "statusCode": 400, "message": "Too many product images (9 provided). Maximum 8 allowed.", "error": "Bad Request" }
{ "statusCode": 400, "message": "Failed to upload product image: <reason>", "error": "Bad Request" }
```

---

## 2. List Variable Products

Retrieves a paginated list of the authenticated seller's variable products.

### Request

```http
GET /api/products/variable?page=1&limit=20&status=DRAFT
Authorization: Bearer <seller_token>
```

### Query Parameters

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `page` | integer | `1` | Page number (1-based) |
| `limit` | integer | `20` | Items per page (1–100) |
| `sortBy` | string | `createdAt` | Sort field |
| `sortOrder` | `asc` \| `desc` | `desc` | Sort direction |
| `status` | enum | — | Filter by product status |
| `search` | string | — | Search in title |
| `categoryId` | string | — | Filter by category ID |
| `brandId` | string | — | Filter by brand ID |
| `availability` | boolean | — | Filter by availability |
| `startDate` | ISO date | — | Created after this date |
| `endDate` | ISO date | — | Created before this date |
| `minPrice` | number | — | Min variant price |
| `maxPrice` | number | — | Max variant price |
| `stockStatus` | enum | — | `in_stock`, `low_stock`, `out_of_stock` |

### Response

**Status:** `200 OK`

```json
{
  "success": true,
  "data": {
    "data": [
      {
        "id": "clx...",
        "productId": "PR0000000001",
        "title": "Men's Premium Cotton T-Shirt",
        "slug": "mens-premium-cotton-t-shirt-00000001",
        "status": "PENDING",
        "availability": true,
        "primaryImage": {
          "mediaFileId": "clx...",
          "mediaFileUrl": "https://s3.amazonaws.com/.../image.jpg"
        },
        "categoryName": "T-Shirts",
        "brandName": "BrandName",
        "priceRange": { "min": 2500, "max": 2600 },
        "totalVariants": 4,
        "enabledVariants": 4,
        "totalStock": 200,
        "createdAt": "2026-02-17T10:00:00.000Z",
        "updatedAt": "2026-02-17T10:00:00.000Z"
      }
    ],
    "meta": {
      "total": 50,
      "page": 1,
      "limit": 20,
      "totalPages": 3,
      "hasNextPage": true,
      "hasPreviousPage": false
    }
  }
}
```

---

## 3. Get Variable Product

Retrieves complete details of a single variable product including all variant levels, options, and variants.

### Request

```http
GET /api/products/variable/:id
Authorization: Bearer <seller_token>
```

### Path Parameters

| Parameter | Type | Description |
|-----------|------|-------------|
| `id` | string | Internal product CUID or formatted Product ID (`PR0000000001`) |

### Response

**Status:** `200 OK`

```json
{
  "success": true,
  "data": {
    "id": "clx...",
    "productId": "PR0000000001",
    "productType": "VARIABLE",
    "title": "Men's Premium Cotton T-Shirt",
    "slug": "mens-premium-cotton-t-shirt-00000001",
    "status": "PENDING",
    "availability": true,
    "condition": "NEW",
    "changeTitleWithVariant": true,
    "imageBearingLevelId": "clx...",
    "defaultPrice": 2500,
    "defaultOfferPrice": null,
    "defaultOfferValidFrom": null,
    "defaultOfferValidTo": null,
    "defaultStock": 50,
    "defaultPurchaseLimit": null,
    "defaultPackageWeight": 0.2,
    "defaultPackageLength": 30,
    "defaultPackageWidth": 25,
    "defaultPackageHeight": 2,
    "variantLevels": [
      {
        "id": "clx...",
        "name": "Color",
        "sortOrder": 1,
        "hasImages": true,
        "options": [
          {
            "id": "clx...",
            "name": "Black",
            "sortOrder": 0,
            "images": [
              {
                "id": "clx...",
                "mediaFileId": "clx...",
                "mediaFileUrl": "https://s3.amazonaws.com/.../black-front.jpg",
                "sortOrder": 0,
                "isPrimary": true
              }
            ],
            "videoType": "YOUTUBE",
            "videoUrl": "https://youtube.com/watch?v=abc123",
            "videoFileId": null,
            "videoFileUrl": null
          },
          {
            "id": "clx...",
            "name": "Blue",
            "sortOrder": 1,
            "images": [
              {
                "id": "clx...",
                "mediaFileId": "clx...",
                "mediaFileUrl": "https://s3.amazonaws.com/.../blue-front.jpg",
                "sortOrder": 0,
                "isPrimary": true
              }
            ],
            "videoType": "UPLOAD",
            "videoUrl": null,
            "videoFileId": "clx...",
            "videoFileUrl": "https://s3.amazonaws.com/.../blue-promo.mp4"
          }
        ]
      }
    ],
    "variants": [
      {
        "id": "clx...",
        "variantName": "Black - S",
        "variantSlug": "black-s",
        "customTitle": "Men's Premium Cotton T-Shirt - Black - S",
        "level1OptionId": "clx...",
        "level1OptionName": "Black",
        "level2OptionId": "clx...",
        "level2OptionName": "S",
        "level3OptionId": null,
        "level3OptionName": null,
        "price": 2500,
        "offerPrice": null,
        "discountPercentage": null,
        "stock": 50,
        "lowStockThreshold": 5,
        "purchaseLimit": null,
        "sellerSku": null,
        "packageWeight": 0.2,
        "volumetricWeight": 0.3,
        "hasCustomInfo": false,
        "isEnabled": true,
        "status": "ACTIVE"
      }
    ],
    "totalVariants": 4,
    "enabledVariants": 4,
    "totalStock": 200,
    "priceRange": { "min": 2500, "max": 2600 },
    "videoUrl": null,
    "videoType": null,
    "videoFileId": null,
    "videoFileUrl": null,
    "hasSizeGuide": false,
    "sizeGuideImageId": null,
    "sizeGuideImageUrl": null,
    "highlights": ["100% premium cotton"],
    "specifications": [{ "name": "Material", "value": "100% Cotton" }],
    "overview": "Premium quality cotton t-shirt...",
    "whatInBox": [{ "name": "T-Shirt", "quantity": 1 }],
    "freeItems": null,
    "isImported": false,
    "importCountryId": null,
    "importCountryName": null,
    "estimatedShippingDays": null,
    "warrantyType": "SELLER_WARRANTY",
    "warrantyPeriod": 30,
    "warrantyUnit": "DAYS",
    "warrantyPolicy": "30-day return policy...",
    "sellerId": "clx...",
    "storeId": "STR-LK-EC-00000001",
    "storeName": "My Store",
    "createdAt": "2026-02-17T10:00:00.000Z",
    "updatedAt": "2026-02-17T10:00:00.000Z",
    "submittedAt": "2026-02-17T10:00:00.000Z",
    "publishedAt": null,
    "approvedAt": null,
    "rejectedAt": null,
    "lastEditedAt": null
  }
}
```

### Error Responses

```json
{ "statusCode": 404, "message": "Product not found", "error": "Not Found" }
{ "statusCode": 403, "message": "You do not have permission to view this product", "error": "Forbidden" }
```

---

## 4. Update Variable Product

Updates base product information, defaults, and common details. Cannot update variant levels or options through this endpoint.

### Request

```http
PUT /api/products/variable/:id
Authorization: Bearer <seller_token>
Content-Type: application/json
```

> **Note:** Products with status `UNDER_REVIEW` or `DELETED` cannot be updated.

### Path Parameters

| Parameter | Type | Description |
|-----------|------|-------------|
| `id` | string | Internal product CUID or formatted Product ID |

### Request Body

All fields are optional. Only provided fields are updated.

```json
{
  "title": "Updated T-Shirt Title",
  "categoryLevel3Id": "clx...",
  "brandId": "clx...",
  "pendingBrandName": "New Brand Name",
  "condition": "NEW",
  "changeTitleWithVariant": true,
  "availability": true,
  "highlights": ["Updated highlight 1", "Updated highlight 2"],
  "specifications": [{ "name": "Material", "value": "Cotton" }],
  "overview": "Updated product description...",
  "whatInBox": [{ "name": "Item", "quantity": 1 }],
  "freeItems": [{ "name": "Gift", "quantity": 1 }],
  "videoType": "YOUTUBE",
  "videoUrl": "https://youtube.com/watch?v=xyz789",
  "hasSizeGuide": false,
  "isImported": false,
  "importCountryId": null,
  "estimatedShippingDays": null,
  "warrantyType": "SELLER_WARRANTY",
  "warrantyPeriod": 30,
  "warrantyUnit": "DAYS",
  "warrantyPolicy": "Updated warranty terms...",
  "defaultPrice": 2800,
  "defaultOfferPrice": 2500,
  "defaultOfferValidFrom": "2026-03-01T00:00:00.000Z",
  "defaultOfferValidTo": "2026-03-31T23:59:59.999Z",
  "defaultStock": 100,
  "defaultPurchaseLimit": 5,
  "defaultPackageWeight": 0.25,
  "defaultPackageLength": 32,
  "defaultPackageWidth": 27,
  "defaultPackageHeight": 3
}
```

### Response

**Status:** `200 OK`

```json
{
  "success": true,
  "message": "Variable product updated successfully",
  "data": { "id": "clx...", "title": "Updated T-Shirt Title", "..." : "..." }
}
```

### Error Responses

```json
{ "statusCode": 400, "message": "Product is under review and cannot be edited", "error": "Bad Request" }
{ "statusCode": 404, "message": "Product not found", "error": "Not Found" }
```

---

## 5. Update Single Variant

Updates an individual variant's price, stock, dimensions, and optional custom info overrides.

### Request

```http
PATCH /api/products/variable/variants/:variantId
Authorization: Bearer <seller_token>
Content-Type: application/json
```

### Path Parameters

| Parameter | Type | Description |
|-----------|------|-------------|
| `variantId` | string | Variant CUID |

### Request Body

All fields are optional.

```json
{
  "isEnabled": true,
  "price": 2800.00,
  "hasOfferPrice": true,
  "offerPrice": 2500.00,
  "offerValidFrom": "2026-03-01T00:00:00.000Z",
  "offerValidTo": "2026-03-31T23:59:59.999Z",
  "stock": 25,
  "lowStockThreshold": 5,
  "hasPurchaseLimit": true,
  "purchaseLimit": 3,
  "hasSellerSku": true,
  "sellerSku": "SHIRT-BLK-S-V2",
  "packageWeight": 0.22,
  "packageLength": 31,
  "packageWidth": 26,
  "packageHeight": 2,
  "customTitle": "Men's Premium Black Small T-Shirt - Limited Edition",
  "customHighlights": ["Variant-specific feature"],
  "customSpecifications": [{ "name": "Chest", "value": "36 inches" }],
  "customOverview": "Description specific to this variant...",
  "customWhatInBox": [{ "name": "Special Item", "quantity": 1 }],
  "customFreeItems": [{ "name": "Bonus Gift", "quantity": 1 }],
  "customWarrantyType": "MANUFACTURER_WARRANTY",
  "customWarrantyPeriod": 12,
  "customWarrantyUnit": "MONTHS",
  "customWarrantyPolicy": "Extended manufacturer warranty for this variant..."
}
```

### Reset to Common Info

Clears all custom overrides so the variant inherits the product's common info again.

```json
{
  "resetToCommonInfo": true
}
```

### Response

**Status:** `200 OK`

```json
{
  "success": true,
  "message": "Variant updated successfully",
  "data": {
    "id": "clx...",
    "variantName": "Black - S",
    "price": 2800.00,
    "offerPrice": 2500.00,
    "discountPercentage": 10.71,
    "stock": 25,
    "hasCustomInfo": true,
    "isEnabled": true,
    "status": "ACTIVE"
  }
}
```

---

## 6. Bulk Edit Variants

Updates multiple variants at once with the same values. Useful for applying a sale price or restocking.

### Request

```http
POST /api/products/variable/:id/bulk-edit
Authorization: Bearer <seller_token>
Content-Type: application/json
```

### Path Parameters

| Parameter | Type | Description |
|-----------|------|-------------|
| `id` | string | Internal product CUID or formatted Product ID |

### Request Body

#### Apply to All Variants

```json
{
  "price": 2500.00,
  "hasOfferPrice": true,
  "offerPrice": 2200.00,
  "offerValidFrom": "2026-03-01T00:00:00.000Z",
  "offerValidTo": "2026-03-31T23:59:59.999Z",
  "stock": 100,
  "hasPurchaseLimit": true,
  "purchaseLimit": 5,
  "packageWeight": 0.2,
  "packageLength": 30,
  "packageWidth": 25,
  "packageHeight": 2
}
```

#### Apply to Specific Variants Only

```json
{
  "variantIds": [
    "clx1abc123def456ghi789jkl",
    "clx2abc123def456ghi789jkl"
  ],
  "price": 2800.00,
  "stock": 50
}
```

#### Reset All to Default Values

Reverts selected (or all) variants back to the product-level defaults.

```json
{
  "resetToDefaults": true
}
```

### Response

**Status:** `200 OK`

```json
{
  "success": true,
  "message": "4 variants updated successfully",
  "data": {
    "success": true,
    "updatedCount": 4,
    "failedCount": 0,
    "errors": []
  }
}
```

### Partial Success Response

```json
{
  "success": true,
  "message": "3 variants updated successfully",
  "data": {
    "success": false,
    "updatedCount": 3,
    "failedCount": 1,
    "errors": [
      {
        "variantId": "clx...",
        "variantName": "Black - XL",
        "error": "Variant not found"
      }
    ]
  }
}
```

---

## Enums Reference

### ProductStatus
| Value | Description |
|-------|-------------|
| `DRAFT` | Saved as draft, not submitted |
| `PENDING` | Submitted for admin review |
| `UNDER_REVIEW` | Admin is actively reviewing |
| `APPROVED` | Approved and live |
| `REJECTED` | Rejected by admin |
| `OUT_OF_STOCK` | All variants at 0 stock |
| `INACTIVE` | Seller disabled |
| `DELETED` | Soft deleted |
| `VIOLATION` | Policy violation |

### ProductVariantStatus
| Value | Description |
|-------|-------------|
| `ACTIVE` | Available for purchase |
| `OUT_OF_STOCK` | Stock = 0 (auto-set) |
| `DISABLED` | Manually disabled |
| `PENDING` | Incomplete configuration |

### ConditionType
| Value | Description |
|-------|-------------|
| `NEW` | Factory sealed, unused |
| `USED` | Previously owned |
| `REFURBISHED` | Professionally restored |

### VideoType
| Value | Description |
|-------|-------------|
| `YOUTUBE` | YouTube embedded video |
| `UPLOAD` | Directly uploaded video file |

### WarrantyType
| Value | Description |
|-------|-------------|
| `NO_WARRANTY` | No warranty offered |
| `SELLER_WARRANTY` | Seller provides warranty |
| `MANUFACTURER_WARRANTY` | Manufacturer warranty |

### WarrantyUnit
| Value | Description |
|-------|-------------|
| `DAYS` | Duration in days |
| `MONTHS` | Duration in months |
| `YEARS` | Duration in years |

---

## Validation Rules

### Variant Levels
- Min 1, Max **3** levels per product
- Level name: max 20 characters
- Only **ONE** level can have `hasImages: true`
- `sortOrder` must be 1, 2, or 3

### Variant Options
- Min **2**, Max **50** options per level
- Option name: max 20 characters

### Option Images
- Max **8 images** per option (direct uploads + media center IDs combined)
- File type: `image/*` only
- File size: max 100MB per file
- Must be owned by the authenticated seller and processing status `COMPLETED`
- No duplicate `mediaFileId` per option

### Option Videos
- Max **1 video** per option
- Direct file upload (`optionVideo_*`) takes priority over `videoFileId` from JSON
- File type: `video/*` only
- File size: max 100MB
- `videoType: "YOUTUBE"` requires a valid `videoUrl`
- `videoType: "UPLOAD"` requires either a file upload or a valid `videoFileId`
- Only applies to options in the `hasImages: true` level

### Product-Level Images (hasImages=false only)
- Only allowed when **ALL** variant levels have `hasImages: false`
- Sending `images` or `imageIds` when any level has `hasImages: true` returns `400`
- Max **8 images** total (`images` uploads + `imageIds` combined)
- File type: `image/*` only, max 100MB per file
- At least **1 image** required for publish when all levels have `hasImages: false`
- First image (sortOrder 0) is automatically set as primary

### Product-Level Video (hasImages=false only)
- Only allowed when **ALL** variant levels have `hasImages: false`
- Sending `video`, `videoId`, `videoType`, or `videoUrl` when any level has `hasImages: true` returns `400`
- Max 100MB, `video/*`
- `videoType: "UPLOAD"` requires either `video` file or `videoId`

### Size Guide
- Always allowed regardless of `hasImages` setting
- Max 10MB, `image/*`

### Total Variants
- Maximum: **1,000** combinations
- Formula: `Level1Options × Level2Options × Level3Options`

### Pricing
- Price: > 0, max 2 decimal places
- Set `hasOfferPrice: true` per variant to enable offer/sale pricing
- `offerPrice`, `offerValidFrom`, and `offerValidTo` are **required** when `hasOfferPrice: true`
- `offerPrice` must be less than regular `price`
- Resulting discount (`(price - offerPrice) / price × 100`) must be between 5% and 80%
- Setting `hasOfferPrice: false` in an update clears all offer fields (price, dates) to null

### Purchase Limit
- Set `hasPurchaseLimit: true` per variant to enforce a max purchase quantity per order
- `purchaseLimit` is **required** when `hasPurchaseLimit: true` (min: 1)
- Setting `hasPurchaseLimit: false` in an update clears the purchase limit

### Seller SKU
- Set `hasSellerSku: true` per variant to assign a seller-defined SKU
- `sellerSku` is **required** when `hasSellerSku: true` (max: 50 chars)
- Setting `hasSellerSku: false` in an update clears the SKU
- `defaultSellerSku` is a product-level baseline applied when resetting variants to defaults; does not auto-assign to individual variants on create

### Package Dimensions
- Weight: 0.001 – 1,000 kg
- Length / Width / Height: 0.01 – 200 cm

### Text Fields
- Title: 10 – 140 characters
- Custom Variant Title (`customTitle` in `variantInfo`): 10 – 200 characters (overrides auto-generated title)
- Highlights: 1 – 10 items, 10 – 100 chars each
- Overview: 50 – 10,000 characters
- Seller SKU: max 50 characters

---

## Rate Limits

| Endpoint | Limit |
|----------|-------|
| Create Product | 10 requests/minute |
| Update Product | 30 requests/minute |
| Bulk Edit | 10 requests/minute |
| List / Get | 100 requests/minute |
