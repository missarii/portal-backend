# Product Creation: Draft vs Publish

## Overview

The product creation API supports two modes:
1. **Save as Draft** - Saves incomplete products with relaxed validation
2. **Publish** - Submits complete products for admin review with strict validation

Both modes use the **same endpoint** but with different query parameters and validation rules.

---

## API Endpoint

```
POST /api/products/single?action={draft|publish}
```

**Query Parameters:**
- `action` (optional) - Values: `"draft"` or `"publish"` (default: `"draft"`)

---

## Content-Type

```
Content-Type: multipart/form-data
```

All requests use `multipart/form-data` with individual form fields. This allows for:
- Direct file uploads from device (camera/gallery)
- Media center ID references
- Or a **combination of both** in the same request

---

## Image Sources

The API supports **two image sources** that can be used **individually or combined**:

### Source 1: Direct Upload (images[])
Upload images directly from the device. Images are automatically saved to the media center.

### Source 2: Media Center IDs (imageIds[])
Reference existing images from the seller's media center.

### Can Be Combined!

Based on the mobile app UI (where users can select from both Camera/Photos AND Media Center), you can combine both sources in a single request:

```bash
# Example: 1 new upload + 2 from media center = 3 total images
-F "images[]=@/path/to/new-photo.jpg"
-F "imageIds[]=MFL-LK-EC-12345678"
-F "imageIds[]=MFL-LK-EC-87654321"
```

### Image Upload Rules

| Rule | Value |
|------|-------|
| Minimum images | 1 (from any source) |
| Maximum images | 8 (total combined from all sources) |
| Max file size | 10MB per file |
| Allowed types | image/* (jpg, png, gif, webp, etc.) |
| Combining sources | ✅ Can use both files AND imageIds |

---

## Mode Comparison

| Aspect | Draft Mode | Publish Mode |
|--------|-----------|--------------|
| **Query Parameter** | `?action=draft` (default) | `?action=publish` |
| **Product Status** | `DRAFT` | `PENDING` (under review) |
| **Validation** | Relaxed (partial data allowed) | Strict (all required fields) |
| **Submitted Timestamp** | `null` | Current datetime |
| **Use Case** | Save progress, work in progress | Submit for admin approval |
| **Can be edited later?** | ✅ Yes | ⚠️ Limited (not while under review) |

---

## Validation Rules Comparison

### Required Fields for DRAFT Mode

**Minimum requirements (only 3 fields!):**
1. ✅ **Title** - Min 5 characters (vs 10 for publish)
2. ✅ **Category** - Level 3 category ID
3. ✅ **Images** - At least 1 image (direct upload OR imageIds)

**All other fields are OPTIONAL** for draft:
- Brand (brandId or pendingBrandName) - Optional
- Condition - Optional
- Highlights - Optional (but if provided, must be 1-10 items)
- Specifications - Optional
- Overview - Optional (if provided, min 20 chars vs 50 for publish)
- Price - Optional
- Stock - Optional
- Package dimensions - Optional
- Warranty - Optional

### Required Fields for PUBLISH Mode

**All fields from CreateSingleProductDto are validated:**

#### 1. Basic Information (Required)
```typescript
{
  "title": string,              // Min 10 chars, Max 200
  "categoryLevel3Id": string,   // Leaf category ID
  "brandId": string,            // OR pendingBrandName required
  "pendingBrandName": string,   // OR brandId required
  "condition": "NEW" | "USED" | "REFURBISHED"
}
```

#### 2. Media (Required)
```typescript
{
  // Form fields for images (can combine both):
  // images[]: File[]           // Upload from device (camera/gallery)
  // imageIds[]: string[]       // IDs from media center

  // Total images (combined) must be 1-8

  "videoUrl": string,           // Optional
  "videoType": "YOUTUBE" | "UPLOAD" // Required if videoUrl provided
}
```

#### 3. Product Details (Required)
```typescript
{
  "highlights": string[],       // 1-10 items, each 10-100 chars
  "specifications": [           // Min 1 spec required
    {
      "name": string,           // Max 100 chars
      "value": string           // Max 500 chars
    }
  ],
  "overview": string,           // Min 50 chars, Max 10,000 (Quill format)
  "whatInBox": [...],           // Optional
  "freeItems": [...],           // Optional
  "sizeGuideUrl": string        // Optional
}
```

#### 4. Pricing & Availability (Required)
```typescript
{
  "availability": boolean,      // Default: true
  "price": number,              // Required if availability=true
  "offerPrice": number,         // Optional, must be < price
  "offerValidFrom": string,     // Required if offerPrice set
  "offerValidTo": string,       // Required if offerPrice set
  "stock": number,              // Required if availability=true
  "purchaseLimit": number       // Optional
}
```

#### 5. Logistics (Required)
```typescript
{
  "sellerSku": string,          // Optional, Max 50 chars
  "packageWeight": number,      // Required, in kg (0.001-1000)
  "packageLength": number,      // Required, in cm (0.01-200)
  "packageWidth": number,       // Required, in cm (0.01-200)
  "packageHeight": number       // Required, in cm (0.01-200)
}
```

#### 6. Import Information (Conditional)
```typescript
{
  "isImported": boolean,        // Default: false
  "importCountryId": string,    // Required if isImported=true
  "estimatedShippingDays": number // Required if isImported=true (1-30)
}
```

#### 7. Warranty Information (Required)
```typescript
{
  "warrantyType": "NO_WARRANTY" | "SELLER_WARRANTY" | "MANUFACTURER_WARRANTY",
  "warrantyPeriod": number,     // Required if not NO_WARRANTY
  "warrantyUnit": "MONTHS" | "YEARS", // Required if not NO_WARRANTY
  "warrantyPolicy": string      // Required if not NO_WARRANTY (min 50 chars)
}
```

---

## Example Requests

All requests use `multipart/form-data` with individual form fields.

### Example 1: Draft with Direct Upload Only

Upload images directly from device.

```bash
curl -X POST "http://localhost:3000/api/products/single?action=draft" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -F "images[]=@/path/to/image1.jpg" \
  -F "images[]=@/path/to/image2.jpg" \
  -F "title=Samsung Galaxy S25" \
  -F "categoryLevel3Id=clx3def456ghi789jkl012mn"
```

**Response:**
```json
{
  "success": true,
  "message": "Product saved as draft successfully",
  "data": {
    "id": "...",
    "productId": "PRD-LK-EC-XXXXXXXX",
    "status": "DRAFT",
    "title": "Samsung Galaxy S25",
    "images": [
      {
        "id": "...",
        "mediaFileId": "MFL-LK-EC-12345678",
        "mediaFileUrl": "https://s3.../image1.jpg",
        "sortOrder": 0,
        "isPrimary": true
      },
      {
        "id": "...",
        "mediaFileId": "MFL-LK-EC-87654321",
        "mediaFileUrl": "https://s3.../image2.jpg",
        "sortOrder": 1,
        "isPrimary": false
      }
    ],
    ...
  }
}
```

### Example 2: Draft with Media Center IDs Only

Use existing images from the media center.

```bash
curl -X POST "http://localhost:3000/api/products/single?action=draft" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -F "imageIds[]=MFL-LK-EC-12345678" \
  -F "imageIds[]=MFL-LK-EC-87654321" \
  -F "title=Samsung Galaxy S25 Ultra" \
  -F "categoryLevel3Id=clx3def456ghi789jkl012mn"
```

### Example 3: Draft with Combined Images (Upload + Media Center)

This is the typical mobile app flow where user selects some images from gallery AND some from media center.

```bash
curl -X POST "http://localhost:3000/api/products/single?action=draft" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -F "images[]=@/path/to/new-photo.jpg" \
  -F "imageIds[]=MFL-LK-EC-12345678" \
  -F "imageIds[]=MFL-LK-EC-87654321" \
  -F "title=Samsung Galaxy S25" \
  -F "categoryLevel3Id=clx3def456ghi789jkl012mn" \
  -F "price=349999"
```

### Example 4: Publish with Full Data (Direct Upload)

```bash
curl -X POST "http://localhost:3000/api/products/single?action=publish" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -F "images[]=@/path/to/main-image.jpg" \
  -F "images[]=@/path/to/side-view.jpg" \
  -F "images[]=@/path/to/back-view.jpg" \
  -F "title=Samsung Galaxy S25 Ultra 5G Dual SIM 256GB 12GB RAM - Titanium Gray" \
  -F "categoryLevel3Id=clx3def456ghi789jkl012mn" \
  -F "brandId=clx1abc123def456ghi789jkl" \
  -F "condition=NEW" \
  -F "highlights[]=6.8-inch Dynamic AMOLED 2X display with 120Hz refresh rate" \
  -F "highlights[]=200MP main camera with advanced AI processing" \
  -F "highlights[]=Snapdragon 8 Gen 3 processor for flagship performance" \
  -F 'specifications=[{"name":"Screen Size","value":"6.8 inches"},{"name":"RAM","value":"12GB"}]' \
  -F "overview=Experience the pinnacle of smartphone technology..." \
  -F "availability=true" \
  -F "price=349999" \
  -F "stock=50" \
  -F "packageWeight=0.450" \
  -F "packageLength=20.0" \
  -F "packageWidth=15.0" \
  -F "packageHeight=5.0" \
  -F "warrantyType=MANUFACTURER_WARRANTY" \
  -F "warrantyPeriod=12" \
  -F "warrantyUnit=MONTHS" \
  -F "warrantyPolicy=This product comes with a 12-month international manufacturer warranty..."
```

### Example 5: Publish with Full Data (Media Center IDs)

```bash
curl -X POST "http://localhost:3000/api/products/single?action=publish" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -F "imageIds[]=MFL-LK-EC-12345678" \
  -F "imageIds[]=MFL-LK-EC-87654321" \
  -F "imageIds[]=MFL-LK-EC-11223344" \
  -F "title=Samsung Galaxy S25 Ultra 5G Dual SIM 256GB 12GB RAM - Titanium Gray" \
  -F "categoryLevel3Id=clx3def456ghi789jkl012mn" \
  -F "brandId=clx1abc123def456ghi789jkl" \
  -F "condition=NEW" \
  -F "highlights[]=6.8-inch Dynamic AMOLED 2X display with 120Hz refresh rate" \
  -F "highlights[]=200MP main camera with advanced AI processing" \
  -F "highlights[]=Snapdragon 8 Gen 3 processor for flagship performance" \
  -F "highlights[]=5000mAh battery with 45W fast charging" \
  -F "highlights[]=Titanium frame with Gorilla Glass Victus 3" \
  -F 'specifications=[{"name":"Screen Size","value":"6.8 inches"},{"name":"RAM","value":"12GB"},{"name":"Storage","value":"256GB"}]' \
  -F "overview=Experience the pinnacle of smartphone technology with the Samsung Galaxy S25 Ultra. This premium device combines cutting-edge performance with stunning design..." \
  -F 'whatInBox=[{"name":"Samsung Galaxy S25 Ultra","quantity":1},{"name":"USB-C Cable","quantity":1}]' \
  -F "availability=true" \
  -F "price=349999" \
  -F "offerPrice=329999" \
  -F "offerValidFrom=2025-01-20T00:00:00.000Z" \
  -F "offerValidTo=2025-02-28T23:59:59.999Z" \
  -F "stock=50" \
  -F "purchaseLimit=2" \
  -F "sellerSku=SAM-S25U-256-TIG" \
  -F "packageWeight=0.450" \
  -F "packageLength=20.0" \
  -F "packageWidth=15.0" \
  -F "packageHeight=5.0" \
  -F "isImported=true" \
  -F "importCountryId=clx5def456ghi789jkl012mn" \
  -F "estimatedShippingDays=7" \
  -F "warrantyType=MANUFACTURER_WARRANTY" \
  -F "warrantyPeriod=12" \
  -F "warrantyUnit=MONTHS" \
  -F "warrantyPolicy=This product comes with a 12-month international manufacturer warranty..."
```

**Response:**
```json
{
  "success": true,
  "message": "Product submitted for review successfully",
  "data": {
    "id": "...",
    "productId": "PRD-LK-EC-XXXXXXXX",
    "status": "PENDING",
    "submittedAt": "2025-01-20T10:30:00.000Z",
    "price": 349999.00,
    "offerPrice": 329999.00,
    "discountPercentage": 6,
    "volumetricWeight": 0.300,
    ...
  }
}
```

---

## Frontend Implementation Guide

### Using React/Next.js (Unified Form Data Approach)

Since the API always uses `multipart/form-data`, here's how to build the request with combined image sources:

```typescript
// Product creation with combined image sources
const createProduct = async (
  productData: any,
  imageFiles: File[],      // Direct uploads from device
  mediaIds: string[],      // IDs from media center
  isDraft: boolean
) => {
  const action = isDraft ? 'draft' : 'publish';

  const formData = new FormData();

  // Add direct upload files
  imageFiles.forEach((file) => {
    formData.append('images[]', file);
  });

  // Add media center IDs
  mediaIds.forEach((id) => {
    formData.append('imageIds[]', id);
  });

  // Add all product fields individually (not as JSON)
  Object.entries(productData).forEach(([key, value]) => {
    if (value === undefined || value === null) return;

    if (Array.isArray(value)) {
      // Handle array fields (highlights, searchKeywords)
      value.forEach((item) => {
        formData.append(`${key}[]`, item);
      });
    } else if (typeof value === 'object') {
      // Handle JSON fields (specifications, whatInBox, freeItems)
      formData.append(key, JSON.stringify(value));
    } else {
      // Handle string, number, boolean fields
      formData.append(key, String(value));
    }
  });

  try {
    const response = await fetch(
      `/api/products/single?action=${action}`,
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${sellerToken}`,
          // Don't set Content-Type - browser will set it with boundary
        },
        body: formData,
      }
    );

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.message || 'Failed to create product');
    }

    return result;
  } catch (error) {
    console.error('Product creation error:', error);
    throw error;
  }
};
```

### Form Component Example (Mobile App Style)

This example mimics the mobile app UI where users can select images from Camera, Photos (gallery), OR Media Center:

```tsx
const ProductForm = () => {
  // Images from device (camera/gallery)
  const [imageFiles, setImageFiles] = useState<File[]>([]);
  // Images from media center
  const [mediaIds, setMediaIds] = useState<string[]>([]);
  // Product data
  const [formData, setFormData] = useState({
    title: '',
    categoryLevel3Id: '',
    // ... other fields
  });

  // Total image count (for validation)
  const totalImages = imageFiles.length + mediaIds.length;

  const handleAddFromDevice = (files: File[]) => {
    const remaining = 8 - totalImages;
    const newFiles = files.slice(0, remaining);
    setImageFiles([...imageFiles, ...newFiles]);
  };

  const handleAddFromMediaCenter = (ids: string[]) => {
    const remaining = 8 - totalImages;
    const newIds = ids.slice(0, remaining);
    setMediaIds([...mediaIds, ...newIds]);
  };

  const handleRemoveDeviceImage = (index: number) => {
    setImageFiles(imageFiles.filter((_, i) => i !== index));
  };

  const handleRemoveMediaImage = (id: string) => {
    setMediaIds(mediaIds.filter((i) => i !== id));
  };

  const handleSaveAsDraft = async () => {
    try {
      await createProduct(formData, imageFiles, mediaIds, true);
      toast.success('Product saved as draft!');
    } catch (error) {
      toast.error('Failed to save draft');
    }
  };

  const handlePublish = async () => {
    try {
      await createProduct(formData, imageFiles, mediaIds, false);
      toast.success('Product submitted for review!');
    } catch (error) {
      toast.error('Failed to submit product');
    }
  };

  return (
    <form>
      {/* Image section - shows all images from both sources */}
      <div className="image-gallery">
        {/* Device images */}
        {imageFiles.map((file, index) => (
          <div key={`file-${index}`} className="image-item">
            <img src={URL.createObjectURL(file)} alt="" />
            <button onClick={() => handleRemoveDeviceImage(index)}>×</button>
          </div>
        ))}

        {/* Media center images */}
        {mediaIds.map((id) => (
          <div key={id} className="image-item">
            <MediaCenterImage fileId={id} />
            <button onClick={() => handleRemoveMediaImage(id)}>×</button>
          </div>
        ))}

        {/* Add image button - opens action sheet */}
        {totalImages < 8 && (
          <ImageSourcePicker
            onSelectFromCamera={(file) => handleAddFromDevice([file])}
            onSelectFromGallery={(files) => handleAddFromDevice(files)}
            onSelectFromMediaCenter={(ids) => handleAddFromMediaCenter(ids)}
            maxRemaining={8 - totalImages}
          />
        )}
      </div>

      <p className="image-count">{totalImages}/8 images</p>

      {/* Other form fields */}
      <input
        type="text"
        placeholder="Product title"
        value={formData.title}
        onChange={(e) => setFormData({ ...formData, title: e.target.value })}
      />
      {/* ... more fields ... */}

      <div className="button-group">
        <button
          type="button"
          onClick={handleSaveAsDraft}
          disabled={totalImages === 0}
        >
          Save as Draft
        </button>
        <button
          type="button"
          onClick={handlePublish}
          disabled={totalImages === 0}
        >
          Publish for Review
        </button>
      </div>
    </form>
  );
};
```

---

## Error Handling

### Image Upload Errors

**400 Bad Request** - No images provided:
```json
{
  "statusCode": 400,
  "message": "At least one image is required. Provide image files and/or imageIds from media center.",
  "error": "Bad Request"
}
```

**400 Bad Request** - Too many images (combined total):
```json
{
  "statusCode": 400,
  "message": "Maximum 8 images allowed. You provided 10 images.",
  "error": "Bad Request"
}
```

**400 Bad Request** - Invalid file type:
```json
{
  "statusCode": 400,
  "message": "Only image files are allowed",
  "error": "Bad Request"
}
```

**400 Bad Request** - File too large:
```json
{
  "statusCode": 400,
  "message": "File too large. Maximum size is 10MB.",
  "error": "Bad Request"
}
```

**400 Bad Request** - Media file not found:
```json
{
  "statusCode": 400,
  "message": "Some media files not found",
  "error": "Bad Request"
}
```

**403 Forbidden** - Media file ownership error:
```json
{
  "statusCode": 403,
  "message": "Media file MFL-LK-EC-12345678 does not belong to you",
  "error": "Forbidden"
}
```

### Draft Mode Errors

**400 Bad Request** - Even draft needs minimum data:
```json
{
  "success": false,
  "message": "Validation failed",
  "errors": [
    "Product title is required",
    "Category is required"
  ]
}
```

### Publish Mode Errors

**400 Bad Request** - Missing required fields:
```json
{
  "success": false,
  "message": "Validation failed",
  "errors": [
    "Product title must be at least 10 characters",
    "Either brandId or pendingBrandName must be provided",
    "At least one product highlight is required",
    "At least one product specification is required",
    "Product overview must be at least 50 characters",
    "Price is required when product is available",
    "Stock is required when product is available",
    "Package weight is required",
    "Warranty type is required"
  ]
}
```

---

## Best Practices

### 1. Choosing Image Sources

| Use Case | Recommended Approach |
|----------|---------------------|
| Quick product creation | Direct Upload from device |
| Reusing images across products | Media Center IDs |
| Mobile app (typical flow) | Combined: some from gallery + some from media center |
| Desktop with media library | Media Center IDs |
| Bulk product creation | Media Center IDs (pre-upload images first) |

### 2. For Frontend Developers

**DO:**
- Show clear indicators for required fields in publish mode
- Allow partial saves as draft
- Validate on frontend before publish
- Show progress indicators (e.g., "75% complete")
- Auto-save drafts periodically
- Disable publish button until all required fields are filled
- Show image preview before upload
- Display upload progress for large images
- Allow users to combine images from multiple sources (gallery + media center)
- Show total image count (combined from all sources)

**DON'T:**
- Don't send empty strings, use undefined or don't include the field
- Don't try to publish incomplete data (will get validation errors)
- Don't assume draft validation = publish validation
- Don't exceed 8 total images (combined from all sources)

### 3. Workflow Recommendations

**Step 1: Start with Draft**
```typescript
// Save basic info first (direct upload)
POST /api/products/single?action=draft
Content-Type: multipart/form-data
images[]: (file)
data: {"title":"Product Name","categoryLevel3Id":"..."}
```

**Step 2: Update Draft (add more details)**
```typescript
// Update with more info
PUT /api/products/single/PRD-LK-EC-XXXXXXXX
{
  "brandId": "...",
  "price": 10000,
  "stock": 50,
  ...
}
```

**Step 3: Complete and Submit**
```typescript
// When ready, submit for review
POST /api/products/single?action=publish
{
  // All complete data with imageIds from previous draft
}
```

---

## Status Flow

```
┌─────────────────────────────────────────────────────┐
│                   PRODUCT LIFECYCLE                  │
└─────────────────────────────────────────────────────┘

┌──────────┐         ┌──────────┐         ┌──────────┐
│  Draft   │────────>│ Pending  │────────>│ Approved │
│ (action= │         │ (action= │         │ (Admin   │
│  draft)  │         │ publish) │         │ Action)  │
└──────────┘         └──────────┘         └──────────┘
     │                                           │
     │                                           │
     └───────────> Can Edit <───────────────────┘

┌──────────┐         ┌──────────┐
│ Rejected │         │ Deleted  │
│ (Admin)  │         │ (Seller) │
└──────────┘         └──────────┘
```

---

## Image Upload Flow

```
┌─────────────────────────────────────────────────────────────┐
│                    Product Creation API                      │
│               POST /api/products/single                      │
└─────────────────────────────────────────────────────────────┘
                            │
                            ▼
            ┌───────────────┴───────────────┐
            │                               │
            ▼                               ▼
    ┌───────────────┐               ┌───────────────┐
    │ Direct Upload │               │  Media Center │
    │  (images[])   │               │  (imageIds[]) │
    └───────┬───────┘               └───────┬───────┘
            │                               │
            ▼                               │
    ┌───────────────┐                       │
    │ Upload to S3  │                       │
    │ via Media     │                       │
    │ Center Service│                       │
    └───────┬───────┘                       │
            │                               │
            ▼                               ▼
    ┌───────────────────────────────────────────┐
    │        Get Media File IDs (imageIds)       │
    └───────────────────┬───────────────────────┘
                        │
                        ▼
    ┌───────────────────────────────────────────┐
    │          Create Product Record             │
    │     • Product table                        │
    │     • SingleProduct table                  │
    │     • ProductImage junction table          │
    │     • Update media file usage count        │
    └───────────────────────────────────────────┘
```

---

## Summary

| When to use? | Use Draft | Use Publish |
|--------------|-----------|-------------|
| Seller is still filling product details | ✅ | ❌ |
| Want to save progress | ✅ | ❌ |
| Product information is incomplete | ✅ | ❌ |
| Product information is complete | ✅ | ✅ |
| Ready for admin review | ❌ | ✅ |
| Want to list product for sale | ❌ | ✅ |

| Image Source | When to Use |
|--------------|-------------|
| Direct Upload (`images[]`) | New images from device camera/gallery |
| Media Center (`imageIds[]`) | Reusing existing images from media center |
| Combined (both) | Mix of new uploads + existing media center images |

**Key Takeaways:**
1. Use the same API endpoint with different `action` parameter to control validation level and product status
2. Always use `multipart/form-data` content type
3. Images can come from direct upload, media center, or **both combined**
4. Total images (from all sources) must be between 1-8