# 🔌 Portal E-commerce Platform API Documentation

## Base URL

- **Development:** `http://localhost:3000`
- **Production:** `https://api.yourdomain.com`

## Authentication

All protected endpoints require JWT tokens in the Authorization header:
```
Authorization: Bearer <your-jwt-token>
```

### User Authentication Endpoints

| Method | Endpoint | Description | Auth |
| --- | --- | --- | --- |
| POST | `/auth/signup/mobile` | Initiate signup with mobile number | No |
| POST | `/auth/signup/verify-otp` | Verify OTP code | No |
| POST | `/auth/signup/set-password` | Set password and complete registration | No |
| POST | `/auth/signup/resend-otp` | Resend OTP to mobile | No |
| POST | `/auth/login` | Login with email/mobile + password | No |
| POST | `/auth/login/get-code` | Send login OTP to email/mobile | No |
| POST | `/auth/login/verify-code` | Verify login OTP and authenticate | No |
| POST | `/auth/login/resend-code` | Resend login OTP | No |
| POST | `/auth/forgot-password/request` | Request password reset OTP | No |
| POST | `/auth/forgot-password/verify-otp` | Verify password reset OTP | No |
| POST | `/auth/forgot-password/reset` | Reset password | No |
| POST | `/auth/forgot-password/resend-otp` | Resend password reset OTP | No |
| GET | `/auth/profile` | Get current user profile | Yes |
| GET | `/auth/sms-status` | Get SMS service status | No |

**Example: User Signup Flow**

```bash
# Step 1: Initiate signup
POST /api/v1/auth/signup/mobile
Content-Type: application/json

{
  "mobile": "+94771234567"
}

# Response
{
  "success": true,
  "message": "OTP sent to +94771234567",
  "data": {
    "otpSent": true,
    "expiresIn": 300
  }
}

# Step 2: Verify OTP
POST /api/v1/auth/signup/verify-otp
Content-Type: application/json

{
  "mobile": "+94771234567",
  "code": "123456"
}

# Response
{
  "success": true,
  "message": "OTP verified successfully",
  "data": {
    "verified": true,
    "tempToken": "temp-jwt-token-for-password-setup"
  }
}

# Step 3: Set password
POST /api/v1/auth/signup/set-password
Authorization: Bearer temp-jwt-token-for-password-setup
Content-Type: application/json

{
  "password": "SecurePass123!",
  "confirmPassword": "SecurePass123!"
}

# Response
{
  "success": true,
  "message": "Account created successfully",
  "data": {
    "user": {
      "id": "user-id",
      "userId": "PL-USER-LK-000001",
      "email": null,
      "mobile": "+94771234567",
      "mobileVerified": true
    },
    "accessToken": "jwt-access-token",
    "refreshToken": "jwt-refresh-token"
  }
}
```

### Admin Authentication Endpoints

| Method | Endpoint | Description | Auth |
| --- | --- | --- | --- |
| POST | `/admin/auth/login` | Admin login | No |
| GET | `/admin/auth/profile` | Get current admin profile | Yes (Admin) |

**Example: Admin Login**

```bash
POST /api/v1/admin/auth/login
Content-Type: application/json

{
  "email": "admin@portal.lk",
  "password": "AdminPass123!"
}

# Response
{
  "success": true,
  "message": "Login successful",
  "data": {
    "admin": {
      "id": "admin-id",
      "adminId": "AD-LK-000001",
      "email": "admin@portal.lk",
      "fullName": "Portal Admin",
      "role": "SUPER_ADMIN"
    },
    "accessToken": "admin-jwt-token"
  }
}
```

## 👨‍💼 Seller/Partner Registration Endpoints

### Store Details (Step 1)

| Method | Endpoint | Description | Auth |
| --- | --- | --- | --- |
| POST | `/partner/registration/ecommerce/store/initialize` | Initialize store for seller | Yes (Seller) |
| POST | `/partner/registration/ecommerce/store/submit` | Submit store details | Yes (Seller) |
| GET | `/partner/registration/ecommerce/store` | Get store details | Yes (Seller) |
| PUT | `/partner/registration/ecommerce/store` | Update store details | Yes (Seller) |
| GET | `/partner/registration/ecommerce/store/status` | Get registration status | Yes (Seller) |

**Example: Submit Store Details**

```bash
POST /api/v1/partner/registration/ecommerce/store/submit
Authorization: Bearer seller-jwt-token
Content-Type: application/json

{
  "storeName": "TechStore LK",
  "categoryIds": ["electronics-cat-id", "gadgets-cat-id"],
  "description": "Electronics and gadgets store"
}

# Response
{
  "success": true,
  "message": "Store details submitted successfully. Awaiting admin approval.",
  "data": {
    "id": "store-id",
    "storeId": "PTS-LK-EC-000001",
    "storeName": "TechStore LK",
    "status": "PENDING",
    "submittedAt": "2024-11-19T10:00:00.000Z"
  }
}
```

### Business Details (Step 2)

| Method | Endpoint | Description | Auth |
| --- | --- | --- | --- |
| POST | `/partner/registration/ecommerce/business-details/whatsapp-verification` | Verify WhatsApp number | Yes (Seller) |
| POST | `/partner/registration/ecommerce/business-details/submit` | Submit business details | Yes (Seller) |
| GET | `/partner/registration/ecommerce/business-details` | Get business details | Yes (Seller) |
| PUT | `/partner/registration/ecommerce/business-details` | Update business details | Yes (Seller) |

**Example: Submit Business Details (Local Seller)**

```bash
POST /api/v1/partner/registration/ecommerce/business-details/submit
Authorization: Bearer seller-jwt-token
Content-Type: application/json

{
  "businessType": "LOCAL_SELLER",
  "sellerFullName": "Nimal Fernando",
  "sellerIdType": "NIC",
  "sellerNicNumber": "901234567V",
  "sellerNicFrontUrl": "https://cdn.portal.lk/docs/nic-front.jpg",
  "sellerNicBackUrl": "https://cdn.portal.lk/docs/nic-back.jpg",
  "sellerWhatsappNumber": "+94771234567"
}

# Response
{
  "success": true,
  "message": "Business details submitted successfully. Awaiting admin approval.",
  "data": {
    "id": "business-id",
    "businessType": "LOCAL_SELLER",
    "sellerFullName": "Nimal Fernando",
    "status": "PENDING",
    "submittedAt": "2024-11-19T11:00:00.000Z"
  }
}
```

### Bank Details (Step 3)

| Method | Endpoint | Description | Auth |
| --- | --- | --- | --- |
| POST | `/partner/registration/ecommerce/bank-details/submit` | Submit bank details | Yes (Seller) |
| GET | `/partner/registration/ecommerce/bank-details` | Get bank details | Yes (Seller) |
| PUT | `/partner/registration/ecommerce/bank-details` | Update bank details | Yes (Seller) |

**Example: Submit Bank Details**

```bash
POST /api/v1/partner/registration/ecommerce/bank-details/submit
Authorization: Bearer seller-jwt-token
Content-Type: application/json

{
  "accountHolderName": "Nimal Fernando",
  "accountNumber": "123456789012",
  "bankId": "boc-bank-id",
  "branchId": "boc-colombo-branch-id",
  "bankStatementUrl": "https://cdn.portal.lk/docs/statement.pdf"
}

# Response
{
  "success": true,
  "message": "Bank details submitted successfully. Awaiting admin approval.",
  "data": {
    "id": "bank-id",
    "accountHolderName": "Nimal Fernando",
    "accountNumber": "****789012", // Masked for security
    "status": "PENDING",
    "submittedAt": "2024-11-19T12:00:00.000Z"
  }
}
```

### Address Details (Step 4)

| Method | Endpoint | Description | Auth |
| --- | --- | --- | --- |
| POST | `/partner/registration/ecommerce/address-details/submit` | Submit address details | Yes (Seller) |
| GET | `/partner/registration/ecommerce/address-details` | Get address details | Yes (Seller) |
| PUT | `/partner/registration/ecommerce/address-details` | Update address details | Yes (Seller) |

## 🔄 Seller Account Update Endpoints (Post-Approval)

### Store Name Updates

| Method | Endpoint | Description | Auth |
| --- | --- | --- | --- |
| POST | `/partner/account/store/update-store-name` | Submit store name change request | Yes (Seller) |
| GET | `/partner/account/store/pending-changes` | Get pending store name changes | Yes (Seller) |
| DELETE | `/partner/account/store/cancel-pending-change` | Cancel pending store name change | Yes (Seller) |

**Notes:**
- Store name can only be updated once every 180 days after approval
- Changes require admin approval
- Auto-reverts after 48 hours if rejected

### Business Type Updates

| Method | Endpoint | Description | Auth |
| --- | --- | --- | --- |
| POST | `/partner/account/business-details/update-business-type` | Change from LOCAL_SELLER to COMPANY | Yes (Seller) |
| GET | `/partner/account/business-details/pending-business-type` | Get pending business type changes | Yes (Seller) |

**Notes:**
- Only LOCAL_SELLER can upgrade to COMPANY (not reversible)
- 24-hour restriction after last approval
- Requires admin approval

### Company Info Updates

| Method | Endpoint | Description | Auth |
| --- | --- | --- | --- |
| POST | `/partner/account/business-details/update-company-info` | Update company information | Yes (Seller) |
| GET | `/partner/account/business-details/pending-company-info` | Get pending company info changes | Yes (Seller) |

**Notes:**
- 24-hour restriction after last approval
- Requires admin approval
- Includes legal name, legal form, BRN, and registration certificate

### Person in Charge (PIC) Updates

| Method | Endpoint | Description | Auth |
| --- | --- | --- | --- |
| POST | `/partner/account/business-details/update-pic` | Update person in charge details | Yes (Seller) |
| GET | `/partner/account/business-details/pending-pic` | Get pending PIC changes | Yes (Seller) |

**Notes:**
- 24-hour restriction after last approval
- Requires admin approval
- Includes PIC name, ID documents

### Seller Info Updates

| Method | Endpoint | Description | Auth |
| --- | --- | --- | --- |
| POST | `/partner/account/business-details/update-seller-info` | Update seller information | Yes (Seller) |
| GET | `/partner/account/business-details/pending-seller-info` | Get pending seller info changes | Yes (Seller) |

**Notes:**
- For LOCAL_SELLER accounts only
- 24-hour restriction after last approval
- Requires admin approval

### Bank Details Updates

| Method | Endpoint | Description | Auth |
| --- | --- | --- | --- |
| POST | `/partner/account/bank-details/update` | Submit bank details change request | Yes (Seller) |
| GET | `/partner/account/bank-details/pending-changes` | Get pending bank details changes | Yes (Seller) |

**Notes:**
- 24-hour restriction after last approval
- Requires admin approval
- Auto-reverts after 48 hours if rejected

## 🛡️ Admin Seller Management Endpoints

| Method | Endpoint | Description | Auth |
| --- | --- | --- | --- |
| GET | `/admin/sellers` | List all sellers with filtering | Yes (Admin) |
| GET | `/admin/sellers/my-claims` | Get admin's active claims | Yes (Admin) |
| GET | `/admin/sellers/config/rejection-reasons` | Get rejection reasons | Yes (Admin) |
| GET | `/admin/sellers/:sellerId` | Get seller details | Yes (Admin) |
| GET | `/admin/sellers/:sellerId/status` | Get seller status summary | Yes (Admin) |
| POST | `/admin/sellers/:sellerId/claim` | Claim seller for review | Yes (Admin) |
| POST | `/admin/sellers/:sellerId/release` | Release claim | Yes (Admin) |
| POST | `/admin/sellers/:sellerId/reassign` | Reassign to another admin | Yes (Super Admin) |
| POST | `/admin/sellers/:sellerId/review/store` | Review store details | Yes (Admin) |
| POST | `/admin/sellers/:sellerId/review/business-details` | Review business details | Yes (Admin) |
| POST | `/admin/sellers/:sellerId/review/bank-details` | Review bank details | Yes (Admin) |

**Query Parameters for Seller Listing:**
- `status` (string): Filter by registration status
- `search` (string): Search by store name, partner ID, email
- `page` (number): Page number (default: 1)
- `limit` (number): Items per page (default: 20)
- `myClaims` (boolean): Show only claimed sellers

**Example: List Sellers**

```bash
GET /api/v1/admin/sellers?status=PENDING&page=1&limit=10&myClaims=true
Authorization: Bearer admin-jwt-token

# Response
{
  "success": true,
  "message": "Sellers retrieved successfully",
  "data": {
    "sellers": [
      {
        "id": "seller-id",
        "partnerId": "PP-LK-EC-000001",
        "email": "seller@store.lk",
        "store": {
          "storeName": "TechStore LK",
          "status": "PENDING"
        },
        "registrationStatus": "PENDING",
        "claimedBy": "admin-id",
        "claimedAt": "2024-11-19T14:00:00.000Z"
      }
    ],
    "pagination": {
      "page": 1,
      "limit": 10,
      "total": 25,
      "totalPages": 3
    }
  }
}
```

**Example: Review Store Details**

```bash
POST /api/v1/admin/sellers/seller-id/review/store
Authorization: Bearer admin-jwt-token
Content-Type: application/json

{
  "action": "APPROVED",
  "notes": "Store details approved successfully"
}

# Response
{
  "success": true,
  "message": "Store review completed successfully",
  "data": {
    "store": {
      "id": "store-id",
      "storeName": "TechStore LK",
      "status": "APPROVED",
      "reviewedBy": "admin-id",
      "reviewedAt": "2024-11-19T14:30:00.000Z"
    }
  }
}
```

### Admin Account Update Review Endpoints

| Method | Endpoint | Description | Auth |
| --- | --- | --- | --- |
| GET | `/admin/seller-account-changes` | List all pending account changes | Yes (Admin) |
| GET | `/admin/seller-account-changes/:sellerId` | Get seller's pending changes | Yes (Admin) |
| POST | `/admin/seller-account-changes/:sellerId/review-store-name` | Review store name change | Yes (Admin) |
| POST | `/admin/seller-account-changes/:sellerId/review-company-info` | Review company info change | Yes (Admin) |
| POST | `/admin/seller-account-changes/:sellerId/review-pic` | Review PIC change | Yes (Admin) |
| POST | `/admin/seller-account-changes/:sellerId/review-seller-info` | Review seller info change | Yes (Admin) |
| POST | `/admin/seller-account-changes/:sellerId/review-business-type` | Review business type change | Yes (Admin) |
| POST | `/admin/seller-account-changes/:sellerId/review-bank-details` | Review bank details change | Yes (Admin) |

## 📁 Media Center Endpoints

### Folder Management

| Method | Endpoint | Description | Auth |
| --- | --- | --- | --- |
| POST | `/partner/media/folders` | Create new folder | Yes (Seller) |
| GET | `/partner/media/folders` | List all folders (hierarchical) | Yes (Seller) |
| GET | `/partner/media/folders/flat` | List all folders (flat) | Yes (Seller) |
| GET | `/partner/media/folders/:id` | Get folder details | Yes (Seller) |
| PUT | `/partner/media/folders/:id` | Update folder | Yes (Seller) |
| DELETE | `/partner/media/folders/:id` | Delete folder (cascade) | Yes (Seller) |
| POST | `/partner/media/folders/:id/move` | Move folder to another parent | Yes (Seller) |

**Example: Create Folder**

```bash
POST /api/v1/partner/media/folders
Authorization: Bearer seller-jwt-token
Content-Type: application/json

{
  "name": "Product Images",
  "description": "Main product images folder",
  "parentId": null, // Root folder
  "isPublic": true
}

# Response
{
  "success": true,
  "message": "Folder created successfully",
  "data": {
    "id": "folder-id",
    "folderId": "MF-LK-EC-000001",
    "name": "Product Images",
    "description": "Main product images folder",
    "parentId": null,
    "isPublic": true,
    "createdAt": "2024-01-01T00:00:00.000Z"
  }
}
```

### File Management

| Method | Endpoint | Description | Auth |
| --- | --- | --- | --- |
| POST | `/partner/media/upload` | Upload file (image/video) | Yes (Seller) |
| GET | `/partner/media/files` | List all files with filters | Yes (Seller) |
| GET | `/partner/media/files/:id` | Get file details | Yes (Seller) |
| PUT | `/partner/media/files/:id` | Update file metadata | Yes (Seller) |
| DELETE | `/partner/media/files/:id` | Delete file | Yes (Seller) |
| POST | `/partner/media/files/:id/move` | Move file to another folder | Yes (Seller) |
| POST | `/partner/media/files/:id/toggle-public` | Toggle file public status | Yes (Seller) |
| GET | `/partner/media/files/:id/usage` | Get file usage in products | Yes (Seller) |

**Query Parameters for File Listing:**
- `folderId` (string): Filter by folder
- `fileType` (IMAGE|VIDEO): Filter by file type
- `isPublic` (boolean): Filter by public status
- `isUsedInProducts` (boolean): Filter by usage status
- `search` (string): Search by filename or tags
- `page` (number): Page number
- `limit` (number): Items per page

**Example: Upload File**

```bash
POST /api/v1/partner/media/upload
Authorization: Bearer seller-jwt-token
Content-Type: multipart/form-data

FormData:
- file: [binary file data]
- folderId: "folder-id" (optional)
- isPublic: true
- tags: ["electronics", "smartphone"]
- altText: "Product front view"

# Response
{
  "success": true,
  "message": "File uploaded successfully",
  "data": {
    "id": "file-id",
    "fileId": "MFL-LK-EC-000001",
    "originalName": "product-image.jpg",
    "fileName": "abc123.jpg",
    "fileSize": 245678,
    "mimeType": "image/jpeg",
    "fileType": "IMAGE",
    "s3Url": "https://s3.amazonaws.com/...",
    "thumbnailUrl": "https://s3.amazonaws.com/.../thumb.jpg",
    "width": 1920,
    "height": 1080,
    "processingStatus": "COMPLETED",
    "isPublic": true,
    "createdAt": "2024-01-01T00:00:00.000Z"
  }
}
```

**File Upload Restrictions:**
- **Images**: JPG, PNG, WEBP, GIF - Max 5MB each
- **Videos**: MP4 only - Max 50MB
- Maximum 1000 files per seller
- Videos are automatically processed for thumbnails

## 🛍️ Product Management Endpoints

### Product Listing & Management

| Method | Endpoint | Description | Auth |
| --- | --- | --- | --- |
| POST | `/partner/products` | Create new product (draft) | Yes (Seller) |
| GET | `/partner/products` | List seller's products | Yes (Seller) |
| GET | `/partner/products/:id` | Get product details | Yes (Seller) |
| PUT | `/partner/products/:id` | Update product | Yes (Seller) |
| DELETE | `/partner/products/:id` | Delete product (soft delete) | Yes (Seller) |
| POST | `/partner/products/:id/submit` | Submit product for review | Yes (Seller) |
| POST | `/partner/products/:id/publish` | Publish approved product | Yes (Seller) |
| POST | `/partner/products/:id/unpublish` | Unpublish product | Yes (Seller) |
| POST | `/partner/products/:id/duplicate` | Duplicate product | Yes (Seller) |
| GET | `/partner/products/:id/versions` | Get product version history | Yes (Seller) |

**Query Parameters for Product Listing:**
- `status` (DRAFT|PENDING|APPROVED|REJECTED|etc): Filter by status
- `productType` (SINGLE|VARIABLE|etc): Filter by type
- `categoryLevel3Id` (string): Filter by category
- `search` (string): Search by title
- `page` (number): Page number
- `limit` (number): Items per page

**Example: Create Single Product**

```bash
POST /api/v1/partner/products
Authorization: Bearer seller-jwt-token
Content-Type: application/json

{
  "productType": "SINGLE",
  "title": "iPhone 15 Pro Max 256GB",
  "categoryLevel3Id": "smartphones-cat-id",
  "brandId": "apple-brand-id",
  "condition": "NEW",
  "highlights": [
    "A17 Pro chip",
    "Titanium design",
    "48MP camera system"
  ],
  "specifications": {
    "Screen Size": "6.7 inches",
    "RAM": "8GB",
    "Storage": "256GB",
    "Camera": "48MP + 12MP + 12MP"
  },
  "overview": "The most powerful iPhone ever...",
  "whatInBox": [
    { "name": "iPhone 15 Pro Max", "quantity": 1 },
    { "name": "USB-C Cable", "quantity": 1 }
  ],
  "warrantyType": "MANUFACTURER_WARRANTY",
  "warrantyPeriod": 1,
  "warrantyUnit": "YEARS",
  "singleProduct": {
    "price": 589000.00,
    "hasOfferPrice": true,
    "offerPrice": 549000.00,
    "offerValidFrom": "2024-01-01T00:00:00.000Z",
    "offerValidTo": "2024-12-31T23:59:59.000Z",
    "stock": 25,
    "lowStockThreshold": 5,
    "packageWeight": 0.250,
    "packageLength": 15.0,
    "packageWidth": 10.0,
    "packageHeight": 5.0
  },
  "imageIds": ["image-id-1", "image-id-2", "image-id-3"]
}

# Response
{
  "success": true,
  "message": "Product created successfully",
  "data": {
    "id": "product-id",
    "productId": null, // Generated on publish
    "productType": "SINGLE",
    "title": "iPhone 15 Pro Max 256GB",
    "status": "DRAFT",
    "createdAt": "2024-01-01T00:00:00.000Z"
  }
}
```

**Example: Create Variable Product**

```bash
POST /api/v1/partner/products
Authorization: Bearer seller-jwt-token
Content-Type: application/json

{
  "productType": "VARIABLE",
  "title": "Nike Air Max 90",
  "categoryLevel3Id": "sneakers-cat-id",
  "brandId": "nike-brand-id",
  "condition": "NEW",
  "highlights": ["Iconic design", "Premium comfort", "Durable construction"],
  "overview": "Classic Nike Air Max 90...",
  "warrantyType": "SELLER_WARRANTY",
  "warrantyPeriod": 6,
  "warrantyUnit": "MONTHS",
  "variableProduct": {
    "changeTitleWithVariant": true,
    "defaultPrice": 15000.00,
    "defaultStock": 10,
    "defaultPackageWeight": 0.500,
    "defaultPackageLength": 30.0,
    "defaultPackageWidth": 20.0,
    "defaultPackageHeight": 12.0,
    "variantLevels": [
      {
        "name": "Color",
        "sortOrder": 1,
        "hasImages": true,
        "options": [
          {
            "name": "Red",
            "sortOrder": 1,
            "imageIds": ["red-img-1", "red-img-2"]
          },
          {
            "name": "Blue",
            "sortOrder": 2,
            "imageIds": ["blue-img-1", "blue-img-2"]
          }
        ]
      },
      {
        "name": "Size",
        "sortOrder": 2,
        "hasImages": false,
        "options": [
          { "name": "US 8", "sortOrder": 1 },
          { "name": "US 9", "sortOrder": 2 },
          { "name": "US 10", "sortOrder": 3 }
        ]
      }
    ]
  }
}

# Response
{
  "success": true,
  "message": "Variable product created successfully. Please configure variants.",
  "data": {
    "id": "product-id",
    "productType": "VARIABLE",
    "title": "Nike Air Max 90",
    "status": "DRAFT",
    "variantCount": 6 // 2 colors × 3 sizes
  }
}
```

### Product Variant Management

| Method | Endpoint | Description | Auth |
| --- | --- | --- | --- |
| GET | `/partner/products/:id/variants` | List product variants | Yes (Seller) |
| GET | `/partner/products/:id/variants/:variantId` | Get variant details | Yes (Seller) |
| PUT | `/partner/products/:id/variants/:variantId` | Update variant | Yes (Seller) |
| POST | `/partner/products/:id/variants/bulk-update` | Bulk update variants | Yes (Seller) |
| POST | `/partner/products/:id/variants/:variantId/toggle` | Enable/disable variant | Yes (Seller) |

**Example: Update Product Variant**

```bash
PUT /api/v1/partner/products/product-id/variants/variant-id
Authorization: Bearer seller-jwt-token
Content-Type: application/json

{
  "price": 16000.00,
  "offerPrice": 14500.00,
  "stock": 15,
  "sellerSku": "NIKE-AM90-RED-US9"
}

# Response
{
  "success": true,
  "message": "Variant updated successfully",
  "data": {
    "id": "variant-id",
    "variantName": "Red - US 9",
    "price": 16000.00,
    "offerPrice": 14500.00,
    "stock": 15,
    "status": "ACTIVE"
  }
}
```

### Product Stock Management

| Method | Endpoint | Description | Auth |
| --- | --- | --- | --- |
| PUT | `/partner/products/:id/stock` | Update single product stock | Yes (Seller) |
| PUT | `/partner/products/:id/variants/:variantId/stock` | Update variant stock | Yes (Seller) |
| POST | `/partner/products/bulk-stock-update` | Bulk update stock | Yes (Seller) |

### Admin Product Review Endpoints

| Method | Endpoint | Description | Auth |
| --- | --- | --- | --- |
| GET | `/admin/products/pending` | List pending products | Yes (Admin) |
| GET | `/admin/products/:id` | Get product details for review | Yes (Admin) |
| POST | `/admin/products/:id/approve` | Approve product | Yes (Admin) |
| POST | `/admin/products/:id/reject` | Reject product | Yes (Admin) |
| POST | `/admin/products/:id/request-changes` | Request changes | Yes (Admin) |

**Example: Approve Product**

```bash
POST /api/v1/admin/products/product-id/approve
Authorization: Bearer admin-jwt-token
Content-Type: application/json

{
  "notes": "Product approved successfully"
}

# Response
{
  "success": true,
  "message": "Product approved successfully",
  "data": {
    "id": "product-id",
    "productId": "PR0000000001", // Auto-generated on approval
    "status": "APPROVED",
    "approvedAt": "2024-01-01T00:00:00.000Z"
  }
}
```

**Example: Reject Product**

```bash
POST /api/v1/admin/products/product-id/reject
Authorization: Bearer admin-jwt-token
Content-Type: application/json

{
  "rejectionReasons": ["INAPPROPRIATE_CONTENT", "MISLEADING_TITLE"],
  "rejectionCustomReason": "Product images do not match description",
  "notes": "Please update product images and resubmit"
}

# Response
{
  "success": true,
  "message": "Product rejected",
  "data": {
    "id": "product-id",
    "status": "REJECTED",
    "rejectedAt": "2024-01-01T00:00:00.000Z",
    "rejectionReasons": ["INAPPROPRIATE_CONTENT", "MISLEADING_TITLE"]
  }
}
```

## 📊 Master Data Endpoints

### Categories

| Method | Endpoint | Description | Auth |
| --- | --- | --- | --- |
| GET | `/categories` | Get Level 1 categories | No |
| GET | `/categories/tree` | Get full category tree | No |
| GET | `/categories/all` | Get all categories (flat) | No |
| GET | `/categories/search?q=query` | Search categories | No |
| GET | `/categories/flat/level1` | Level 1 categories (minimal) | No |
| GET | `/categories/flat/level2` | Level 2 categories (minimal) | No |
| GET | `/categories/flat/level3` | Level 3 categories (minimal) | No |
| GET | `/categories/flat/level2/:parentId` | Level 2 by parent | No |
| GET | `/categories/flat/level3/:parentId` | Level 3 by parent | No |
| GET | `/categories/level/:level` | Categories by level | No |
| GET | `/categories/slug/:slug` | Category by slug | No |
| GET | `/categories/slug/:slug/children` | Subcategories by slug | No |
| GET | `/categories/slug/:slug/breadcrumb` | Breadcrumb by slug | No |
| GET | `/categories/:id` | Category by ID | No |
| GET | `/categories/:id/children` | Subcategories by ID | No |
| GET | `/categories/:id/breadcrumb` | Breadcrumb by ID | No |

**Example: Get Category Tree**

```bash
GET /api/v1/categories/tree

# Response
{
  "message": "Category tree retrieved successfully",
  "tree": [
    {
      "id": "electronics-id",
      "name": "Electronics",
      "slug": "electronics",
      "level": 1,
      "children": [
        {
          "id": "phones-id",
          "name": "Phones",
          "slug": "phones",
          "level": 2,
          "children": []
        }
      ]
    }
  ]
}
```

### Category Specifications

| Method | Endpoint | Description | Auth |
| --- | --- | --- | --- |
| GET | `/categories/:id/specifications` | Get category specifications | No |
| GET | `/categories/slug/:slug/specifications` | Get specifications by slug | No |

**Example: Get Category Specifications**

```bash
GET /api/v1/categories/smartphones-cat-id/specifications

# Response
{
  "success": true,
  "message": "Category specifications retrieved successfully",
  "data": {
    "categoryId": "smartphones-cat-id",
    "categoryName": "Smartphones",
    "specifications": [
      {
        "id": "spec-id-1",
        "name": "Brand",
        "values": ["Apple", "Samsung", "Huawei", "Xiaomi"],
        "sortOrder": 1
      },
      {
        "id": "spec-id-2",
        "name": "RAM",
        "values": ["4GB", "6GB", "8GB", "12GB", "16GB"],
        "sortOrder": 2
      },
      {
        "id": "spec-id-3",
        "name": "Storage",
        "values": ["64GB", "128GB", "256GB", "512GB", "1TB"],
        "sortOrder": 3
      }
    ]
  }
}
```

### Brands

| Method | Endpoint | Description | Auth |
| --- | --- | --- | --- |
| GET | `/brands` | Get all brands | No |
| GET | `/brands/search?q=query` | Search brands | No |
| GET | `/brands/:id` | Get brand by ID | No |
| POST | `/partner/brands/request` | Request new brand | Yes (Seller) |
| GET | `/partner/brands/my-requests` | Get seller's brand requests | Yes (Seller) |

**Example: Get All Brands**

```bash
GET /api/v1/brands?page=1&limit=50

# Response
{
  "success": true,
  "message": "Brands retrieved successfully",
  "data": {
    "brands": [
      {
        "id": "brand-id-1",
        "name": "Apple",
        "logoUrl": "https://cdn.portal.lk/brands/apple.png",
        "isActive": true
      },
      {
        "id": "brand-id-2",
        "name": "Samsung",
        "logoUrl": "https://cdn.portal.lk/brands/samsung.png",
        "isActive": true
      }
    ],
    "pagination": {
      "page": 1,
      "limit": 50,
      "total": 150,
      "totalPages": 3
    }
  }
}
```

**Example: Request New Brand**

```bash
POST /api/v1/partner/brands/request
Authorization: Bearer seller-jwt-token
Content-Type: application/json

{
  "brandName": "OnePlus",
  "reason": "Need to list OnePlus smartphones"
}

# Response
{
  "success": true,
  "message": "Brand request submitted successfully. Awaiting admin approval.",
  "data": {
    "requestId": "request-id",
    "brandName": "OnePlus",
    "status": "PENDING",
    "submittedAt": "2024-01-01T00:00:00.000Z"
  }
}
```

### Banks & Branches

| Method | Endpoint | Description | Auth |
| --- | --- | --- | --- |
| GET | `/banks` | Get all banks | No |
| GET | `/banks/:id` | Get bank by ID | No |
| GET | `/banks/:id/branches` | Get bank branches | No |
| GET | `/branches` | Get all branches | No |
| GET | `/branches/:id` | Get branch by ID | No |

### Locations (Countries, Provinces, Districts, Cities)

| Method | Endpoint | Description | Auth |
| --- | --- | --- | --- |
| GET | `/countries` | Get all countries | No |
| GET | `/countries/:id` | Get country by ID | No |
| GET | `/countries/:id/provinces` | Get country provinces | No |
| GET | `/provinces` | Get all provinces | No |
| GET | `/provinces/:id` | Get province by ID | No |
| GET | `/provinces/:id/districts` | Get province districts | No |
| GET | `/districts` | Get all districts | No |
| GET | `/districts/:id` | Get district by ID | No |
| GET | `/districts/:id/cities` | Get district cities | No |
| GET | `/cities` | Get all cities | No |
| GET | `/cities/:id` | Get city by ID | No |

## 📧 User Account Security Endpoints

| Method | Endpoint | Description | Auth |
| --- | --- | --- | --- |
| POST | `/user/account-security/change-password/send-otp` | Send OTP for password change | Yes |
| POST | `/user/account-security/change-password/verify-otp` | Verify OTP for password change | Yes |
| POST | `/user/account-security/change-password` | Change password | Yes |

## 👤 User Personal Info Endpoints

| Method | Endpoint | Description | Auth |
| --- | --- | --- | --- |
| POST | `/user/personal-info/add-email` | Add email address | Yes |
| POST | `/user/personal-info/verify-email-otp` | Verify email OTP | Yes |
| POST | `/user/personal-info/change-email` | Change email address | Yes |
| POST | `/user/personal-info/change-mobile` | Change mobile number | Yes |
| PUT | `/user/personal-info/update-full-name` | Update full name | Yes |
| PUT | `/user/personal-info/update-profile` | Update profile | Yes |
| POST | `/user/personal-info/add-whatsapp` | Add WhatsApp number | Yes |
| POST | `/user/personal-info/verify-whatsapp-otp` | Verify WhatsApp OTP | Yes |
| POST | `/user/personal-info/change-whatsapp` | Change WhatsApp number | Yes |

## 📋 Response Format

All API responses follow this standard format:

```json
{
  "success": true|false,
  "message": "Human readable message",
  "data": { ... } | null,
  "error": "Error details" | null
}
```

## 🚨 Error Responses

```json
{
  "success": false,
  "message": "Error message",
  "error": {
    "code": "ERROR_CODE",
    "details": "Additional error information"
  }
}
```

## 🔐 Common HTTP Status Codes

- `200 OK` - Successful request
- `201 Created` - Resource created successfully
- `400 Bad Request` - Invalid request data
- `401 Unauthorized` - Authentication required
- `403 Forbidden` - Insufficient permissions
- `404 Not Found` - Resource not found
- `409 Conflict` - Resource conflict (duplicate, etc.)
- `422 Unprocessable Entity` - Validation errors
- `429 Too Many Requests` - Rate limit exceeded
- `500 Internal Server Error` - Server error

## 📝 Validation Rules

### Password Requirements
- Minimum 8 characters
- At least 1 uppercase letter
- At least 1 lowercase letter
- At least 1 number
- At least 1 special character

### Mobile Number Format
- Sri Lankan numbers: `+947XXXXXXXX`
- Must be unique across the platform

### OTP Codes
- 6-digit numeric codes
- Valid for 5 minutes
- One-time use only

### File Upload Limits
- **Bank statements**: Max 10MB (PDF, JPG, PNG)
- **NIC/Passport images**: Max 5MB each (JPG, PNG)
- **Product images**: Max 5MB each (JPG, PNG, WEBP, GIF)
- **Product videos**: Max 50MB (MP4 only)
- **Supported formats**:
  - Documents: PDF, JPG, PNG
  - Images: JPG, PNG, WEBP, GIF
  - Videos: MP4

### Product Validation
- **Title**: 10-200 characters
- **Highlights**: 1-10 items, each 10-100 characters
- **Overview**: Minimum 50 characters, maximum 10,000 characters
- **Product Images**: 1-8 images required
- **Price**: Minimum 100 LKR
- **Stock**: Minimum 1 unit
- **Package Weight**: 0.001kg - 1000kg
- **Package Dimensions**: 0.1cm - 300cm

### Store Name Restrictions
- **Initial Registration**: 5-50 characters, unique across platform
- **Updates**: Can only be changed once every 180 days after approval
- **Pending Changes**: Auto-revert after 48 hours if rejected

### Account Update Restrictions
- **Business Type Change**: Only LOCAL_SELLER → COMPANY (not reversible)
- **Company Info**: 24-hour cooldown after last approval
- **Person in Charge (PIC)**: 24-hour cooldown after last approval
- **Seller Info**: 24-hour cooldown after last approval
- **Bank Details**: 24-hour cooldown after last approval
- **Pending Changes**: Auto-revert after 48 hours if rejected

## 🔄 Rate Limiting

- OTP requests: 3 per minute per identifier
- Login attempts: 5 per minute per IP
- File uploads: 10 per minute per seller
- API requests: 100 per minute per user (configurable)

## 📊 Product Status Workflow

```
DRAFT → PENDING → UNDER_REVIEW → APPROVED/REJECTED
                                      ↓
                                 PUBLISHED
```

- **DRAFT**: Seller is creating/editing product
- **PENDING**: Submitted for admin review
- **UNDER_REVIEW**: Admin is reviewing
- **APPROVED**: Admin approved, ready to publish
- **REJECTED**: Admin rejected, needs changes
- **PUBLISHED**: Live on marketplace
- **OUT_OF_STOCK**: Stock depleted (auto-status)
- **INACTIVE**: Seller disabled availability
- **DELETED**: Soft deleted

## 🎯 Business Logic Notes

### Media Center
- Files must be marked as `isPublic: true` to be used in products
- Deleting a file used in products will fail (must remove from products first)
- Videos are automatically processed for thumbnails
- Maximum 1000 files per seller account
- Folder deletion cascades to child folders and files

### Product Management
- Products require admin approval before going live
- Variable products must have at least 1 variant level with 2+ options
- Maximum 3 variant levels allowed
- All variants automatically generated from level combinations
- Variants can have individual pricing and stock
- Products automatically go OUT_OF_STOCK when all variants are out of stock

### Seller Account Updates
- All changes to approved accounts require admin re-approval
- Store name changes restricted to once every 180 days
- Business details changes restricted to once every 24 hours
- Pending changes auto-revert after 48 hours if rejected
- Business type change is one-way (LOCAL_SELLER → COMPANY only)

## 📞 Support

For API support or questions:
- Email: api-support@portal.lk
- Documentation: https://docs.portal.lk/api/v1
- Developer Portal: https://developers.portal.lk

---

*Last Updated: February 5, 2026*