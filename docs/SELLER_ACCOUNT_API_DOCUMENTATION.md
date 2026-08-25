# Seller Account API Documentation

Complete API reference for seller account management system.

---

## Table of Contents

1. [Overview](#overview)
2. [Base URL](#base-url)
3. [Authentication](#authentication)
4. [Store Management](#store-management)
5. [API Endpoints](#api-endpoints)
6. [Data Models](#data-models)
7. [Testing Examples](#testing-examples)

---

## Overview

The Seller Account API allows sellers to manage their store details after completing registration and getting approved by admin. This includes updating store information, managing categories, uploading media, and controlling holiday mode.

### Key Features

- ✅ **Store Details** - View complete store information
- ✅ **Store Name Update** - Update store name (restricted to once every 180 days)
- ✅ **Category Management** - Update store categories
- ✅ **Media Upload** - Upload and manage store logo and banner
- ✅ **Holiday Mode** - Activate and deactivate holiday mode with date ranges
- ✅ **Store URL** - Auto-generated URL-friendly slug from store name

---

## Base URL

```
http://localhost:3000/partners/ecommerce/account
```

---

## Authentication

All endpoints require seller JWT authentication. Include the JWT token in the `Authorization` header:

```
Authorization: Bearer <JWT_TOKEN>
```

### JWT Payload Structure

```json
{
  "sub": "cuid_internal_id",
  "partnerId": "PP-LK-EC-7G92KX34",
  "mobile": "771234567",
  "type": "seller"
}
```

---

## Store Management

### Store Details Overview

After completing registration and admin approval, sellers can access their account section to manage store details:

- **Store Name**: Can be updated once every 180 days
- **Categories**: Can be updated anytime
- **Logo**: Public image for store branding
- **Banner**: Public banner image
- **Store URL**: Auto-generated from store name (read-only)
- **Holiday Mode**: Pause store operations for specific date ranges

### Store Name Update Restriction

⚠️ **Important**: Store name changes are restricted to once every 180 days for consistency and compliance.

- First update: Allowed immediately
- Subsequent updates: Must wait 180 days from last update
- Changing the store name also updates the store URL automatically

---

## API Endpoints

### Quick Reference - Combined Business Details

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/business-details` | **Get all business details in one call** (Recommended) |

This single endpoint returns all business-related information based on your business type:
- **Business Type** (LOCAL_SELLER or COMPANY)
- **Seller Info** (if LOCAL_SELLER)
- **Company Info** (if COMPANY)
- **Person in Charge** (if COMPANY)
- All pending change statuses and review information

**💡 Tip:** Use this endpoint instead of calling multiple individual endpoints for better performance.

---

### Store Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/store` | Get all store details |
| PATCH | `/store/name` | Update store name (180-day restriction) |
| PATCH | `/store/categories` | Update store categories |
| POST | `/store/logo` | Upload store logo |
| POST | `/store/banner` | Upload store banner |
| POST | `/store/holiday-mode/activate` | Activate holiday mode |
| POST | `/store/holiday-mode/deactivate` | Deactivate holiday mode |

---

### Address Details Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/address-details` | Get all address details (business, warehouse, return) |
| POST | `/address-details/update` | Update address details (applies immediately) |

**Note:** Address updates apply immediately without admin approval.

**Note:** All endpoints require JWT authentication with the seller's token.

---

## API Endpoints Detail

### Get All Business Details (Combined)

**GET** `/partners/ecommerce/account/business-details`

Returns all business-related information in a single call. The response shape changes based on `businessType` and the current state of any pending changes.

**Headers:** `Authorization: Bearer <JWT_TOKEN>`

---

#### Situation 1 — LOCAL_SELLER, no pending changes (normal state)

```json
{
  "success": true,
  "data": {
    "id": "cm4abc123",
    "partnerId": "PP-LK-EC-ABC123",
    "storeId": "PTS-LK-EC-ABC123",
    "businessType": {
      "businessType": "LOCAL_SELLER",
      "businessTypeStatus": "ACTIVE",
      "businessTypeLastUpdatedAt": null,
      "businessTypeCanUpdateAfter": null,
      "canUpdateBusinessType": true
    },
    "sellerInfo": {
      "sellerFullName": "John Doe",
      "sellerIdType": "NIC",
      "sellerNicNumber": "199512345678",
      "sellerPassportNumber": null,
      "sellerNicFrontUrl": "https://signed-s3.../nic-front.jpg",
      "sellerNicBackUrl": "https://signed-s3.../nic-back.jpg",
      "sellerPassportUrl": null,
      "sellerWhatsappNumber": "771234567",
      "sellerWhatsappVerified": true,
      "sellerInfoStatus": "ACTIVE",
      "sellerInfoLastUpdatedAt": "2025-01-15T08:00:00.000Z",
      "sellerInfoCanUpdateAfter": "2025-01-16T08:00:00.000Z",
      "canUpdateSellerInfo": true
    },
    "createdAt": "2025-01-01T08:00:00.000Z",
    "updatedAt": "2025-01-15T08:00:00.000Z"
  }
}
```

> `companyInfo` and `personInCharge` are **absent** (not returned) for `LOCAL_SELLER`.

---

#### Situation 2 — LOCAL_SELLER, business type change PENDING_REVIEW

The seller has submitted a `LOCAL_SELLER → COMPANY` change. `businessType` is optimistically set to `COMPANY` immediately, so the response switches to showing `companyInfo` and `personInCharge` — but all their fields are `null` because the live company data hasn't been approved yet. The pending details are in `businessTypeReviewInfo`.

`sellerWhatsappNumber` is still present (not cleared until approval). `businessWhatsappNumber` is `null`.

```json
{
  "success": true,
  "data": {
    "id": "cm4abc123",
    "partnerId": "PP-LK-EC-ABC123",
    "storeId": "PTS-LK-EC-ABC123",
    "businessType": {
      "businessType": "COMPANY",
      "businessTypeStatus": "PENDING_REVIEW",
      "businessTypeLastUpdatedAt": null,
      "businessTypeCanUpdateAfter": null,
      "canUpdateBusinessType": false,
      "businessTypeReviewInfo": {
        "status": "PENDING",
        "submittedAt": "2025-02-01T10:00:00.000Z",
        "currentBusinessType": "COMPANY",
        "pendingBusinessType": "COMPANY",
        "pendingWhatsappNumber": "771234567",
        "rejectedAt": null,
        "reasons": [],
        "customReason": null,
        "autoRevertAt": null,
        "hoursRemaining": null,
        "canResubmit": false
      }
    },
    "companyInfo": {
      "legalName": null,
      "legalForm": null,
      "businessRegistrationNumber": null,
      "businessRegistrationCertUrl": null,
      "businessWhatsappNumber": null,
      "businessWhatsappVerified": false,
      "companyInfoStatus": "PENDING_REVIEW",
      "companyInfoLastUpdatedAt": null,
      "companyInfoCanUpdateAfter": null,
      "canUpdateCompanyInfo": false,
      "companyInfoReviewInfo": {
        "status": "PENDING",
        "submittedAt": "2025-02-01T10:00:00.000Z",
        "pendingLegalName": "ABC (Pvt) Ltd",
        "pendingLegalForm": "Private Company",
        "pendingBusinessRegistrationNumber": "PV12345",
        "pendingBusinessRegistrationCertUrl": "https://signed-s3.../cert.pdf",
        "originalLegalName": null,
        "originalLegalForm": null,
        "originalBusinessRegistrationNumber": null,
        "originalBusinessRegistrationCertUrl": null
      }
    },
    "personInCharge": {
      "picFullName": null,
      "picIdType": null,
      "picNicNumber": null,
      "picPassportNumber": null,
      "picNicFrontUrl": null,
      "picNicBackUrl": null,
      "picPassportUrl": null,
      "picStatus": "PENDING_REVIEW",
      "picLastUpdatedAt": null,
      "picCanUpdateAfter": null,
      "canUpdatePic": false,
      "picReviewInfo": {
        "status": "PENDING",
        "submittedAt": "2025-02-01T10:00:00.000Z",
        "pendingFullName": "Jane Smith",
        "pendingIdType": "NIC",
        "pendingNicNumber": "198512345678",
        "pendingNicFrontUrl": "https://signed-s3.../pic-nic-front.jpg",
        "pendingNicBackUrl": "https://signed-s3.../pic-nic-back.jpg",
        "originalFullName": null,
        "originalIdType": null,
        "originalNicNumber": null
      }
    },
    "createdAt": "2025-01-01T08:00:00.000Z",
    "updatedAt": "2025-02-01T10:00:00.000Z"
  }
}
```

> **UI note:** `pendingWhatsappNumber` in `businessTypeReviewInfo` is the locked/read-only WhatsApp to display. Do **not** show it as editable. `businessWhatsappNumber` in `companyInfo` is `null` until approval.

---

#### Situation 3 — Business type change REJECTED (within 48-hour window)

Admin rejected the change. `businessType` is still temporarily `COMPANY` (will auto-revert after 48h). `pendingWhatsappNumber` still shows the locked number. `canResubmit: true` while `hoursRemaining > 0`.

```json
{
  "success": true,
  "data": {
    "id": "cm4abc123",
    "partnerId": "PP-LK-EC-ABC123",
    "storeId": "PTS-LK-EC-ABC123",
    "businessType": {
      "businessType": "COMPANY",
      "businessTypeStatus": "REJECTED",
      "businessTypeLastUpdatedAt": null,
      "businessTypeCanUpdateAfter": null,
      "canUpdateBusinessType": false,
      "businessTypeReviewInfo": {
        "status": "REJECTED",
        "submittedAt": "2025-02-01T10:00:00.000Z",
        "currentBusinessType": "COMPANY",
        "pendingBusinessType": "COMPANY",
        "pendingWhatsappNumber": "771234567",
        "rejectedAt": "2025-02-02T14:00:00.000Z",
        "reasons": [
          { "id": "r1", "code": "INVALID_DOCUMENT", "label": "Document is invalid or unreadable" }
        ],
        "customReason": null,
        "autoRevertAt": "2025-02-04T14:00:00.000Z",
        "hoursRemaining": 36,
        "canResubmit": true
      }
    },
    "companyInfo": {
      "legalName": null,
      "legalForm": null,
      "businessRegistrationNumber": null,
      "businessRegistrationCertUrl": null,
      "businessWhatsappNumber": null,
      "businessWhatsappVerified": false,
      "companyInfoStatus": "REJECTED",
      "companyInfoLastUpdatedAt": null,
      "companyInfoCanUpdateAfter": null,
      "canUpdateCompanyInfo": false
    },
    "personInCharge": {
      "picFullName": null,
      "picIdType": null,
      "picNicNumber": null,
      "picPassportNumber": null,
      "picNicFrontUrl": null,
      "picNicBackUrl": null,
      "picPassportUrl": null,
      "picStatus": "REJECTED",
      "picLastUpdatedAt": null,
      "picCanUpdateAfter": null,
      "canUpdatePic": false
    },
    "createdAt": "2025-01-01T08:00:00.000Z",
    "updatedAt": "2025-02-02T14:00:00.000Z"
  }
}
```

> **UI note:** Show `pendingWhatsappNumber` as locked/read-only. Show rejection reasons and `hoursRemaining`. If `canResubmit: true`, allow the seller to go through the 3-step flow again. After 48h the record auto-reverts and this seller becomes `LOCAL_SELLER` again (situation 1).

---

#### Situation 4 — After 48-hour auto-revert (back to LOCAL_SELLER)

After the 48h window expires without resubmission, cron reverts the record. Response is identical to **Situation 1** — `businessType: LOCAL_SELLER`, `sellerWhatsappNumber` unchanged, no `businessTypeReviewInfo`.

---

#### Situation 5 — Fully APPROVED COMPANY (final state)

Both `COMPANY_INFO` and `PERSON_IN_CHARGE` approved by admin. `businessWhatsappNumber` is now populated from the verified pending WhatsApp. `sellerWhatsappNumber` is `null`. `sellerInfo` is absent.

```json
{
  "success": true,
  "data": {
    "id": "cm4abc123",
    "partnerId": "PP-LK-EC-ABC123",
    "storeId": "PTS-LK-EC-ABC123",
    "businessType": {
      "businessType": "COMPANY",
      "businessTypeStatus": "ACTIVE",
      "businessTypeLastUpdatedAt": "2025-02-03T09:00:00.000Z",
      "businessTypeCanUpdateAfter": "2025-02-04T09:00:00.000Z",
      "canUpdateBusinessType": false
    },
    "companyInfo": {
      "legalName": "ABC (Pvt) Ltd",
      "legalForm": "Private Company",
      "businessRegistrationNumber": "PV12345",
      "businessRegistrationCertUrl": "https://signed-s3.../cert.pdf",
      "businessWhatsappNumber": "771234567",
      "businessWhatsappVerified": true,
      "companyInfoStatus": "ACTIVE",
      "companyInfoLastUpdatedAt": "2025-02-03T09:00:00.000Z",
      "companyInfoCanUpdateAfter": "2025-02-04T09:00:00.000Z",
      "canUpdateCompanyInfo": false
    },
    "personInCharge": {
      "picFullName": "Jane Smith",
      "picIdType": "NIC",
      "picNicNumber": "198512345678",
      "picPassportNumber": null,
      "picNicFrontUrl": "https://signed-s3.../pic-nic-front.jpg",
      "picNicBackUrl": "https://signed-s3.../pic-nic-back.jpg",
      "picPassportUrl": null,
      "picStatus": "ACTIVE",
      "picLastUpdatedAt": "2025-02-03T09:00:00.000Z",
      "picCanUpdateAfter": "2025-02-04T09:00:00.000Z",
      "canUpdatePic": false
    },
    "createdAt": "2025-01-01T08:00:00.000Z",
    "updatedAt": "2025-02-03T09:00:00.000Z"
  }
}
```

> `sellerInfo` is **absent**. `businessWhatsappNumber` is the number the seller verified in step 2 of the change flow. `sellerWhatsappNumber` has been cleared (`null`).

---

#### Individual Endpoints Still Available

- GET `/partners/ecommerce/account/seller-info`
- GET `/partners/ecommerce/account/company-info`
- GET `/partners/ecommerce/account/person-in-charge`
- GET `/partners/ecommerce/account/business-type`

---

### Get All Store Details

**GET** `/partners/ecommerce/account/store`

Get complete store details including categories, media, and holiday mode status.

#### Headers

```
Authorization: Bearer <JWT_TOKEN>
```

#### Success Response (200 OK)

```json
{
  "success": true,
  "message": "Store details retrieved successfully",
  "data": {
    "id": "cm4hj2k3l0001abcdef123456",
    "storeId": "PTS-LK-EC-7G92KX34",
    "storeName": "Singhagiri Private Limited Liability Company",
    "description": null,
    "categories": [
      {
        "id": "cm4abc123def456ghi789jk01",
        "name": "Electronic Devices",
        "slug": "electronic-devices",
        "iconUrl": null
      },
      {
        "id": "cm4abc123def456ghi789jk02",
        "name": "Fashion",
        "slug": "fashion",
        "iconUrl": null
      },
      {
        "id": "cm4abc123def456ghi789jk03",
        "name": "Electronic Accessories",
        "slug": "electronic-accessories",
        "iconUrl": null
      }
    ],
    "logo": null,
    "banner": null,
    "url": "https://portal.lk/store/singhagiri-private-limited-liability-company/cmsrfybct001mmt0xa3deqxhk",
    "isHolidayMode": false,
    "holidayModeStartDate": null,
    "holidayModeEndDate": null,
    "holidayModeAutoEnabled": false,
    "status": "APPROVED",
    "storeNameLastUpdatedAt": null,
    "storeNameCanUpdateAfter": null,
    "canUpdateStoreName": true,
    "createdAt": "2025-01-15T08:00:00.000Z",
    "updatedAt": "2025-01-15T08:00:00.000Z"
  }
}
```

#### Error Responses

**404 Not Found** - Store not found
```json
{
  "statusCode": 404,
  "message": "Store not found",
  "error": "Not Found"
}
```

---

### Update Store Name

**PATCH** `/partners/ecommerce/account/store/name`

Update store name. Changes are restricted to once every 180 days for consistency and compliance.

#### Headers

```
Authorization: Bearer <JWT_TOKEN>
Content-Type: application/json
```

#### Request Body

```json
{
  "storeName": "Portal Pvt"
}
```

#### Validation Rules

| Field | Rules |
|-------|-------|
| `storeName` | Required, max 50 characters, must be unique, 180-day update restriction |

#### Success Response (200 OK)

```json
{
  "success": true,
  "message": "Changes submitted. We'll verify within 48 hours and notify if rejected",
  "data": {
    "id": "cm4hj2k3l0001abcdef123456",
    "storeId": "PTS-LK-EC-7G92KX34",
    "storeName": "Portal Pvt",
    "url": "https://portal.lk/store/portal-pvt/cmsrfybct001mmt0xa3deqxhk",
    "storeNameLastUpdatedAt": "2025-01-29T10:30:00.000Z",
    "storeNameCanUpdateAfter": "2025-07-27T10:30:00.000Z",
    "canUpdateStoreName": false,
    ...
  }
}
```

#### Error Responses

**400 Bad Request** - Update not allowed (180-day restriction)
```json
{
  "statusCode": 400,
  "message": "Store name can only be changed once every 180 days. You can change it again in 150 days.",
  "error": "Bad Request"
}
```

**409 Conflict** - Store name already exists
```json
{
  "statusCode": 409,
  "message": "Store name already exists. Please choose another name.",
  "error": "Conflict"
}
```

---

### Update Store Categories

**PATCH** `/partners/ecommerce/account/store/categories`

Update store categories. At least one category is required.

#### Headers

```
Authorization: Bearer <JWT_TOKEN>
Content-Type: application/json
```

#### Request Body

```json
{
  "categoryIds": [
    "cm4abc123def456ghi789jk01",
    "cm4abc123def456ghi789jk04"
  ]
}
```

#### Validation Rules

| Field | Rules |
|-------|-------|
| `categoryIds` | Required, array of Level 1 category IDs, minimum 1 category |

#### Success Response (200 OK)

```json
{
  "success": true,
  "message": "Your changes have been updated successfully",
  "data": {
    "id": "cm4hj2k3l0001abcdef123456",
    "storeId": "PTS-LK-EC-7G92KX34",
    "categories": [
      {
        "id": "cm4abc123def456ghi789jk01",
        "name": "Electronic Devices",
        "slug": "electronic-devices",
        "iconUrl": null
      },
      {
        "id": "cm4abc123def456ghi789jk04",
        "name": "Home & Kitchen",
        "slug": "home-kitchen",
        "iconUrl": null
      }
    ],
    ...
  }
}
```

#### Error Responses

**400 Bad Request** - Invalid category IDs
```json
{
  "statusCode": 400,
  "message": "Invalid category IDs: cm4invalid123. Categories must be active Level 1 categories.",
  "error": "Bad Request"
}
```

---

### Upload Store Logo

**POST** `/partners/ecommerce/account/store/logo`

Upload store logo image. Logo will be publicly accessible.

#### Headers

```
Authorization: Bearer <JWT_TOKEN>
Content-Type: multipart/form-data
```

#### Request Body (Form Data)

```
logo: <file> (JPEG, PNG, WEBP - max 10MB)
```

#### Success Response (200 OK)

```json
{
  "success": true,
  "message": "Logo uploaded successfully",
  "data": {
    "id": "cm4hj2k3l0001abcdef123456",
    "storeId": "PTS-LK-EC-7G92KX34",
    "logo": "https://portal-lk-bucket.s3.ap-southeast-1.amazonaws.com/Ecommerce/Public/Seller/Store/Logo/PP-LK-EC-7G92KX34/1738152000000-a1b2c3d4e5f6g7h8.jpg",
    ...
  }
}
```

#### Error Responses

**400 Bad Request** - Invalid file
```json
{
  "statusCode": 400,
  "message": "Logo file is required",
  "error": "Bad Request"
}
```

**400 Bad Request** - File too large
```json
{
  "statusCode": 400,
  "message": "File size must be under 10MB",
  "error": "Bad Request"
}
```

**400 Bad Request** - Invalid file type
```json
{
  "statusCode": 400,
  "message": "Invalid file type. Only JPEG, PNG, WEBP, and PDF files are allowed",
  "error": "Bad Request"
}
```

---

### Upload Store Banner

**POST** `/partners/ecommerce/account/store/banner`

Upload store banner image. Banner will be publicly accessible.

#### Headers

```
Authorization: Bearer <JWT_TOKEN>
Content-Type: multipart/form-data
```

#### Request Body (Form Data)

```
banner: <file> (JPEG, PNG, WEBP - max 10MB)
```

#### Success Response (200 OK)

```json
{
  "success": true,
  "message": "Banner uploaded successfully",
  "data": {
    "id": "cm4hj2k3l0001abcdef123456",
    "storeId": "PTS-LK-EC-7G92KX34",
    "banner": "https://portal-lk-bucket.s3.ap-southeast-1.amazonaws.com/Ecommerce/Public/Seller/Store/Banner/PP-LK-EC-7G92KX34/1738152000000-a1b2c3d4e5f6g7h8.jpg",
    ...
  }
}
```

#### Error Responses

Same as logo upload errors.

---

### Activate Holiday Mode

**POST** `/partners/ecommerce/account/store/holiday-mode/activate`

Activate holiday mode for a specified date range. Your store will pause orders during this period.

If `endDate` is not provided, holiday mode will remain active **until manually deactivated**.

#### Headers

```
Authorization: Bearer <JWT_TOKEN>
Content-Type: application/json
```

#### Request Body

**With End Date:**
```json
{
  "startDate": "2025-08-16",
  "endDate": "2025-08-30"
}
```

**Without End Date (until manually deactivated):**
```json
{
  "startDate": "2025-08-16"
}
```

#### Validation Rules

| Field | Rules |
|-------|-------|
| `startDate` | Required, valid date (YYYY-MM-DD), cannot be in the past |
| `endDate` | Optional, valid date (YYYY-MM-DD), must be after start date if provided |

#### Success Response (200 OK)

**With End Date:**
```json
{
  "success": true,
  "message": "Holiday Mode is now active from 16.08.2025 to 30.08.2025 & Your store is paused for new orders",
  "data": {
    "id": "cm4hj2k3l0001abcdef123456",
    "storeId": "PTS-LK-EC-7G92KX34",
    "isHolidayMode": true,
    "holidayModeStartDate": "2025-08-16T00:00:00.000Z",
    "holidayModeEndDate": "2025-08-30T00:00:00.000Z",
    ...
  }
}
```

**Without End Date:**
```json
{
  "success": true,
  "message": "Holiday Mode is now active from 16.08.2025 until you deactivate it & Your store is paused for new orders",
  "data": {
    "id": "cm4hj2k3l0001abcdef123456",
    "storeId": "PTS-LK-EC-7G92KX34",
    "isHolidayMode": true,
    "holidayModeStartDate": "2025-08-16T00:00:00.000Z",
    "holidayModeEndDate": null,
    ...
  }
}
```

#### Error Responses

**400 Bad Request** - Invalid dates
```json
{
  "statusCode": 400,
  "message": "Start date cannot be in the past",
  "error": "Bad Request"
}
```

```json
{
  "statusCode": 400,
  "message": "End date must be after start date",
  "error": "Bad Request"
}
```

---

### Deactivate Holiday Mode

**POST** `/partners/ecommerce/account/store/holiday-mode/deactivate`

Deactivate holiday mode and resume normal store operations.

#### Headers

```
Authorization: Bearer <JWT_TOKEN>
```

#### Request Body

No body required.

#### Success Response (200 OK)

```json
{
  "success": true,
  "message": "Holiday Mode is now deactivated & Your store is live and accepting orders",
  "data": {
    "id": "cm4hj2k3l0001abcdef123456",
    "storeId": "PTS-LK-EC-7G92KX34",
    "isHolidayMode": false,
    "holidayModeStartDate": null,
    "holidayModeEndDate": null,
    ...
  }
}
```

#### Error Responses

**400 Bad Request** - Holiday mode not active
```json
{
  "statusCode": 400,
  "message": "Holiday mode is not active",
  "error": "Bad Request"
}
```

---

### Get Address Details

**GET** `/partners/ecommerce/account/address-details`

Get all address details including business address, warehouse address, and return address.

#### Headers

```
Authorization: Bearer <JWT_TOKEN>
```

#### Success Response (200 OK)

```json
{
  "success": true,
  "data": {
    "id": "cm4xyz123",
    "partnerId": "PP-LK-EC-ABC123",
    "storeId": "PTS-LK-EC-ABC123",

    "businessContactName": "John Doe",
    "businessContactNumber": "771234567",
    "businessAddressLine1": "No 123, Main Street",
    "businessAddressLine2": "Near City Mall",
    "businessLatitude": 6.927079,
    "businessLongitude": 80.778916,
    "businessCountryId": "cm4country123",
    "businessCountryName": "Sri Lanka",
    "businessProvinceId": "cm4province123",
    "businessProvinceName": "Western",
    "businessDistrictId": "cm4district123",
    "businessDistrictName": "Colombo",
    "businessCityId": "cm4city123",
    "businessCityName": "Colombo 01 - Fort",

    "isWarehouseSameAsBusiness": false,
    "warehouseContactName": "Jane Smith",
    "warehouseContactNumber": "777654321",
    "warehouseAddressLine1": "No 456, Warehouse Road",
    "warehouseAddressLine2": null,
    "warehouseLatitude": 7.290572,
    "warehouseLongitude": 80.633728,
    "warehouseCountryId": "cm4country123",
    "warehouseCountryName": "Sri Lanka",
    "warehouseProvinceId": "cm4province456",
    "warehouseProvinceName": "Central",
    "warehouseDistrictId": "cm4district456",
    "warehouseDistrictName": "Kandy",
    "warehouseCityId": "cm4city456",
    "warehouseCityName": "Kandy",

    "isReturnSameAsBusiness": true,
    "returnContactName": null,
    "returnContactNumber": null,
    "returnAddressLine1": null,
    "returnAddressLine2": null,
    "returnLatitude": null,
    "returnLongitude": null,
    "returnCountryId": null,
    "returnCountryName": null,
    "returnProvinceId": null,
    "returnProvinceName": null,
    "returnDistrictId": null,
    "returnDistrictName": null,
    "returnCityId": null,
    "returnCityName": null,

    "createdAt": "2025-01-01T08:00:00.000Z",
    "updatedAt": "2025-01-15T10:30:00.000Z"
  }
}
```

#### Notes

- When `isWarehouseSameAsBusiness` is `true`, all warehouse fields will be `null` (coordinates are auto-copied internally for Koombiyo)
- When `isReturnSameAsBusiness` is `true`, all return address fields will be `null`
- Address details always include country, province, district, and city names for display
- Coordinates are collected via map pinpoint in frontend and returned as numbers

---

### Update Address Details

**POST** `/partners/ecommerce/account/address-details/update`

Update address details. Changes apply immediately without admin approval.

#### Headers

```
Authorization: Bearer <JWT_TOKEN>
Content-Type: application/json
```

#### Request Body

```json
{
  "businessContactName": "John Doe",
  "businessContactNumber": "771234567",
  "businessAddressLine1": "No 123, Main Street",
  "businessAddressLine2": "Near City Mall",
  "businessLatitude": 6.927079,
  "businessLongitude": 80.778916,
  "businessCountryId": "cm4country123",
  "businessProvinceId": "cm4province123",
  "businessDistrictId": "cm4district123",
  "businessCityId": "cm4city123",

  "isWarehouseSameAsBusiness": false,
  "warehouseContactName": "Jane Smith",
  "warehouseContactNumber": "777654321",
  "warehouseAddressLine1": "No 456, Warehouse Road",
  "warehouseAddressLine2": "",
  "warehouseLatitude": 7.290572,
  "warehouseLongitude": 80.633728,
  "warehouseCountryId": "cm4country123",
  "warehouseProvinceId": "cm4province456",
  "warehouseDistrictId": "cm4district456",
  "warehouseCityId": "cm4city456",

  "isReturnSameAsBusiness": true
}
```

#### Validation Rules

**Business Address (Always Required):**
| Field | Rules |
|-------|-------|
| `businessContactName` | Required, max 200 characters |
| `businessContactNumber` | Required, 9 digits starting with 7 |
| `businessAddressLine1` | Required, max 500 characters |
| `businessAddressLine2` | Optional, max 500 characters |
| `businessLatitude` | Required, number, 5.55 – 10.15 |
| `businessLongitude` | Required, number, 79.35 – 82.25 |
| `businessCountryId` | Required, valid country ID |
| `businessProvinceId` | Required, valid province ID |
| `businessDistrictId` | Required, valid district ID |
| `businessCityId` | Required, valid city ID |

**Warehouse Address (Required if isWarehouseSameAsBusiness = false):**
| Field | Rules |
|-------|-------|
| `isWarehouseSameAsBusiness` | Required, boolean |
| `warehouseContactName` | Required if separate, max 200 characters |
| `warehouseContactNumber` | Required if separate, 9 digits starting with 7 |
| `warehouseAddressLine1` | Required if separate, max 500 characters |
| `warehouseAddressLine2` | Optional, max 500 characters |
| `warehouseLatitude` | Required if separate, number, 5.55 – 10.15 |
| `warehouseLongitude` | Required if separate, number, 79.35 – 82.25 |
| `warehouseCountryId` | Required if separate |
| `warehouseProvinceId` | Required if separate |
| `warehouseDistrictId` | Required if separate |
| `warehouseCityId` | Required if separate |

**Return Address (Required if isReturnSameAsBusiness = false):**
| Field | Rules |
|-------|-------|
| `isReturnSameAsBusiness` | Required, boolean |
| `returnContactName` | Required if separate, max 200 characters |
| `returnContactNumber` | Required if separate, 9 digits starting with 7 |
| `returnAddressLine1` | Required if separate, max 500 characters |
| `returnAddressLine2` | Optional, max 500 characters |
| `returnLatitude` | Required if separate, number, 5.55 – 10.15 |
| `returnLongitude` | Required if separate, number, 79.35 – 82.25 |
| `returnCountryId` | Required if separate |
| `returnProvinceId` | Required if separate |
| `returnDistrictId` | Required if separate |
| `returnCityId` | Required if separate |

> **Note:** Coordinates are collected from the map pinpoint in the frontend. If `isWarehouseSameAsBusiness: true`, warehouse coordinates are auto-copied from business internally — no need to send them.

#### Success Response (200 OK)

```json
{
  "success": true,
  "message": "Address details updated successfully",
  "data": {
    "id": "cm4xyz123",
    "partnerId": "PP-LK-EC-ABC123",
    "storeId": "PTS-LK-EC-ABC123",
    "businessContactName": "John Doe",
    "businessContactNumber": "771234567",
    ...
  }
}
```

#### Error Responses

**400 Bad Request** - Validation error
```json
{
  "statusCode": 400,
  "message": [
    "Business contact number must be a valid Sri Lankan mobile number (9 digits starting with 7)"
  ],
  "error": "Bad Request"
}
```

**404 Not Found** - Address details not found
```json
{
  "statusCode": 404,
  "message": "Address details not found",
  "error": "Not Found"
}
```

#### Important Notes

✅ **Immediate Updates** - Changes apply immediately without admin approval
✅ **No Time Restrictions** - Update address as many times as needed
✅ **Same as Business Logic** - When setting warehouse or return address as "same as business", you don't need to provide those address fields

---

## Data Models

### StoreAccountResponseDto

```typescript
{
  id: string;                          // Internal CUID
  storeId: string;                     // PTS-LK-EC-XXXXXXXX
  storeName: string | null;            // Store name
  description: string | null;          // Store description
  categories: CategoryResponse[];      // Array of categories
  logo: string | null;                 // Logo URL (public S3)
  banner: string | null;               // Banner URL (public S3)
  url: string | null;                  // Store URL (https://portal.lk/store/{slug}/{sellerId})
  isHolidayMode: boolean;              // Holiday mode status
  holidayModeStartDate: Date | null;   // Holiday start date
  holidayModeEndDate: Date | null;     // Holiday end date (null = indefinite)
  holidayModeAutoEnabled: boolean;     // True if auto-activated due to 180 days inactivity
  status: string;                      // Store status (APPROVED, etc.)
  storeNameLastUpdatedAt: Date | null; // Last time store name was updated
  storeNameCanUpdateAfter: Date | null;// Date when next update is allowed
  canUpdateStoreName: boolean;         // Whether name can be updated now
  createdAt: Date;                     // Store creation timestamp
  updatedAt: Date;                     // Last update timestamp
}
```

### CategoryResponse

```typescript
{
  id: string;           // Category ID
  name: string;         // Category name
  slug: string;         // URL-friendly slug
  iconUrl: string | null; // Category icon URL
}
```

---

## Testing Examples

### HTTP Files

#### Get Store Details

```http
GET http://localhost:3000/partners/ecommerce/account/store
Authorization: Bearer <JWT_TOKEN>
```

#### Update Store Name

```http
PATCH http://localhost:3000/partners/ecommerce/account/store/name
Authorization: Bearer <JWT_TOKEN>
Content-Type: application/json

{
  "storeName": "Portal Pvt"
}
```

#### Update Categories

```http
PATCH http://localhost:3000/partners/ecommerce/account/store/categories
Authorization: Bearer <JWT_TOKEN>
Content-Type: application/json

{
  "categoryIds": [
    "cm4abc123def456ghi789jk01",
    "cm4abc123def456ghi789jk02"
  ]
}
```

#### Upload Logo

```http
POST http://localhost:3000/partners/ecommerce/account/store/logo
Authorization: Bearer <JWT_TOKEN>
Content-Type: multipart/form-data

--boundary
Content-Disposition: form-data; name="logo"; filename="logo.jpg"
Content-Type: image/jpeg

<binary data>
--boundary--
```

#### Upload Banner

```http
POST http://localhost:3000/partners/ecommerce/account/store/banner
Authorization: Bearer <JWT_TOKEN>
Content-Type: multipart/form-data

--boundary
Content-Disposition: form-data; name="banner"; filename="banner.jpg"
Content-Type: image/jpeg

<binary data>
--boundary--
```

#### Activate Holiday Mode

```http
POST http://localhost:3000/partners/ecommerce/account/store/holiday-mode/activate
Authorization: Bearer <JWT_TOKEN>
Content-Type: application/json

{
  "startDate": "2025-08-16",
  "endDate": "2025-08-30"
}
```

#### Deactivate Holiday Mode

```http
POST http://localhost:3000/partners/ecommerce/account/store/holiday-mode/deactivate
Authorization: Bearer <JWT_TOKEN>
```

---

### cURL Examples

#### Get Store Details

```bash
curl -X GET http://localhost:3000/partners/ecommerce/account/store \
  -H "Authorization: Bearer <JWT_TOKEN>"
```

#### Update Store Name

```bash
curl -X PATCH http://localhost:3000/partners/ecommerce/account/store/name \
  -H "Authorization: Bearer <JWT_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{
    "storeName": "Portal Pvt"
  }'
```

#### Update Categories

```bash
curl -X PATCH http://localhost:3000/partners/ecommerce/account/store/categories \
  -H "Authorization: Bearer <JWT_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{
    "categoryIds": ["cm4abc123def456ghi789jk01", "cm4abc123def456ghi789jk02"]
  }'
```

#### Upload Logo

```bash
curl -X POST http://localhost:3000/partners/ecommerce/account/store/logo \
  -H "Authorization: Bearer <JWT_TOKEN>" \
  -F "logo=@/path/to/logo.jpg"
```

#### Upload Banner

```bash
curl -X POST http://localhost:3000/partners/ecommerce/account/store/banner \
  -H "Authorization: Bearer <JWT_TOKEN>" \
  -F "banner=@/path/to/banner.jpg"
```

#### Activate Holiday Mode

```bash
curl -X POST http://localhost:3000/partners/ecommerce/account/store/holiday-mode/activate \
  -H "Authorization: Bearer <JWT_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{
    "startDate": "2025-08-16",
    "endDate": "2025-08-30"
  }'
```

#### Deactivate Holiday Mode

```bash
curl -X POST http://localhost:3000/partners/ecommerce/account/store/holiday-mode/deactivate \
  -H "Authorization: Bearer <JWT_TOKEN>"
```

---

## Automatic Holiday Mode Feature

### How It Works

The platform automatically activates holiday mode for seller accounts that have been inactive for 180 consecutive days. This feature protects order quality and ensures a good buyer experience.

**Daily Automated Check:**
- A background job (cron job) runs **every day at 2:00 AM** (server time)
- Scans all seller accounts in the database
- Identifies sellers with `lastLoginAt` older than 180 days
- Automatically activates holiday mode for qualifying sellers
- No login required - activation happens in the background

### Key Features

**Automatic Activation:**
- System runs a daily scheduled task at 2:00 AM to check all sellers
- If 180+ days have passed since your last login, holiday mode activates automatically
- Activation happens exactly on day 180, regardless of whether you log in
- No manual intervention required from admins or sellers

**Holiday Mode Duration:**
- Auto-activated holiday mode has no end date (indefinite)
- Remains active until you manually deactivate it
- You receive the same store pause benefits as manual holiday mode

**How to Identify:**
- Check the `holidayModeAutoEnabled` field in your store details response
- `true` = Holiday mode was auto-activated due to inactivity
- `false` = Holiday mode was manually activated or not active

**Deactivation:**
- Deactivate holiday mode using the standard deactivate endpoint
- Once deactivated, the `holidayModeAutoEnabled` flag resets to `false`
- Your store resumes accepting orders immediately

### Example Scenario

```
Day 0: Seller last logs in (lastLoginAt: 2025-01-01)
Day 1-179: Seller doesn't log in for 179 days
Day 180 at 2:00 AM:
         → Daily cron job runs
         → Scans all sellers
         → Finds this seller with lastLoginAt = 180 days ago
         → Auto-activates holiday mode
         → Sets holidayModeAutoEnabled: true
         → Sets holidayModeStartDate: 2025-06-30 02:00:00
         → Sets holidayModeEndDate: null (indefinite)
         → Store pauses new orders
         → Logs: "✓ Auto-activated holiday mode for seller PP-LK-EC-XXXXXXXX (180 days inactive)"

Day 185: Seller logs in and calls GET /store endpoint:
{
  "isHolidayMode": true,
  "holidayModeStartDate": "2025-06-30T02:00:00.000Z",
  "holidayModeEndDate": null,
  "holidayModeAutoEnabled": true
}

Seller calls POST /holiday-mode/deactivate:
{
  "isHolidayMode": false,
  "holidayModeStartDate": null,
  "holidayModeEndDate": null,
  "holidayModeAutoEnabled": false
}
→ Store resumes accepting orders immediately
```

---

## Important Notes

### Store Name Update Restriction

⚠️ **180-Day Cooldown Period**

- Store name changes are restricted to once every 180 days
- This is for consistency and compliance purposes
- The API will return the next available update date in the response
- Attempting to update before the cooldown period will result in a 400 error

### File Upload Guidelines

**Allowed File Types:**
- JPEG (`.jpg`, `.jpeg`)
- PNG (`.png`)
- WEBP (`.webp`)

**File Size Limit:**
- Maximum 10MB per file

**Storage:**
- Logos and banners are stored in public S3 buckets
- URLs are publicly accessible for display purposes

### Holiday Mode

**Automatic Holiday Mode (180 Days Inactivity):**
- If you don't log in for 180 consecutive days, holiday mode will be automatically activated
- This protects order quality and buyer experience during long periods of seller inactivity
- A daily background job runs at 2:00 AM checking all sellers for inactivity
- Holiday mode activates exactly on day 180 without requiring you to log in
- Auto-activated holiday mode has no end date and must be manually deactivated

**Before Activation:**
- Your store and all products will stay online, but customers cannot place new orders during holiday mode

**During Holiday Mode:**
- New products will stay online, but customers cannot place new orders
- You can still add or edit products, but new orders are paused
- Check the `holidayModeAutoEnabled` field to see if holiday mode was auto-activated

**After Deactivation:**
- Your data will reopen for new orders when you deactivate or the end date passes
- Customers can resume placing orders
- The auto-enabled flag is reset when you manually deactivate holiday mode

---

## Security Notes

- All endpoints require valid seller JWT authentication
- Store name and URL uniqueness is enforced at the database level
- File uploads are validated for type and size
- Holiday mode dates are validated to prevent past dates
- Store name update cooldown is enforced server-side

---

## Changelog

### Version 1.1.0 (2025-01-29)
- Added automatic holiday mode activation after 180 days of seller inactivity
- Implemented daily cron job (2:00 AM) to check all sellers and activate holiday mode
- Added `holidayModeAutoEnabled` field to track auto-activated holiday mode
- Holiday mode activates exactly on day 180 without requiring seller login
- System protects order quality and buyer experience during seller inactivity

### Version 1.0.0 (2025-01-29)
- Initial release
- Store details retrieval
- Store name update with 180-day restriction
- Category management
- Logo and banner upload
- Holiday mode activation and deactivation

---

## Seller Info Management (LOCAL_SELLER Only)

### Get Seller Info

**GET** `/partners/ecommerce/account/seller-info`

Get current seller info with pending change status.

**Response:**
```json
{
  "success": true,
  "data": {
    "id": "cm4abc123",
    "partnerId": "PP-LK-EC-ABC123",
    "storeId": "PTS-LK-EC-ABC123",
    "sellerFullName": "John Doe",
    "sellerIdType": "NIC",
    "sellerNicNumber": "199512345678",
    "sellerNicFrontUrl": "https://s3.../nic-front.jpg",
    "sellerNicBackUrl": "https://s3.../nic-back.jpg",
    "sellerPassportUrl": null,
    "sellerWhatsappNumber": "771234567",
    "sellerWhatsappVerified": true,
    "sellerInfoStatus": "ACTIVE",
    "sellerInfoLastUpdatedAt": "2025-01-15T08:00:00.000Z",
    "sellerInfoCanUpdateAfter": "2025-01-16T08:00:00.000Z",
    "canUpdateSellerInfo": true,
    "createdAt": "2025-01-01T08:00:00.000Z",
    "updatedAt": "2025-01-15T08:00:00.000Z"
  }
}
```

### Update Seller Info

**POST** `/partners/ecommerce/account/seller-info/update`

Submit seller info change for admin review. 24-hour restriction applies.

**Request (multipart/form-data):**
```
sellerFullName: "John Michael Doe"
sellerIdType: "NIC"
sellerNicNumber: "199512345678"
sellerNicFront: [file]
sellerNicBack: [file]
```

**Response:**
```json
{
  "success": true,
  "message": "Seller info change submitted for admin review",
  "data": {
    "sellerInfoStatus": "PENDING_REVIEW",
    "sellerInfoReviewInfo": {
      "status": "PENDING",
      "submittedAt": "2025-02-01T10:00:00.000Z",
      "pendingFullName": "John Michael Doe",
      "originalFullName": "John Doe"
    }
  }
}
```

---

## Seller WhatsApp Number Change (LOCAL_SELLER Only)

### WhatsApp Change Flow

The WhatsApp number change requires **choosing ONE verification method**:

**Option A: Mobile Verification Route** (2 steps)
1. **Mobile Verification** - Verify via registered mobile number OTP ✅
2. **New WhatsApp Verification** - Verify new WhatsApp number via OTP ✅

**Option B: Email Verification Route** (2 steps)
1. **Email Verification** - Verify via registered email OTP ✅
2. **New WhatsApp Verification** - Verify new WhatsApp number via OTP ✅

**Authorization Window**: After completing mobile **OR** email verification, you have **10 minutes** to provide and verify the new WhatsApp number.

⚠️ **Security Notes**:
- Seller chooses **either** mobile OR email verification (not both)
- New WhatsApp number must be unique (not used by any seller or buyer)
- The authorization expires after 10 minutes of inactivity

💡 **Cancel Endpoint**: The cancel endpoint is optional since the authorization window automatically expires after 10 minutes. However, it's available if you want to immediately clear a pending change request without waiting for expiration

---

### Step 1: Send Mobile OTP

**POST** `/partners/ecommerce/account/seller-info/whatsapp/change/mobile/send-otp`

Send OTP to your registered mobile number to begin WhatsApp change process.

**Request:** No body required

**Response:**
```json
{
  "message": "OTP sent successfully",
  "expiresAt": "2025-02-06T14:35:00.000Z",
  "resendCooldown": 60
}
```

> If OTP was already sent within the cooldown window: `"message": "OTP has already been sent recently"` and `resendCooldown` will be the actual remaining seconds.

**Error Responses:**
- `400 Bad Request` - Mobile number not verified

---

### Step 2 (Option A): Verify Mobile OTP

**POST** `/partners/ecommerce/account/seller-info/whatsapp/change/mobile/verify-otp`

Verify the OTP sent to your mobile number. **This grants a 10-minute authorization window.**

**Request:**
```json
{
  "code": "123456"
}
```

**Response:**
```json
{
  "message": "Mobile verified successfully",
  "expiresAt": "2025-02-06T14:45:00.000Z"
}
```

**Error Responses:**
- `400 Bad Request` - Invalid or expired OTP code

**After this step, skip to Step 5 to provide new WhatsApp number.**

---

### Step 3 (Option B): Send Email OTP

**POST** `/partners/ecommerce/account/seller-info/whatsapp/change/email/send-otp`

Send OTP to your registered email (alternative to mobile verification).

**Request:** No body required

**Response:**
```json
{
  "message": "OTP sent successfully",
  "expiresAt": "2025-02-06T14:40:00.000Z",
  "resendCooldown": 60
}
```

> If OTP was already sent within the cooldown window: `"message": "OTP has already been sent recently"` and `resendCooldown` will be the actual remaining seconds.

**Error Responses:**
- `400 Bad Request` - Email not verified

---

### Step 4 (Option B): Verify Email OTP

**POST** `/partners/ecommerce/account/seller-info/whatsapp/change/email/verify-otp`

Verify the OTP sent to your email. **This grants a 10-minute authorization window.**

**Request:**
```json
{
  "code": "654321"
}
```

**Response:**
```json
{
  "message": "Email verified successfully",
  "expiresAt": "2025-02-06T14:50:00.000Z"
}
```

**Error Responses:**
- `400 Bad Request` - Invalid or expired OTP code

**After this step, proceed to Step 5 to provide new WhatsApp number.**

---

### Step 5: Send OTP to New WhatsApp

**POST** `/partners/ecommerce/account/seller-info/whatsapp/change/new/send-otp`

Provide your new WhatsApp number and receive OTP (must be within authorization window).

**Request:**
```json
{
  "newWhatsapp": "771234567"
}
```

**Validation Rules:**
- Must start with `7`
- Must be exactly 9 digits
- Must not be your current WhatsApp number
- Must not be registered by any other seller or buyer

**Response:**
```json
{
  "message": "OTP sent successfully",
  "expiresAt": "2025-02-06T14:55:00.000Z",
  "resendCooldown": 60
}
```

> If OTP was already sent within the cooldown window: `"message": "OTP has already been sent recently"` and `resendCooldown` will be the actual remaining seconds.

**Error Responses:**
- `400 Bad Request` - Authorization expired, invalid format, or same as current
- `409 Conflict` - WhatsApp number already registered

---

### Step 6: Verify New WhatsApp OTP

**POST** `/partners/ecommerce/account/seller-info/whatsapp/change/new/verify-otp`

Verify the OTP sent to your new WhatsApp number to complete the change.

**Request:**
```json
{
  "code": "789012"
}
```

**Response:**
```json
{
  "message": "WhatsApp number updated successfully",
  "newWhatsapp": "771234567"
}
```

**Error Responses:**
- `400 Bad Request` - Invalid/expired OTP or authorization expired
- `409 Conflict` - WhatsApp number no longer available

---

### Cancel WhatsApp Change

**POST** `/partners/ecommerce/account/seller-info/whatsapp/change/cancel`

Cancel a pending WhatsApp change request.

**Request:** No body required

**Response:**
```json
{
  "message": "WhatsApp change request cancelled"
}
```

---

### Complete Flow Examples

**Option A: Mobile Verification Route**

```bash
# Step 1: Send mobile OTP
curl -X POST http://localhost:3000/partners/ecommerce/account/seller-info/whatsapp/change/mobile/send-otp \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"

# Step 2: Verify mobile OTP (grants 10-minute authorization window)
curl -X POST http://localhost:3000/partners/ecommerce/account/seller-info/whatsapp/change/mobile/verify-otp \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"code": "123456"}'

# Step 5: Request new WhatsApp (within 10 minutes)
curl -X POST http://localhost:3000/partners/ecommerce/account/seller-info/whatsapp/change/new/send-otp \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"newWhatsapp": "771234567"}'

# Step 6: Verify new WhatsApp OTP to complete change
curl -X POST http://localhost:3000/partners/ecommerce/account/seller-info/whatsapp/change/new/verify-otp \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"code": "789012"}'
```

**Option B: Email Verification Route**

```bash
# Step 3: Send email OTP
curl -X POST http://localhost:3000/partners/ecommerce/account/seller-info/whatsapp/change/email/send-otp \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"

# Step 4: Verify email OTP (grants 10-minute authorization window)
curl -X POST http://localhost:3000/partners/ecommerce/account/seller-info/whatsapp/change/email/verify-otp \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"code": "654321"}'

# Step 5: Request new WhatsApp (within 10 minutes)
curl -X POST http://localhost:3000/partners/ecommerce/account/seller-info/whatsapp/change/new/send-otp \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"newWhatsapp": "771234567"}'

# Step 6: Verify new WhatsApp OTP to complete change
curl -X POST http://localhost:3000/partners/ecommerce/account/seller-info/whatsapp/change/new/verify-otp \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"code": "789012"}'
```

---

## Company Info Management (COMPANY Only)

### Get Company Info

**GET** `/partners/ecommerce/account/company-info`

Get current company info with pending change status.

**Response:**
```json
{
  "success": true,
  "data": {
    "id": "cm4def456",
    "partnerId": "PP-LK-EC-DEF456",
    "storeId": "PTS-LK-EC-DEF456",
    "legalName": "ABC Company Limited",
    "legalForm": "Private Limited",
    "businessRegistrationNumber": "PV12345",
    "businessRegistrationCertUrl": "https://s3.../cert.pdf",
    "companyInfoStatus": "ACTIVE",
    "companyInfoLastUpdatedAt": "2025-01-20T08:00:00.000Z",
    "companyInfoCanUpdateAfter": "2025-01-21T08:00:00.000Z",
    "canUpdateCompanyInfo": true
  }
}
```

### Update Company Info

**POST** `/partners/ecommerce/account/company-info/update`

Submit company info change for admin review. 24-hour restriction applies.

**Request (multipart/form-data):**
```
legalName: "ABC International Limited"
legalForm: "Private Limited"
businessRegistrationNumber: "PV12345-NEW"
businessRegistrationCert: [file]
```

**Response:**
```json
{
  "success": true,
  "message": "Company info change submitted for admin review",
  "data": {
    "companyInfoStatus": "PENDING_REVIEW",
    "companyInfoReviewInfo": {
      "status": "PENDING",
      "submittedAt": "2025-02-01T10:00:00.000Z",
      "pendingLegalName": "ABC International Limited",
      "originalLegalName": "ABC Company Limited"
    }
  }
}
```

---

## Company WhatsApp Number Change (COMPANY Only)

### WhatsApp Change Flow

The business WhatsApp number change requires **choosing ONE verification method**:

**Option A: Mobile Verification Route** (2 steps)
1. **Mobile Verification** - Verify via registered mobile number OTP ✅
2. **New Business WhatsApp Verification** - Verify new business WhatsApp number via OTP ✅

**Option B: Email Verification Route** (2 steps)
1. **Email Verification** - Verify via registered email OTP ✅
2. **New Business WhatsApp Verification** - Verify new business WhatsApp number via OTP ✅

**Authorization Window**: After completing mobile **OR** email verification, you have **10 minutes** to provide and verify the new business WhatsApp number.

⚠️ **Security Notes**:
- Seller chooses **either** mobile OR email verification (not both)
- New WhatsApp number must be unique (not used by any seller or buyer)
- The authorization expires after 10 minutes of inactivity

💡 **Cancel Endpoint**: The cancel endpoint is optional since the authorization window automatically expires after 10 minutes. However, it's available if you want to immediately clear a pending change request without waiting for expiration

---

### Step 1: Send Mobile OTP

**POST** `/partners/ecommerce/account/company-info/whatsapp/change/mobile/send-otp`

Send OTP to your registered mobile number to begin business WhatsApp change process.

**Request:** No body required

**Response:**
```json
{
  "message": "OTP sent successfully",
  "expiresAt": "2025-02-06T14:35:00.000Z",
  "resendCooldown": 60
}
```

> If OTP was already sent within the cooldown window: `"message": "OTP has already been sent recently"` and `resendCooldown` will be the actual remaining seconds.

**Error Responses:**
- `400 Bad Request` - Mobile number not verified

---

### Step 2 (Option A): Verify Mobile OTP

**POST** `/partners/ecommerce/account/company-info/whatsapp/change/mobile/verify-otp`

Verify the OTP sent to your mobile number. **This grants a 10-minute authorization window.**

**Request:**
```json
{
  "code": "123456"
}
```

**Response:**
```json
{
  "message": "Mobile verified successfully",
  "expiresAt": "2025-02-06T14:45:00.000Z"
}
```

**Error Responses:**
- `400 Bad Request` - Invalid or expired OTP code

**After this step, skip to Step 5 to provide new WhatsApp number.**

---

### Step 3 (Option B): Send Email OTP

**POST** `/partners/ecommerce/account/company-info/whatsapp/change/email/send-otp`

Send OTP to your registered email (alternative to mobile verification).

**Request:** No body required

**Response:**
```json
{
  "message": "OTP sent successfully",
  "expiresAt": "2025-02-06T14:40:00.000Z",
  "resendCooldown": 60
}
```

> If OTP was already sent within the cooldown window: `"message": "OTP has already been sent recently"` and `resendCooldown` will be the actual remaining seconds.

**Error Responses:**
- `400 Bad Request` - Email not verified

---

### Step 4 (Option B): Verify Email OTP

**POST** `/partners/ecommerce/account/company-info/whatsapp/change/email/verify-otp`

Verify the OTP sent to your email. **This grants a 10-minute authorization window.**

**Request:**
```json
{
  "code": "654321"
}
```

**Response:**
```json
{
  "message": "Email verified successfully",
  "expiresAt": "2025-02-06T14:50:00.000Z"
}
```

**Error Responses:**
- `400 Bad Request` - Invalid or expired OTP code

**After this step, proceed to Step 5 to provide new WhatsApp number.**

---

### Step 5: Send OTP to New Business WhatsApp

**POST** `/partners/ecommerce/account/company-info/whatsapp/change/new/send-otp`

Provide your new business WhatsApp number and receive OTP (must be within authorization window).

**Request:**
```json
{
  "newWhatsapp": "771234567"
}
```

**Validation Rules:**
- Must start with `7`
- Must be exactly 9 digits
- Must not be your current business WhatsApp number
- Must not be registered by any other seller or buyer

**Response:**
```json
{
  "message": "OTP sent successfully",
  "expiresAt": "2025-02-06T14:55:00.000Z",
  "resendCooldown": 60
}
```

> If OTP was already sent within the cooldown window: `"message": "OTP has already been sent recently"` and `resendCooldown` will be the actual remaining seconds.

**Error Responses:**
- `400 Bad Request` - Authorization expired, invalid format, or same as current
- `409 Conflict` - WhatsApp number already registered

---

### Step 6: Verify New Business WhatsApp OTP

**POST** `/partners/ecommerce/account/company-info/whatsapp/change/new/verify-otp`

Verify the OTP sent to your new business WhatsApp number to complete the change.

**Request:**
```json
{
  "code": "789012"
}
```

**Response:**
```json
{
  "message": "WhatsApp number updated successfully",
  "newWhatsapp": "771234567"
}
```

**Error Responses:**
- `400 Bad Request` - Invalid/expired OTP or authorization expired
- `409 Conflict` - WhatsApp number no longer available

---

### Cancel Business WhatsApp Change

**POST** `/partners/ecommerce/account/company-info/whatsapp/change/cancel`

Cancel a pending business WhatsApp change request.

**Request:** No body required

**Response:**
```json
{
  "message": "WhatsApp change request cancelled"
}
```

---

### Complete Flow Examples

**Option A: Mobile Verification Route**

```bash
# Step 1: Send mobile OTP
curl -X POST http://localhost:3000/partners/ecommerce/account/company-info/whatsapp/change/mobile/send-otp \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"

# Step 2: Verify mobile OTP (grants 10-minute authorization window)
curl -X POST http://localhost:3000/partners/ecommerce/account/company-info/whatsapp/change/mobile/verify-otp \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"code": "123456"}'

# Step 5: Request new business WhatsApp (within 10 minutes)
curl -X POST http://localhost:3000/partners/ecommerce/account/company-info/whatsapp/change/new/send-otp \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"newWhatsapp": "771234567"}'

# Step 6: Verify new business WhatsApp OTP to complete change
curl -X POST http://localhost:3000/partners/ecommerce/account/company-info/whatsapp/change/new/verify-otp \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"code": "789012"}'
```

**Option B: Email Verification Route**

```bash
# Step 3: Send email OTP
curl -X POST http://localhost:3000/partners/ecommerce/account/company-info/whatsapp/change/email/send-otp \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"

# Step 4: Verify email OTP (grants 10-minute authorization window)
curl -X POST http://localhost:3000/partners/ecommerce/account/company-info/whatsapp/change/email/verify-otp \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"code": "654321"}'

# Step 5: Request new business WhatsApp (within 10 minutes)
curl -X POST http://localhost:3000/partners/ecommerce/account/company-info/whatsapp/change/new/send-otp \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"newWhatsapp": "771234567"}'

# Step 6: Verify new business WhatsApp OTP to complete change
curl -X POST http://localhost:3000/partners/ecommerce/account/company-info/whatsapp/change/new/verify-otp \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"code": "789012"}'
```

---

## Person in Charge Management (COMPANY Only)

### Get Person in Charge

**GET** `/partners/ecommerce/account/person-in-charge`

Get current PIC info with pending change status.

**Response:**
```json
{
  "success": true,
  "data": {
    "id": "cm4ghi789",
    "partnerId": "PP-LK-EC-GHI789",
    "storeId": "PTS-LK-EC-GHI789",
    "picFullName": "Jane Smith",
    "picIdType": "NIC",
    "picNicNumber": "198512345678",
    "picNicFrontUrl": "https://s3.../pic-nic-front.jpg",
    "picNicBackUrl": "https://s3.../pic-nic-back.jpg",
    "picPassportUrl": null,
    "picStatus": "ACTIVE",
    "picLastUpdatedAt": "2025-01-18T08:00:00.000Z",
    "picCanUpdateAfter": "2025-01-19T08:00:00.000Z",
    "canUpdatePic": true
  }
}
```

### Update Person in Charge

**POST** `/partners/ecommerce/account/person-in-charge/update`

Submit PIC change for admin review. 24-hour restriction applies.

**Request (multipart/form-data):**
```
picFullName: "Jane Elizabeth Smith"
picIdType: "NIC"
picNicNumber: "198512345678"
picNicFront: [file]
picNicBack: [file]
```

---

## Business Type Management

**⚠️ IMPORTANT:** Only `LOCAL_SELLER → COMPANY` is allowed (not vice versa). Changing business type is a 3-step process: identity verification → WhatsApp verification → final submission.

---

### Get Business Type

**GET** `/partners/ecommerce/account/business-type`

Get current business type with pending change status.

**Response:**
```json
{
  "success": true,
  "data": {
    "id": "cm4jkl012",
    "partnerId": "PP-LK-EC-JKL012",
    "storeId": "PTS-LK-EC-JKL012",
    "businessType": "LOCAL_SELLER",
    "businessTypeStatus": "ACTIVE",
    "businessTypeLastUpdatedAt": null,
    "businessTypeCanUpdateAfter": null,
    "canUpdateBusinessType": true
  }
}
```

**`businessTypeStatus` values:**
| Value | Meaning |
|---|---|
| `ACTIVE` | No pending change; seller can initiate a change |
| `PENDING_REVIEW` | Change submitted, awaiting admin approval |
| `REJECTED` | Admin rejected; WhatsApp shown as locked; seller can resubmit for 48 hours before auto-revert |

When `businessTypeStatus` is `PENDING_REVIEW` or `REJECTED`, the response includes `businessTypeReviewInfo`:

```json
{
  "businessTypeReviewInfo": {
    "status": "PENDING",
    "submittedAt": "2025-02-01T10:00:00.000Z",
    "currentBusinessType": "COMPANY",
    "pendingBusinessType": "COMPANY",
    "pendingWhatsappNumber": "771234567",
    "rejectedAt": null,
    "reasons": [],
    "customReason": null,
    "autoRevertAt": null,
    "hoursRemaining": null,
    "canResubmit": false
  }
}
```

> `pendingWhatsappNumber` is the new business WhatsApp submitted as part of this upgrade. It is shown (read-only / locked) during `PENDING_REVIEW` and the 48-hour `REJECTED` window. It is never editable during this period.

---

### Step 1a — Send Mobile OTP (Identity Verification)

**POST** `/partners/ecommerce/account/business-type/change/verify/send-mobile-otp`

Sends an OTP to the seller's registered mobile number. This must be the first step before any business type change.

**Precondition checks (before OTP is issued):**
- Seller must currently be `LOCAL_SELLER`
- No `PENDING` change already in progress
- 24-hour cooldown not active

**Response:**
```json
{
  "message": "OTP sent successfully",
  "expiresAt": "2025-02-01T10:05:00.000Z",
  "resendCooldown": 60
}
```

> If OTP was already sent within the cooldown window: `"message": "OTP has already been sent recently"` and `resendCooldown` will be the actual remaining seconds.

---

### Step 1b — Verify Mobile OTP

**POST** `/partners/ecommerce/account/business-type/change/verify/verify-mobile-otp`

**Request (JSON):**
```json
{ "code": "123456" }
```

**Response:**
```json
{
  "message": "Mobile verified successfully",
  "expiresAt": "2025-02-01T10:15:00.000Z"
}
```

> Grants a **10-minute authorization window** to proceed with WhatsApp verification.

---

### Step 1a (alt) — Send Email OTP (Identity Verification)

**POST** `/partners/ecommerce/account/business-type/change/verify/send-email-otp`

Alternative to mobile OTP. Sends an OTP to the seller's registered email.

**Response:** Same shape as send-mobile-otp (`message`, `expiresAt`, `resendCooldown`).

---

### Step 1b (alt) — Verify Email OTP

**POST** `/partners/ecommerce/account/business-type/change/verify/verify-email-otp`

**Request (JSON):**
```json
{ "code": "654321" }
```

**Response:**
```json
{
  "message": "Email verified successfully",
  "expiresAt": "2025-02-01T10:15:00.000Z"
}
```

---

### Step 2a — Request WhatsApp OTP

**POST** `/partners/ecommerce/account/business-type/change/verify/request-whatsapp-otp`

Sends an OTP to the **new business WhatsApp number**. Must be called within the 10-minute authorization window from step 1.

**Request (JSON):**
```json
{ "whatsappNumber": "771234567" }
```

> Format: 9 digits starting with `7` (Sri Lanka mobile, without country code)

**Validations:**
- Must be within authorization window
- Number must be globally unique (not used by any seller or buyer)

**Response:**
```json
{
  "message": "OTP sent successfully",
  "expiresAt": "2025-02-01T10:12:00.000Z",
  "resendCooldown": 60
}
```

> If OTP was already sent within the cooldown window: `"message": "OTP has already been sent recently"` and `resendCooldown` will be the actual remaining seconds.

---

### Step 2b — Verify WhatsApp OTP

**POST** `/partners/ecommerce/account/business-type/change/verify/verify-whatsapp-otp`

**Request (JSON):**
```json
{
  "whatsappNumber": "771234567",
  "code": "789012"
}
```

> `whatsappNumber` must be included — same number the OTP was sent to in step 2a.

**Response:**
```json
{
  "message": "WhatsApp number verified successfully",
  "whatsappNumber": "771234567"
}
```

> After this step, a `verified=true` OTP record exists in the DB for this number. Nothing is stored on `businessDetails` yet — the number is only persisted when the final submission (step 3) is accepted.

---

### Step 3 — Submit Business Type Change

**POST** `/partners/ecommerce/account/business-type/change`

Submit the business type change with company details and document uploads.

**Prerequisites:**
- Identity OTP verified (step 1) — authorization window still valid
- WhatsApp OTP verified (step 2)

**Request (multipart/form-data):**

| Field | Type | Required | Notes |
|---|---|---|---|
| `businessType` | string | ✅ | Must be `"COMPANY"` |
| `legalName` | string | ✅ | Max 200 chars, unique |
| `legalForm` | string | ✅ | Max 100 chars |
| `businessRegistrationNumber` | string | ✅ | Max 50 chars, unique |
| `businessRegistrationCert` | file | ✅ | PDF/JPEG/PNG, max 10MB |
| `picFullName` | string | ✅ | Max 100 chars |
| `picIdType` | string | ✅ | `NIC` or `PASSPORT` |
| `picNicNumber` | string | if `picIdType=NIC` | 9+V/X or 12 digits |
| `picNicFront` | file | if `picIdType=NIC` | JPEG/PNG |
| `picNicBack` | file | if `picIdType=NIC` | JPEG/PNG |
| `picPassportNumber` | string | if `picIdType=PASSPORT` | Max 20 chars |
| `picPassport` | file | if `picIdType=PASSPORT` | JPEG/PNG |
| `businessWhatsappNumber` | string | ✅ | Must match the WhatsApp number verified in step 2 |

> `businessWhatsappNumber` must be submitted here and must exactly match the number that was OTP-verified in step 2. The server cross-checks it against `pendingBusinessTypeWhatsappNumber`. If they differ, the request is rejected with `400`.

**Example (cURL):**
```bash
curl -X POST http://localhost:3000/partners/ecommerce/account/business-type/change \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -F "businessType=COMPANY" \
  -F "legalName=ABC (Pvt) Ltd" \
  -F "legalForm=Private Company" \
  -F "businessRegistrationNumber=PV12345" \
  -F "businessRegistrationCert=@/path/to/certificate.pdf" \
  -F "picFullName=Jane Smith" \
  -F "picIdType=NIC" \
  -F "picNicNumber=198812345678" \
  -F "picNicFront=@/path/to/pic_nic_front.jpg" \
  -F "picNicBack=@/path/to/pic_nic_back.jpg" \
  -F "businessWhatsappNumber=771234567"
```

**Response:**
```json
{
  "success": true,
  "message": "Business type change submitted for admin review",
  "data": {
    "businessType": "COMPANY",
    "businessTypeStatus": "PENDING_REVIEW",
    "canUpdateBusinessType": false,
    "businessTypeReviewInfo": {
      "status": "PENDING",
      "submittedAt": "2025-02-01T10:00:00.000Z",
      "currentBusinessType": "COMPANY",
      "pendingBusinessType": "COMPANY",
      "pendingWhatsappNumber": "771234567"
    }
  }
}
```

---

### Business Type Change — Full Lifecycle

```
Step 1: POST .../verify/send-mobile-otp  (or send-email-otp)
Step 2: POST .../verify/verify-mobile-otp  (or verify-email-otp)
          → Grants 10-min auth window
Step 3: POST .../verify/request-whatsapp-otp  { whatsappNumber }
Step 4: POST .../verify/verify-whatsapp-otp  { code }
          → WhatsApp marked verified
Step 5: POST .../change  (multipart — company + PIC fields + files)
          → businessType immediately set to COMPANY (optimistic)
          → Status: PENDING_REVIEW

Admin reviews COMPANY_INFO + PIC fields (not WhatsApp):
  ✅ Both approved → businessType confirmed as COMPANY
                     sellerWhatsappNumber → null
                     businessWhatsappNumber → pendingBusinessTypeWhatsappNumber
                     24-hour cooldown applied

  ❌ Any rejected  → Status: REJECTED
                     pendingWhatsappNumber shown for 48 hours (locked)
                     Seller can resubmit during this window
                     After 48h → auto-revert to LOCAL_SELLER, all pending data cleared
```

**Notes:**
- During `PENDING_REVIEW` or `REJECTED` window: standalone seller/company WhatsApp change endpoints are **blocked**
- Admin does **not** review the WhatsApp number — it is self-verified by OTP
- 24-hour cooldown applies after each successful approval

---

## Bank Details Management

### Get Bank Details

**GET** `/partners/ecommerce/account/bank-details`

Get current bank details with pending change status.

**Response:**
```json
{
  "success": true,
  "data": {
    "id": "cm4mno345",
    "partnerId": "PP-LK-EC-MNO345",
    "storeId": "PTS-LK-EC-MNO345",
    "accountHolderName": "John Doe",
    "accountNumber": "1234567890",
    "bankId": "bank_001",
    "bankName": "Bank of Ceylon",
    "branchId": "branch_001",
    "branchName": "Colombo Main Branch",
    "bankStatementUrl": "https://s3.../statement.pdf",
    "bankDetailsStatus": "ACTIVE",
    "bankDetailsLastUpdatedAt": "2025-01-22T08:00:00.000Z",
    "bankDetailsCanUpdateAfter": "2025-01-23T08:00:00.000Z",
    "canUpdateBankDetails": true
  }
}
```

### Update Bank Details

**POST** `/partners/ecommerce/account/bank-details/update`

Submit bank details change for admin review. 24-hour restriction applies.

**Request (multipart/form-data):**
```
accountHolderName: "John Doe Holdings"
accountNumber: "0987654321"
bankId: "bank_002"
branchId: "branch_002"
bankStatement: [file]
```

**Response:**
```json
{
  "success": true,
  "message": "Bank details change submitted for admin review",
  "data": {
    "bankDetailsStatus": "PENDING_REVIEW",
    "bankDetailsReviewInfo": {
      "status": "PENDING",
      "submittedAt": "2025-02-01T10:00:00.000Z",
      "pendingAccountHolderName": "John Doe Holdings",
      "originalAccountHolderName": "John Doe",
      "pendingAccountNumber": "0987654321",
      "originalAccountNumber": "1234567890"
    }
  }
}
```

---

## Updated Store Name Endpoint

### Update Store Name (Now Requires Admin Approval)

**PATCH** `/partners/ecommerce/account/store/name`

Submit store name change for admin review. **180-day restriction** applies from last approval.

**Request:**
```json
{
  "storeName": "New Awesome Store Name"
}
```

**Response (Submitted for Review):**
```json
{
  "success": true,
  "message": "Store name change submitted for admin review",
  "data": {
    "storeName": "Current Store Name",
    "storeNameStatus": "PENDING_REVIEW",
    "storeNameReviewInfo": {
      "status": "PENDING",
      "submittedAt": "2025-02-01T10:00:00.000Z",
      "pendingName": "New Awesome Store Name",
      "originalName": "Current Store Name"
    }
  }
}
```

---

## Approval Workflow Explained

### How It Works

1. **Seller Submits Change**
   - Seller updates their information via the respective endpoint
   - Change goes to PENDING status
   - Current data remains unchanged
   - Seller can see pending status in GET endpoint

2. **Admin Reviews**
   - Admin views a list of all seller account updates that are pending review, grouped by seller. This allows admins to see all of a single seller's pending changes in one place.
   - Admin can approve or reject with reasons

   **Response (200 OK):**

   ```json
   {
     "success": true,
     "data": [
       {
         "sellerId": "seller_abc",
         "partnerId": "PP-LK-EC-ABC123",
         "sellerName": "John's Store",
         "changes": [
           {
             "id": "change_xyz123",
             "changeType": "STORE_NAME",
             "currentValue": "Old Store Name",
             "pendingValue": "My New Store Name",
             "submittedAt": "2025-02-03T10:00:00Z",
             "reviewStatus": "PENDING"
           },
           {
             "id": "change_xyz456",
             "changeType": "BANK_DETAILS",
             "submittedAt": "2025-02-03T11:30:00Z",
             "reviewStatus": "PENDING",
             "changes": {
               "accountHolderName": {
                 "current": "John Doe",
                 "new": "Johnathan Doe"
               }
             }
           }
         ]
       },
       {
         "sellerId": "seller_def",
         "partnerId": "PP-LK-EC-DEF456",
         "sellerName": "Jane's Wares",
         "changes": [
           {
             "id": "change_xyz124",
             "changeType": "BUSINESS_TYPE",
             "currentValue": "LOCAL_SELLER",
             "pendingValue": "COMPANY",
             "submittedAt": "2025-02-03T11:00:00Z",
             "reviewStatus": "PENDING"
           }
         ]
       }
     ]
   }
   ```

3. **If Approved**
   - Pending data → Current data
   - Time restriction timer starts (180 days or 24 hours)
   - Pending fields cleared
   - Seller can see updated data immediately

4. **If Rejected**
   - Current data unchanged
   - Seller has 48 hours to resubmit
   - After 48 hours, auto-revert clears pending data

### Status Values

- `ACTIVE` - No pending changes
- `PENDING_REVIEW` - Change submitted, waiting for admin
- `REJECTED` - Admin rejected, can resubmit within 48 hours

### Time Restrictions

| Field Type | Restriction | Starts From |
|-----------|-------------|-------------|
| Store Name | 180 days | Admin approval time |
| Company Info | 24 hours | Admin approval time |
| Person in Charge | 24 hours | Admin approval time |
| Seller Info | 24 hours | Admin approval time |
| Business Type | 24 hours | Admin approval time |
| Bank Details | 24 hours | Admin approval time |

### Business Type Change Restriction
- ✅ LOCAL_SELLER can change to COMPANY (one-way)
- ❌ COMPANY **cannot** change to LOCAL_SELLER
- Requires: identity OTP (mobile or email) → WhatsApp OTP → final submission
- During `PENDING_REVIEW` or 48-hour `REJECTED` window: standalone WhatsApp change is **blocked** for both seller and company WhatsApp endpoints
- WhatsApp is **not** reviewed by admin — it is self-verified by OTP before submission
- On full approval: `sellerWhatsappNumber` is cleared, `businessWhatsappNumber` is set to the verified number

---

## Changelog

### Version 2.1.0 (2026-04-10)
- **Business Type Change:** Now requires identity verification (mobile/email OTP) before proceeding
- **Business Type Change:** New business WhatsApp must be OTP-verified as part of the change flow
- **Business Type Change:** Added 4 new verification endpoints under `.../change/verify/...`
- **Business Type Change:** `pendingWhatsappNumber` now surfaced in `businessTypeReviewInfo` (locked during PENDING/REJECTED)
- **Business Type Change:** On admin approval, `sellerWhatsappNumber` → null, `businessWhatsappNumber` set to verified number
- **WhatsApp Change:** Blocked during active business type change review or 48-hour rejection window

### Version 2.0.0 (2025-02-02)
- **BREAKING:** Store name updates now require admin approval
- Added seller info update endpoints (LOCAL_SELLER)
- Added company info update endpoints (COMPANY)
- Added person in charge update endpoints (COMPANY)
- Added business type change endpoints (one-way: LOCAL_SELLER → COMPANY)
- Added bank details update endpoints
- Implemented 24-hour and 180-day time restrictions
- Implemented 48-hour resubmission window after rejection
- Added auto-revert mechanism for expired rejections
- All account updates now require admin approval

---