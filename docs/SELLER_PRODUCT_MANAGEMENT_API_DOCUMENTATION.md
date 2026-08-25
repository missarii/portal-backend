# Seller Product Management API Documentation

Complete API reference for seller-facing cross-type product management. These endpoints work across all four product types: **Single**, **Variable**, **Wholesale Single**, and **Wholesale Variable**.

---

## Table of Contents

1. [Overview](#overview)
2. [Base URL & Authentication](#base-url--authentication)
3. [Product Status Reference](#product-status-reference)
4. [API Endpoints Summary](#api-endpoints-summary)
5. [GET /partners/ecommerce/products â€” List Products](#get-partners-ecommerce-products--list-products)
6. [GET /partners/ecommerce/products/:id â€” Product Detail](#get-partners-ecommerce-productsid--product-detail)
7. [DELETE /partners/ecommerce/products/:id â€” Delete Product](#delete-partners-ecommerce-productsid--delete-product)
8. [DELETE /partners/ecommerce/products/:id/permanent â€” Permanent Delete](#delete-partners-ecommerce-productsidpermanent--permanent-delete)
9. [PATCH /partners/ecommerce/products/:id/restore â€” Restore Product](#patch-partners-ecommerce-productsidrestore--restore-product)
10. [PATCH /partners/ecommerce/products/:id/toggle-availability â€” Toggle Active/Inactive](#patch-partners-ecommerce-productsidtoggle-availability--toggle-activeinactive)
11. [POST /partners/ecommerce/products/:id/resubmit â€” Resubmit for Review](#post-partners-ecommerce-productsidresubmit--resubmit-for-review)
12. [POST /partners/ecommerce/products/:id/duplicate â€” Duplicate Product](#post-partners-ecommerce-productsidduplicate--duplicate-product)
13. [GET /partners/ecommerce/products/:id/versions â€” Version History](#get-partners-ecommerce-productsidversions--version-history)
14. [PATCH /partners/ecommerce/products/:id/price â€” Quick Price Update](#patch-partners-ecommerce-productsidprice--quick-price-update)
15. [PATCH /partners/ecommerce/products/:id/stock â€” Quick Stock Update](#patch-partners-ecommerce-productsidstock--quick-stock-update)
16. [PATCH /partners/ecommerce/products/:id/price-stock â€” Combined Price & Stock Update](#patch-partners-ecommerce-productsidprice-stock--combined-price--stock-update)
17. [Sort Options Reference](#sort-options-reference)
18. [Error Handling](#error-handling)

---

## Overview

The Seller Product Management API provides a unified interface for managing products regardless of type. Key capabilities:

- **Unified product list** â€” One endpoint for all 4 product types, with status tabs, search, multi-level category filter, multi-brand filter, and 10 sort options
- **Status tab counts** â€” Every list response includes badge counts for all status tabs
- **Product lifecycle management** â€” Delete, restore, activate, deactivate, resubmit, duplicate
- **Quick price & stock edits** â€” Update price tiers / offer prices and stock levels instantly without going through the admin review cycle
- **Version history** â€” Full audit trail of every change event

---

## Base URL & Authentication

```
http://localhost:3000
```

All endpoints require seller JWT authentication:

```
Authorization: Bearer <seller_jwt_token>
```

> Sellers must have completed registration (`isRegistrationComplete = true`) before they can manage products.

---

## Product Status Reference

| Status | Display Label | Description |
|--------|--------------|-------------|
| `DRAFT` | Draft | Saved but never submitted for review |
| `PENDING` | Under Review | Submitted, waiting for admin to claim. Returned as `UNDER_REVIEW` in list responses (see note below). |
| `UNDER_REVIEW` | Under Review | Admin has claimed and is actively reviewing. Use `status=UNDER_REVIEW` to fetch both this and `PENDING`. |
| `APPROVED` | Active | Admin approved + `availability = true` |
| `INACTIVE` | Inactive | Admin approved but seller deactivated (`availability = false`) |
| `OUT_OF_STOCK` | Out of Stock | Auto-set when sellable stock falls below the minimum order quantity (wholesale) or reaches 0 (retail) |
| `REJECTED` | Rejected | Admin rejected; can be edited and resubmitted |
| `DELETED` | Deleted | Soft-deleted; can be restored to `DRAFT` or permanently removed |
| `VIOLATION` | Violation | Marked as policy violation by admin; can be resubmitted |

> **Active vs Inactive:** Both are admin-approved products. `APPROVED` = available for purchase. `INACTIVE` = seller deactivated via the toggle endpoint.
>
> **PENDING vs UNDER_REVIEW:** Both represent the "Under Review" tab from the seller's perspective. Pass `status=UNDER_REVIEW` to the list endpoint to fetch both. In list responses, `PENDING` products are returned with `status: "UNDER_REVIEW"` â€” the internal distinction is invisible to sellers.

---

## API Endpoints Summary

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/partners/ecommerce/products` | List all seller products (all 4 types) with filters |
| `GET` | `/partners/ecommerce/products/:id` | Get full product detail |
| `DELETE` | `/partners/ecommerce/products/:id` | Soft-delete product (reversible) |
| `DELETE` | `/partners/ecommerce/products/:id/permanent` | Permanently delete a soft-deleted product (irreversible) |
| `PATCH` | `/partners/ecommerce/products/:id/restore` | Restore deleted product to draft |
| `PATCH` | `/partners/ecommerce/products/:id/toggle-availability` | Toggle Active →” Inactive |
| `POST` | `/partners/ecommerce/products/:id/resubmit` | Resubmit rejected/violated product |
| `POST` | `/partners/ecommerce/products/:id/duplicate` | Deep-copy product as a new draft |
| `GET` | `/partners/ecommerce/products/:id/versions` | Get full version/change history |
| `PATCH` | `/partners/ecommerce/products/:id/price` | Quick price update (no admin approval) |
| `PATCH` | `/partners/ecommerce/products/:id/stock` | Quick stock update (no admin approval) |
| `PATCH` | `/partners/ecommerce/products/:id/price-stock` | Combined price + stock update â€” all 4 product types |

> **`:id`** accepts either the internal CUID (`id` field) or the formatted product ID (e.g. `PR1000000001`). Drafts only have an internal CUID since `productId` is `null` until published.

---

## GET /partners/ecommerce/products â€” List Products

**GET** `/products`

Returns the authenticated seller's products across all 4 product types. Includes tab badge counts in every response.

### Query Parameters

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `status` | `ProductStatus` | No | Filter by status tab. Omit to show all. See [Status Filter Values](#status-filter-values) below. |
| `search` | `string` | No | Text search in product title and productId |
| `categoryId` | `string` | No | Any-level category ID (L1, L2, or L3). Internally resolved to L3 leaf IDs. |
| `brandIds[]` | `string[]` | No | Multi-select brand filter. Pass multiple: `?brandIds[]=id1&brandIds[]=id2` |
| `sortBy` | `SellerProductSortBy` | No | Sort option (see [Sort Options Reference](#sort-options-reference)). Default: `date_created_desc` |
| `page` | `number` | No | Page number. Default: `1` |
| `limit` | `number` | No | Items per page. Default: `20`, max: `100` |

### Status Filter Values

| `status` value | Products returned | UI tab |
|----------------|-------------------|--------|
| *(omit)* | All statuses | All |
| `APPROVED` | `APPROVED` only | Active |
| `INACTIVE` | `INACTIVE` only | Inactive |
| `OUT_OF_STOCK` | `OUT_OF_STOCK` only | Out of Stock |
| `UNDER_REVIEW` | `UNDER_REVIEW` **and** `PENDING` | Under Review |
| `DRAFT` | `DRAFT` only | Draft |
| `REJECTED` | `REJECTED` only | Rejected |
| `DELETED` | `DELETED` only | Deleted |
| `VIOLATION` | `VIOLATION` only | Violation |

> **`UNDER_REVIEW` expands to include `PENDING`:** From the seller's perspective both statuses mean "my product is with the admin" â€” `PENDING` means submitted and awaiting admin claim, `UNDER_REVIEW` means an admin has claimed it and is actively reviewing. The frontend should always use `status=UNDER_REVIEW` for the Under Review tab. This matches `statusCounts.underReview` which also combines both counts.
>
> **Response normalization:** Products with an internal status of `PENDING` are returned with `status: "UNDER_REVIEW"` in the list response, so the frontend never needs to handle `PENDING` as a separate display state.

### Success Response (200 OK)

```json
{
  "success": true,
  "message": "Products retrieved successfully",
  "data": [
    {
      "id": "clx1abc123def456",
      "productId": "PR1000000001",
      "productType": "SINGLE",
      "title": "Samsung S25 Ultra AI Dual SIM Titanium Grey 12GB RAM 512GB",
      "slug": "samsung-s25-ultra-pr1000000001",
      "status": "APPROVED",
      "availability": true,
      "primaryImage": {
        "url": "https://s3.amazonaws.com/bucket/image.jpg",
        "thumbnailUrl": "https://s3.amazonaws.com/bucket/image_thumb.jpg"
      },
      "categoryLevel1Name": "Electronic Devices",
      "categoryLevel2Name": "Mobiles & Tablets",
      "categoryLevel3Name": "Smart Phones",
      "brandName": "Samsung",
      "priceFrom": 999999,
      "priceTo": null,
      "discountType": null,
      "priceTiers": null,
      "totalStock": 120,
      "variantCount": 0,
      "stats": {
        "views": 1500,
        "wishlists": 312,
        "carts": 87,
        "orders": 204
      },
      "rejectionReasons": [],
      "rejectionCustomReason": null,
      "createdAt": "2026-01-15T10:00:00.000Z",
      "updatedAt": "2026-03-10T14:30:00.000Z",
      "submittedAt": "2026-01-16T09:00:00.000Z",
      "approvedAt": "2026-01-18T11:00:00.000Z",
      "rejectedAt": null,
      "lastEditedAt": "2026-03-10T14:30:00.000Z"
    },
    {
      "id": "clx2wholesale123def456",
      "productId": "PR1000000002",
      "productType": "WHOLESALE_SINGLE",
      "title": "Wholesale Paper Towels Pack of 100",
      "slug": "wholesale-paper-towels-pr1000000002",
      "status": "APPROVED",
      "availability": true,
      "primaryImage": {
        "url": "https://s3.amazonaws.com/bucket/wholesale-image.jpg",
        "thumbnailUrl": "https://s3.amazonaws.com/bucket/wholesale-image_thumb.jpg"
      },
      "categoryLevel1Name": "Home & Garden",
      "categoryLevel2Name": "Household Supplies",
      "categoryLevel3Name": "Paper Towels",
      "brandName": "TowelCo",
      "priceFrom": 85.50,
      "priceTo": null,
      "discountType": "CARTON_FIXED_PRICE",
      "priceTiers": [
        {
          "minCartons": 1,
          "cartonPrice": 855.00,
          "unitsPerCarton": 10,
          "unitPrice": 85.50
        },
        {
          "minCartons": 5,
          "cartonPrice": 769.50,
          "unitsPerCarton": 10,
          "unitPrice": 76.95
        }
      ],
      "totalStock": 500,
      "variantCount": 0,
      "stats": {
        "views": 980,
        "wishlists": 45,
        "carts": 12,
        "orders": 67
      },
      "rejectionReasons": [],
      "rejectionCustomReason": null,
      "createdAt": "2026-01-20T12:00:00.000Z",
      "updatedAt": "2026-03-15T09:00:00.000Z",
      "submittedAt": "2026-01-21T10:00:00.000Z",
      "approvedAt": "2026-01-23T14:00:00.000Z",
      "rejectedAt": null,
      "lastEditedAt": "2026-03-15T09:00:00.000Z"
    }
  ],
  "statusCounts": {
    "all": 26,
    "active": 23,
    "inactive": 1,
    "outOfStock": 3,
    "underReview": 2,
    "pending": 1,
    "draft": 4,
    "rejected": 1,
    "deleted": 2,
    "violation": 0
  },
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 26,
    "totalPages": 2,
    "hasNext": true,
    "hasPrev": false
  }
}
```

### Response Field Notes

| Field | Description |
|-------|-------------|
| `priceFrom` | Minimum price: single product price, min variant price, or first tier unit price for wholesale |
| `priceTo` | Maximum price: only set for VARIABLE products when variants have different prices; `null` otherwise |
| `discountType` | For wholesale products only: the discount type (e.g., `CARTON_FIXED_PRICE`, `FIXED_PRICE`, `DISCOUNT_PERCENTAGE`, etc.). `null` for non-wholesale products. |
| `priceTiers` | For wholesale products only: the complete price tiers array including computed fields (`unitPrice`, `finalUnitPrice`, `finalCartonPrice` as applicable). `null` for non-wholesale products. |
| `totalStock` | Sum of all variant stocks for variable types; direct stock for single/wholesale single |
| `variantCount` | Number of variant combinations; `0` for SINGLE and WHOLESALE_SINGLE |
| `stats` | Engagement counters object (see below) |
| `stats.views` | Deduplicated product view count (1 per user/device per 24 h) |
| `stats.wishlists` | Number of buyers who currently have this product in their wishlist |
| `stats.carts` | Number of active cart slots containing this product (hidden items excluded) |
| `stats.orders` | Total ORDER line items placed for this product across all orders |
| `statusCounts` | Badge counts for ALL products (not affected by current filter) |

---

## GET /partners/ecommerce/products/:id â€” Product Detail

**GET** `/products/:id`

Returns the full product detail for any product type. The response includes all base product fields plus the type-specific nested object.

### Success Response (200 OK)

```json
{
  "success": true,
  "data": {
    "id": "clx1abc123def456",
    "productId": "PR1000000001",
    "productType": "SINGLE",
    "title": "Samsung S25 Ultra",
    "status": "APPROVED",
    "availability": true,
    "categoryLevel3": {
      "id": "cat3id",
      "name": "Smart Phones",
      "slug": "smart-phones",
      "parent": {
        "id": "cat2id",
        "name": "Mobiles & Tablets",
        "parent": { "id": "cat1id", "name": "Electronic Devices" }
      }
    },
    "brand": { "id": "brandId", "name": "Samsung" },
    "images": [
      {
        "id": "imgId",
        "mediaFileId": "fileId",
        "mediaFile": { "id": "fileId", "s3Url": "https://...", "thumbnailUrl": "https://..." },
        "sortOrder": 0,
        "isPrimary": true
      }
    ],
    "videoFile": { "id": "videoFileId", "s3Url": "https://..." },
    "sizeGuideImage": null,
    "importCountry": null,
    "seller": {
      "id": "sellerId",
      "partnerId": "PP-LK-EC-XXXXXXXX",
      "store": { "storeId": "PTS-LK-EC-XXXXXXXX", "storeName": "My Store" }
    },
    "highlights": ["Feature 1", "Feature 2"],
    "specifications": { "RAM": "12GB", "Storage": "512GB" },
    "overview": "<rich text>",
    "warrantyType": "SELLER_WARRANTY",
    "warrantyPeriod": 12,
    "warrantyUnit": "MONTHS",
    "rejectionReasons": [],
    "fieldDecisions": null,
    "createdAt": "2026-01-15T10:00:00.000Z",
    "updatedAt": "2026-03-10T14:30:00.000Z",

    "singleProduct": {
      "price": "999999.00",
      "hasOfferPrice": false,
      "offerPrice": null,
      "offerValidFrom": null,
      "offerValidTo": null,
      "stock": 120,
      "lowStockThreshold": 5,
      "hasPurchaseLimit": false,
      "purchaseLimit": null,
      "hasSellerSku": false,
      "sellerSku": null,
      "packageWeight": "1.200",
      "packageLength": "20.00",
      "packageWidth": "12.00",
      "packageHeight": "8.00",
      "volumetricWeight": "0.384",
      "discountPercentage": null
    },

    "variableProduct": null,
    "wholesaleSingleProduct": null,
    "wholesaleVariableProduct": null
  }
}
```

> The `singleProduct`, `variableProduct`, `wholesaleSingleProduct`, `wholesaleVariableProduct` fields are mutually exclusive â€” only one will be non-null based on `productType`.

---

## DELETE /partners/ecommerce/products/:id â€” Delete Product

**DELETE** `/products/:id`

Soft-deletes the product by setting `status = DELETED`. The product remains in the database and can be restored.

### Restrictions

| Condition | Result |
|-----------|--------|
| Product already `DELETED` | `400 Bad Request` |
| Product is `UNDER_REVIEW` | `400 Bad Request` â€” cannot delete while admin is reviewing |

### Success Response (200 OK)

```json
{
  "success": true,
  "message": "Product deleted successfully"
}
```

---

## DELETE /partners/ecommerce/products/:id/permanent â€” Permanent Delete

**DELETE** `/products/:id/permanent`

Permanently removes a product and all its associated data from the database. **This action is irreversible** â€” the product cannot be recovered after this call.

> The product must be soft-deleted first (`status = DELETED`) before permanent deletion is allowed. This two-step flow gives the seller a chance to restore the product before committing to permanent removal.

### Two-Step Delete Flow

```
Step 1 →’ DELETE /partners/ecommerce/products/:id           (soft delete â€” reversible)
Step 2 →’ DELETE /partners/ecommerce/products/:id/permanent (permanent â€” irreversible)
```

### What Gets Permanently Removed

All of the following are hard-deleted via database cascade:

| Data | Notes |
|------|-------|
| Product record | The base `Product` row |
| Type-specific data | `SingleProduct`, `VariableProduct`, `WholesaleSingleProduct`, or `WholesaleVariableProduct` |
| Variant tree | All variant levels, options, and option images |
| Product images | All associated `ProductImage` records |
| Version history | Full audit trail (`ProductVersion` records) |
| Cart items | Removed from all buyers' active carts |
| Wishlist items | Removed from all buyers' wishlists |
| Offer audit log | Offer price change history |
| View tracking | `UserProductView` and `ProductViewSession` records |

> **Order history is not affected.** `OrderItem` records store a snapshot of product name, price, SKU, and image at the time of order â€” they do not hold a foreign key to the `Product` table and remain intact.

### Restrictions

| Condition | Result |
|-----------|--------|
| Product is not `DELETED` | `400 Bad Request` â€” soft-delete first |
| Product belongs to another seller | `403 Forbidden` |
| Product not found | `404 Not Found` |

### Success Response (200 OK)

```json
{
  "success": true,
  "message": "Product permanently deleted"
}
```

### Error Responses

```json
// Product has not been soft-deleted yet
{
  "statusCode": 400,
  "message": "Product must be soft-deleted before it can be permanently removed"
}
```

```json
// Wrong seller
{
  "statusCode": 403,
  "message": "You do not have permission to access this product"
}
```

---

## PATCH /partners/ecommerce/products/:id/restore â€” Restore Product

**PATCH** `/products/:id/restore`

Restores a `DELETED` product back to `DRAFT` status. The seller can then edit and resubmit it.

### Restrictions

| Condition | Result |
|-----------|--------|
| Product is not `DELETED` | `400 Bad Request` |

### Success Response (200 OK)

```json
{
  "success": true,
  "message": "Product restored as draft successfully"
}
```

---

## PATCH /partners/ecommerce/products/:id/toggle-availability â€” Toggle Active/Inactive

**PATCH** `/products/:id/toggle-availability`

Toggles a product's availability state between **Active** and **Inactive**.

```
APPROVED (availability=true)  →’  INACTIVE (availability=false)
INACTIVE (availability=false) →’  APPROVED (availability=true)
```

This corresponds to the **Deactivate / Activate** action in the product list menu.

### Restrictions

| Condition | Result |
|-----------|--------|
| Product is not `APPROVED` or `INACTIVE` | `400 Bad Request` |

### Success Response (200 OK)

```json
{
  "success": true,
  "message": "Product deactivated successfully",
  "data": {
    "status": "INACTIVE",
    "availability": false
  }
}
```

When activating:

```json
{
  "success": true,
  "message": "Product activated successfully",
  "data": {
    "status": "APPROVED",
    "availability": true
  }
}
```

---

## Edit (PUT) â€” Update & Re-submit for Review

Editing a product uses the **type-specific PUT endpoints** â€” not the seller management endpoints above. Every successful PUT always moves the product to `PENDING` for re-review.

### Edit Endpoints

| Product Type | Endpoint |
|---|---|
| Single | `PUT /partners/ecommerce/products/single/:id` |
| Variable | `PUT /partners/ecommerce/products/variable/:id` |
| Variable â€” single variant | `PATCH /partners/ecommerce/products/variable/variants/:variantId` |
| Wholesale Single | `PUT /partners/ecommerce/products/wholesale-single/:id` |
| Wholesale Variable | `PUT /partners/ecommerce/products/wholesale-variable/:id` |
| Wholesale Variable â€” single variant | `PATCH /partners/ecommerce/products/wholesale-variable/variants/:variantId` |

### Status Behaviour on PUT

| Current Status | After PUT |
|---|---|
| `DRAFT` | →’ `PENDING` âœ… |
| `REJECTED` | →’ `PENDING` âœ… |
| `VIOLATION` | →’ `PENDING` âœ… |
| `APPROVED` | →’ `PENDING` âœ… |
| `INACTIVE` | →’ `PENDING` âœ… |
| `OUT_OF_STOCK` | →’ `PENDING` âœ… |
| `PENDING` | âŒ 400 â€” already in queue |
| `UNDER_REVIEW` | âŒ 400 â€” admin is reviewing |
| `DELETED` | âŒ 400 â€” restore first |

On every successful PUT, the review state is also cleared:
- `fieldDecisions`, `reviewedBy`, `reviewedAt`, `reviewNotes` →’ `null`
- `rejectionReasons` →’ `[]`, `rejectionCustomReason` →’ `null`
- `claimedBy`, `claimedAt` →’ `null`
- `submittedAt` →’ current time

> Refer to [PRODUCT_API_DOCUMENTATION.md](PRODUCT_API_DOCUMENTATION.md) for the full request body of each PUT endpoint.

---

## POST /partners/ecommerce/products/:id/resubmit â€” Resubmit Without Changes

**POST** `/partners/ecommerce/products/:id/resubmit`

Use this **only** when the seller wants to resubmit a `REJECTED` or `VIOLATION` product **without making any content edits**. No request body needed.

If the seller also wants to make edits before resubmitting, use the `PUT` endpoint above â€” it handles both in one call.

On resubmit:
- Status →’ `PENDING`
- `submittedAt` refreshed to current time
- Previous review data cleared: `rejectionReasons`, `rejectionCustomReason`, `fieldDecisions`, `reviewedBy`, `reviewedAt`, `reviewNotes`, `claimedBy`, `claimedAt`

### Restrictions

| Condition | Result |
|-----------|--------|
| Product is not `REJECTED` or `VIOLATION` | `400 Bad Request` |

### Success Response (200 OK)

```json
{
  "success": true,
  "message": "Product resubmitted for review successfully"
}
```

---

## POST /partners/ecommerce/products/:id/duplicate â€” Duplicate Product

**POST** `/products/:id/duplicate`

Creates a full deep copy of the product as a new `DRAFT`. The duplicate includes:

- All base product fields
- Type-specific data (pricing, stock, dimensions, etc.)
- All product images (same media files, `usageCount` incremented)
- For variable types: full variant tree â€” levels, options, option images, variant combinations
- Title prefixed with **"Copy of "**

The original product is not modified.

### Restrictions

| Condition | Result |
|-----------|--------|
| Product is `UNDER_REVIEW` | `400 Bad Request` |

### Success Response (201 Created)

```json
{
  "success": true,
  "message": "Product duplicated as draft successfully",
  "data": {
    "id": "clx2newproductcuid",
    "title": "Copy of Samsung S25 Ultra",
    "status": "DRAFT"
  }
}
```

> Use `GET /products/:id` with the returned `id` to retrieve the full duplicate.

---

## GET /partners/ecommerce/products/:id/versions â€” Version History

**GET** `/products/:id/versions`

Returns the complete change history for the product in reverse chronological order (newest first).

### Success Response (200 OK)

```json
{
  "success": true,
  "data": {
    "productId": "PR1000000001",
    "title": "Samsung S25 Ultra",
    "totalVersions": 5,
    "versions": [
      {
        "id": "verCuid",
        "versionId": "PRD-VER-M5X3K2-ABC1",
        "versionNumber": 5,
        "changeType": "PRICE_CHANGED",
        "changeDescription": "Seller updated product price directly",
        "changedBy": "sellerAccountId",
        "changedByType": "SELLER",
        "adminNotes": null,
        "dataSnapshot": { "updatedBy": "sellerAccountId" },
        "createdAt": "2026-03-10T14:30:00.000Z"
      },
      {
        "id": "verCuid2",
        "versionId": "PRD-VER-M4X2K1-DEF2",
        "versionNumber": 4,
        "changeType": "APPROVED",
        "changeDescription": "Admin approved product",
        "changedBy": "adminId",
        "changedByType": "ADMIN",
        "adminNotes": "All fields verified",
        "dataSnapshot": { "status": "APPROVED", "fieldDecisions": {} },
        "createdAt": "2026-01-18T11:00:00.000Z"
      }
    ]
  }
}
```

### Change Types

| `changeType` | Trigger |
|--------------|---------|
| `CREATED` | Product first created (or duplicated) |
| `SUBMITTED` | Seller submitted for review |
| `APPROVED` | Admin approved |
| `REJECTED` | Admin rejected |
| `EDITED` | Product details edited |
| `RESUBMITTED` | Seller resubmitted after rejection |
| `ACTIVATED` | Seller toggled ON (Inactive →’ Active) |
| `INACTIVATED` | Seller toggled OFF (Active →’ Inactive) |
| `DELETED` | Seller soft-deleted |
| `RESTORED` | Seller restored from deleted |
| `PRICE_CHANGED` | Quick price update via `/price` endpoint |
| `STOCK_UPDATED` | Quick stock update via `/stock` endpoint |
| `BRAND_APPROVED` | Brand auto-approved by admin |

---

## PATCH /partners/ecommerce/products/:id/price â€” Quick Price Update

**PATCH** `/products/:id/price`

Updates price/offer price directly without going through admin review. The correct body structure depends on the product type.

### Restrictions

| Condition | Result |
|-----------|--------|
| Product is `DELETED` | `400 Bad Request` |
| Product is `UNDER_REVIEW` | `400 Bad Request` |

---

### Single Product

**Body**

```json
{
  "price": 999999,
  "hasOfferPrice": true,
  "offerPrice": 849999,
  "offerValidFrom": "2026-04-01T00:00:00.000Z",
  "offerValidTo": "2026-04-30T23:59:59.000Z"
}
```

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `price` | `number` | No | New regular price (positive) |
| `hasOfferPrice` | `boolean` | No | Enable/disable offer price |
| `offerPrice` | `number` | No | Offer price (must be less than `price`) |
| `offerValidFrom` | `string` (ISO) | No | Offer start date |
| `offerValidTo` | `string` (ISO) | No | Offer end date |

> `discountPercentage` is automatically recalculated.

---

### Variable Product â€” Apply To All Variants

Uses the **"Apply For All"** button in the UI.

**Body**

```json
{
  "applyToAll": true,
  "price": 2500,
  "offerPrice": 2200,
  "offerValidFrom": "2026-04-01T00:00:00.000Z",
  "offerValidTo": "2026-04-30T23:59:59.000Z"
}
```

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `applyToAll` | `boolean` | Yes | Must be `true` |
| `price` | `number` | Yes (when `applyToAll=true`) | Applied to all variant combinations |
| `offerPrice` | `number` | No | Optional offer price for all |
| `offerValidFrom` | `string` (ISO) | No | Offer start date |
| `offerValidTo` | `string` (ISO) | No | Offer end date |

> Also updates `defaultPrice` / `defaultOfferPrice` on the VariableProduct record.

---

### Variable Product â€” Per Variant

**Body**

```json
{
  "variants": [
    {
      "variantId": "clxVariant1Id",
      "price": 2500,
      "offerPrice": 2200,
      "offerValidFrom": "2026-04-01T00:00:00.000Z",
      "offerValidTo": "2026-04-30T23:59:59.000Z"
    },
    {
      "variantId": "clxVariant2Id",
      "price": 3000
    }
  ]
}
```

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `variants` | `array` | Yes | List of per-variant price updates |
| `variants[].variantId` | `string` | Yes | Internal CUID of the variant combination |
| `variants[].price` | `number` | No | New price for this variant |
| `variants[].offerPrice` | `number` | No | Offer price for this variant |
| `variants[].offerValidFrom` | `string` (ISO) | No | |
| `variants[].offerValidTo` | `string` (ISO) | No | |

---

### Wholesale Single / Wholesale Variable â€” Replace Price Tiers

**Body**

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `discountType` | `string` (enum) | No | Change the discount type. If omitted, the existing product discount type is kept. |
| `priceTiers` | `array` | Yes | Full replacement of the tier array (min 1 tier). Send only the **input fields** â€” derived fields are computed server-side. |

> **Server-computed fields** (`finalUnitPrice`, `finalCartonPrice`, `unitPrice` for carton types) must **not** be sent â€” the server calculates and stores them automatically.

> `minimumOrderQuantity` is auto-derived from the first tier (`minQuantity` for quantity-based, `minCartons Ã— unitsPerCarton` for carton-based).

#### Price Tier Input Fields by Discount Type

| `discountType` | Fields to send | Server computes |
|----------------|---------------|-----------------|
| `FIXED_PRICE` | `minQuantity`, `unitPrice` | â€” |
| `DISCOUNT_AMOUNT` | `minQuantity`, `unitPrice`, `discountAmount` | `finalUnitPrice` |
| `DISCOUNT_PERCENTAGE` | `minQuantity`, `unitPrice`, `discountPercentage` | `finalUnitPrice` |
| `CARTON_FIXED_PRICE` | `minCartons`, `cartonPrice`, `unitsPerCarton` | `unitPrice` |
| `CARTON_DISCOUNT_AMOUNT` | `minCartons`, `cartonPrice`, `unitsPerCarton`, `discountAmount` | `finalCartonPrice`, `unitPrice` |
| `CARTON_DISCOUNT_PERCENTAGE` | `minCartons`, `cartonPrice`, `unitsPerCarton`, `discountPercentage` | `finalCartonPrice`, `unitPrice` |

#### Example â€” FIXED_PRICE

```json
{
  "discountType": "FIXED_PRICE",
  "priceTiers": [
    { "minQuantity": 1,  "unitPrice": 1500 },
    { "minQuantity": 10, "unitPrice": 1400 },
    { "minQuantity": 50, "unitPrice": 1300 }
  ]
}
```

#### Example â€” DISCOUNT_AMOUNT

```json
{
  "discountType": "DISCOUNT_AMOUNT",
  "priceTiers": [
    { "minQuantity": 1,  "unitPrice": 1500, "discountAmount": 100 },
    { "minQuantity": 10, "unitPrice": 1400, "discountAmount": 150 }
  ]
}
```

#### Example â€” DISCOUNT_PERCENTAGE

```json
{
  "discountType": "DISCOUNT_PERCENTAGE",
  "priceTiers": [
    { "minQuantity": 1,  "unitPrice": 1500, "discountPercentage": 10 },
    { "minQuantity": 10, "unitPrice": 1400, "discountPercentage": 15 }
  ]
}
```

#### Example â€” CARTON_FIXED_PRICE

```json
{
  "discountType": "CARTON_FIXED_PRICE",
  "priceTiers": [
    { "minCartons": 1, "cartonPrice": 3000, "unitsPerCarton": 10 },
    { "minCartons": 5, "cartonPrice": 2800, "unitsPerCarton": 10 }
  ]
}
```

#### Example â€” CARTON_DISCOUNT_AMOUNT

```json
{
  "discountType": "CARTON_DISCOUNT_AMOUNT",
  "priceTiers": [
    { "minCartons": 1, "cartonPrice": 3000, "unitsPerCarton": 10, "discountAmount": 200 },
    { "minCartons": 5, "cartonPrice": 2800, "unitsPerCarton": 10, "discountAmount": 300 }
  ]
}
```

#### Example â€” CARTON_DISCOUNT_PERCENTAGE

```json
{
  "discountType": "CARTON_DISCOUNT_PERCENTAGE",
  "priceTiers": [
    { "minCartons": 1, "cartonPrice": 3000, "unitsPerCarton": 10, "discountPercentage": 10 },
    { "minCartons": 5, "cartonPrice": 2800, "unitsPerCarton": 10, "discountPercentage": 15 }
  ]
}
```

#### Validation Rules

- Each tier's `minQuantity` / `minCartons` must be strictly increasing across tiers
- `unitsPerCarton` must be the same across all tiers (carton-based types)
- For `FIXED_PRICE`: `unitPrice` must decrease each tier
- For `CARTON_FIXED_PRICE`: `cartonPrice` must decrease each tier
- For `DISCOUNT_AMOUNT`: `discountAmount` must increase each tier; `discountAmount` must be less than `unitPrice` / `cartonPrice`
- For `DISCOUNT_PERCENTAGE`: `discountPercentage` must increase each tier; must be between `0.01` and `99.99`

---

### Price Update â€” Success Response (200 OK)

```json
{
  "success": true,
  "message": "Price updated successfully"
}
```

---

## PATCH /partners/ecommerce/products/:id/stock â€” Quick Stock Update

**PATCH** `/products/:id/stock`

Updates stock levels directly without admin approval. Automatically transitions `APPROVED →” OUT_OF_STOCK` based on resulting total stock against the sellability threshold.

### Auto Status Transition

| Condition | Transition |
|-----------|-----------|
| Stock falls below threshold and status is `APPROVED` | →’ `OUT_OF_STOCK` |
| Stock meets or exceeds threshold and status is `OUT_OF_STOCK` | →’ `APPROVED` |

**Threshold by product type:**

| Product Type | Threshold | Reason |
|---|---|---|
| `SINGLE`, `VARIABLE` | `1` (i.e. stock = 0) | Retail â€” unsellable only when stock is gone |
| `WHOLESALE_SINGLE`, `WHOLESALE_VARIABLE` | `MOQ` | Wholesale â€” unsellable when stock < MOQ because no buyer can meet the minimum order quantity |

### Restrictions

| Condition | Result |
|-----------|--------|
| Product is `DELETED` | `400 Bad Request` |

---

### Single Product / Wholesale Single

**Body**

```json
{
  "stock": 150
}
```

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `stock` | `integer` | Yes | New stock value (â‰¥ 0) |

---

### Variable Product / Wholesale Variable â€” Apply To All

**Body**

```json
{
  "applyToAll": true,
  "stock": 50
}
```

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `applyToAll` | `boolean` | Yes | Must be `true` |
| `stock` | `integer` | Yes | Applied to all variant combinations |

---

### Variable Product / Wholesale Variable â€” Per Variant

**Body**

```json
{
  "variants": [
    { "variantId": "clxVariant1Id", "stock": 30 },
    { "variantId": "clxVariant2Id", "stock": 20 },
    { "variantId": "clxVariant3Id", "stock": 0 }
  ]
}
```

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `variants` | `array` | Yes | Per-variant stock updates |
| `variants[].variantId` | `string` | Yes | Internal CUID of the variant combination |
| `variants[].stock` | `integer` | Yes | New stock value (â‰¥ 0) |

---

### Stock Update â€” Success Response (200 OK)

```json
{
  "success": true,
  "message": "Stock updated successfully"
}
```

---

## Sort Options Reference

| `sortBy` value | Description |
|----------------|-------------|
| `date_created_desc` | Date Created: Newest First *(default)* |
| `date_created_asc` | Date Created: Oldest First |
| `date_modified_desc` | Date Modified: Newest First |
| `date_modified_asc` | Date Modified: Oldest First |
| `price_asc` | Price: Low to High |
| `price_desc` | Price: High to Low |
| `stock_asc` | Stock: Low to High |
| `last_sold_desc` | Last Sold: Newest First *(analytics data â€” falls back to created order if unavailable)* |
| `sales_desc` | Sales: High to Low *(analytics data â€” falls back to created order if unavailable)* |
| `views_desc` | Views: High to Low *(analytics data â€” falls back to created order if unavailable)* |

> **Implementation note:** Date and title sorts are done at the database level with pagination. Price and stock sorts fetch all matching results and sort in memory before paginating â€” efficient for typical seller product counts.

---

## Error Handling

### Common Error Responses

| Status | Error | Description |
|--------|-------|-------------|
| `400` | `Product is already deleted` | DELETE called on already-deleted product |
| `400` | `Cannot delete a product that is currently under admin review` | DELETE/edit blocked during review |
| `400` | `Only deleted products can be restored` | Restore called on non-deleted product |
| `400` | `Only approved (active) or inactive products can have availability toggled` | Toggle called on wrong status |
| `400` | `Only rejected or violated products can be resubmitted for review` | Resubmit called on wrong status |
| `400` | `Cannot duplicate a product that is currently under admin review` | Duplicate blocked during review |
| `400` | `Cannot update a deleted product` | Price/stock update on deleted product |
| `400` | `Cannot update a product that is currently under admin review` | Price update blocked during review |
| `400` | `price is required when applyToAll is true` | Missing required field |
| `400` | `stock is required when applyToAll is true` | Missing required field |
| `401` | `Unauthorized` | Missing or invalid JWT token |
| `403` | `You do not have permission to access this product` | Product belongs to a different seller |
| `404` | `Product not found` | No product with the given id/productId |

### Error Response Shape

```json
{
  "statusCode": 400,
  "message": "Only rejected or violated products can be resubmitted for review",
  "error": "Bad Request"
}
```

---

## Examples

### Example 1 â€” List Active Products Filtered by Brand

```
GET /products?status=APPROVED&brandIds[]=brandId1&brandIds[]=brandId2&sortBy=price_asc&page=1&limit=20
Authorization: Bearer <token>
```

---

### Example 2 â€” List Products Under a Category (any level)

```
GET /products?categoryId=electronics_l1_id&sortBy=date_created_desc
Authorization: Bearer <token>
```

---

### Example 3 â€” Quick Price Update for Single Product

```
PATCH /products/clx1abc123def456/price
Authorization: Bearer <token>
Content-Type: application/json

{
  "price": 899999,
  "hasOfferPrice": true,
  "offerPrice": 799999,
  "offerValidFrom": "2026-04-01T00:00:00.000Z",
  "offerValidTo": "2026-04-15T23:59:59.000Z"
}
```

---

### Example 4 â€” Quick Stock Update for Variable Product (per variant)

```
PATCH /products/PR1000000002/stock
Authorization: Bearer <token>
Content-Type: application/json

{
  "variants": [
    { "variantId": "variantCuid1", "stock": 45 },
    { "variantId": "variantCuid2", "stock": 0 },
    { "variantId": "variantCuid3", "stock": 20 }
  ]
}
```

> For retail variable products: `OUT_OF_STOCK` triggers only when the sum of all variant stocks reaches 0. For wholesale variable products: `OUT_OF_STOCK` triggers when the total variant stock falls below the product's MOQ.

---

### Example 5 â€” Resubmit After Rejection

```
POST /products/clx1abc123def456/resubmit
Authorization: Bearer <token>
```

---

### Example 6 â€” Duplicate a Product

```
POST /products/PR1000000001/duplicate
Authorization: Bearer <token>
```

Response:
```json
{
  "success": true,
  "message": "Product duplicated as draft successfully",
  "data": {
    "id": "clx2newproductcuid",
    "title": "Copy of Samsung S25 Ultra",
    "status": "DRAFT"
  }
}
```

Then edit the duplicate using the appropriate type-specific update endpoint:
- `PUT /products/single/:productId` for SINGLE
- `PUT /products/variable/:productId` for VARIABLE
- `PUT /products/wholesale-single/:productId` for WHOLESALE_SINGLE
- `PUT /products/wholesale-variable/:productId` for WHOLESALE_VARIABLE

---

## PATCH /partners/ecommerce/products/:id/price-stock â€” Combined Price & Stock Update

**PATCH** `/partners/ecommerce/products/:id/price-stock`

Updates **price, offer price, stock, wholesale tiers, and variant availability** in a single call. No admin approval is required â€” changes take effect immediately.

> **Key rule:** The body does **not** include a `productType` field. The backend reads the product type from the database, infers the expected body shape from the fields present, cross-checks the two, and rejects mismatches with `400`.

### Authentication

```
Authorization: Bearer <seller_jwt_token>
Content-Type: application/json
```

### Path Parameter

| Parameter | Description |
|-----------|-------------|
| `:id` | Internal CUID or formatted product ID (e.g. `PR1000000001`) |

### Body Shape Discriminator

| Condition | Resolved as |
|-----------|-------------|
| Body has `variants` **and** `discountType` | `WHOLESALE_VARIABLE` |
| Body has `discountType` **and** `priceTiers`, no `variants` | `WHOLESALE_SINGLE` |
| Body has `variants`, no `discountType` | `VARIABLE` |
| Body has `price`, no `variants`, no `discountType` | `SINGLE` |
| None of the above | `400 Bad Request` |

---

### Body: SINGLE product

```json
{
  "price": 1500,
  "hasOfferPrice": true,
  "offerPrice": 1200,
  "offerValidFrom": "2026-07-01T00:00:00.000Z",
  "offerValidTo": "2026-07-31T23:59:59.999Z",
  "stock": 25
}
```

**Without offer:**
```json
{
  "price": 1500,
  "hasOfferPrice": false,
  "offerPrice": null,
  "offerValidFrom": null,
  "offerValidTo": null,
  "stock": 25
}
```

| Field | Type | Required | Notes |
|-------|------|----------|-------|
| `price` | `number` | Yes | Must be > 0 |
| `hasOfferPrice` | `boolean` | Yes | Whether offer is active |
| `offerPrice` | `number \| null` | Conditional | Required when `hasOfferPrice = true`; must be < `price` |
| `offerValidFrom` | ISO-8601 UTC | Conditional | Required when `hasOfferPrice = true`. Start of day: `YYYY-MM-DDT00:00:00.000Z` |
| `offerValidTo` | ISO-8601 UTC | Conditional | Required when `hasOfferPrice = true`. End of day: `YYYY-MM-DDT23:59:59.999Z` |
| `stock` | `integer` | Yes | Must be >= 0 |

**Backend updates:** `price`, `hasOfferPrice`, `offerPrice`, `offerValidFrom`, `offerValidTo` (cleared when `hasOfferPrice = false`), `stock`, `discountPercentage`. Triggers `APPROVED →” OUT_OF_STOCK` status transition based on new stock.

---

### Body: VARIABLE product

Mobile sends **all** variants (full snapshot, not a delta). Every existing variant must be present.

```json
{
  "variants": [
    {
      "variantId": "cuid_var_abc",
      "isEnabled": true,
      "price": 1500,
      "hasOfferPrice": true,
      "offerPrice": 1200,
      "offerValidFrom": "2026-07-01T00:00:00.000Z",
      "offerValidTo": "2026-07-31T23:59:59.999Z",
      "stock": 10
    },
    {
      "variantId": "cuid_var_def",
      "isEnabled": false,
      "stock": 0
    }
  ]
}
```

| Field | Type | Required | Notes |
|-------|------|----------|-------|
| `variants` | `array` | Yes | Must include **all** existing variants |
| `variants[].variantId` | `string` | Yes | Must belong to this product |
| `variants[].isEnabled` | `boolean` | Yes | Disabled variants are not purchasable |
| `variants[].stock` | `integer` | Yes | Always required, even when disabled. >= 0 |
| `variants[].price` | `number` | Conditional | Required when `isEnabled = true`. Must be > 0 |
| `variants[].hasOfferPrice` | `boolean` | Conditional | Required when `isEnabled = true` |
| `variants[].offerPrice` | `number \| null` | Conditional | Required when enabled + `hasOfferPrice = true`; must be < `price` |
| `variants[].offerValidFrom` | ISO-8601 UTC | Conditional | Required when enabled + `hasOfferPrice = true` |
| `variants[].offerValidTo` | ISO-8601 UTC | Conditional | Required when enabled + `hasOfferPrice = true` |

**Backend rules:**
- Unknown `variantId` →’ `400`
- Missing existing variant →’ `400`
- When `isEnabled = false`: offer fields are cleared; existing `price` is preserved in DB
- `discountPercentage` is recomputed per enabled variant
- `OUT_OF_STOCK` status is based on **enabled-variant stock only**

---

### Body: WHOLESALE_SINGLE product

`priceTiers` is sent as a **native JSON array** (not a stringified string).

```json
{
  "discountType": "FIXED_PRICE",
  "priceTiers": [
    { "minQuantity": 10, "unitPrice": 100 },
    { "minQuantity": 50, "unitPrice": 90 }
  ],
  "stock": 500
}
```

| Field | Type | Required |
|-------|------|----------|
| `discountType` | `WholesaleDiscountType` | Yes |
| `priceTiers` | `array` | Yes â€” at least 1 tier |
| `stock` | `integer` | Yes â€” >= 0 |

**Backend rules:** Full tier validation (shape per `discountType`, ascending breakpoints, no duplicates). Tier computed fields (`finalUnitPrice`, `finalCartonPrice`) are derived and stored. `minimumOrderQuantity` is re-derived from the first tier. `OUT_OF_STOCK` triggers when `stock < MOQ`.

---

### Body: WHOLESALE_VARIABLE product

Wholesale tier pricing is **product-level** (shared by all variants). Per-variant only controls availability and stock.

```json
{
  "discountType": "DISCOUNT_PERCENTAGE",
  "priceTiers": [
    { "minQuantity": 20, "unitPrice": 100, "discountPercentage": 10 }
  ],
  "variants": [
    { "variantId": "cuid_var_abc", "isEnabled": true,  "stock": 200 },
    { "variantId": "cuid_var_def", "isEnabled": false, "stock": 0 }
  ]
}
```

| Field | Type | Required |
|-------|------|----------|
| `discountType` | `WholesaleDiscountType` | Yes |
| `priceTiers` | `array` | Yes â€” at least 1 tier |
| `variants` | `array` | Yes â€” all existing variants |
| `variants[].variantId` | `string` | Yes â€” must belong to this product |
| `variants[].isEnabled` | `boolean` | Yes â€” maps to DB `availability` field |
| `variants[].stock` | `integer` | Yes â€” >= 0 |

> No per-variant price or offer fields. Pricing is entirely controlled by `priceTiers`.

---

### Wholesale `discountType` enum

```
FIXED_PRICE | DISCOUNT_AMOUNT | DISCOUNT_PERCENTAGE
CARTON_FIXED_PRICE | CARTON_DISCOUNT_AMOUNT | CARTON_DISCOUNT_PERCENTAGE
```

### `priceTiers` shapes per `discountType`

| `discountType` | Required tier fields |
|----------------|----------------------|
| `FIXED_PRICE` | `minQuantity`, `unitPrice` |
| `DISCOUNT_AMOUNT` | `minQuantity`, `unitPrice`, `discountAmount` |
| `DISCOUNT_PERCENTAGE` | `minQuantity`, `unitPrice`, `discountPercentage` |
| `CARTON_FIXED_PRICE` | `minCartons`, `cartonPrice`, `unitsPerCarton` |
| `CARTON_DISCOUNT_AMOUNT` | `minCartons`, `cartonPrice`, `unitsPerCarton`, `discountAmount` |
| `CARTON_DISCOUNT_PERCENTAGE` | `minCartons`, `cartonPrice`, `unitsPerCarton`, `discountPercentage` |

**Tier rules:** breakpoints must be strictly ascending; no duplicate breakpoints; `unitsPerCarton` must be identical across all carton-based tiers; `discountPercentage` must be < 100.

---

### Success Response `200 OK`

```json
{ "message": "Price and stock updated successfully" }
```

### Error Responses

| Status | Condition | Example message |
|--------|-----------|-----------------|
| `400` | Body shape does not match any type | `Request body does not match any known product type schema` |
| `400` | Body type â‰  DB product type | `Invalid payload for product type VARIABLE` |
| `400` | Product is deleted | `Cannot update a deleted product` |
| `400` | Product is under review | `Cannot update a product that is currently under admin review` |
| `400` | Missing required field (SINGLE) | `price is required and must be > 0` |
| `400` | `hasOfferPrice=true` but no `offerPrice` | `offerPrice is required when hasOfferPrice is true` |
| `400` | `offerPrice >= price` | `offerPrice must be less than price` |
| `400` | Offer dates missing | `offerValidFrom and offerValidTo are required when hasOfferPrice is true` |
| `400` | Missing variant in body | `Variant <id> is missing â€” all variants must be included` |
| `400` | Unknown `variantId` | `Variant <id> not found on this product` |
| `400` | Missing `discountType` | `discountType is required` |
| `400` | Tier shape mismatch | `Tier 1: discountAmount is required and must be > 0` |
| `400` | Negative stock | `stock is required and must be >= 0` |
| `403` | Product belongs to another seller | `You do not have permission to access this product` |
| `404` | Product not found | `Product not found` |

---

### Quick Test Matrix

| # | Product type | Minimal valid body |
|---|---|---|
| 1 | `SINGLE` | `{ price, hasOfferPrice: false, stock }` |
| 2 | `SINGLE` | `{ price, hasOfferPrice: true, offerPrice, offerValidFrom, offerValidTo, stock }` |
| 3 | `VARIABLE` | `{ variants: [{ variantId, isEnabled: true, price, hasOfferPrice: false, stock }] }` |
| 4 | `VARIABLE` | Disabled variant: `{ variants: [{ variantId, isEnabled: false, stock: 0 }] }` |
| 5 | `WHOLESALE_SINGLE` | `{ discountType: "FIXED_PRICE", priceTiers: [{â€¦}], stock }` |
| 6 | `WHOLESALE_VARIABLE` | `{ discountType, priceTiers: [{â€¦}], variants: [{ variantId, isEnabled, stock }] }` |
| 7 | Mismatch | SINGLE product + VARIABLE body →’ `400 Invalid payload for product type SINGLE` |

---

**API Version:** 1.0.0

**Last Updated:** May 19, 2026

