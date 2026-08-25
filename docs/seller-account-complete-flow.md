# Seller Account Management & Admin Approval System - Complete Flow

## Overview

The seller account management system allows sellers to update their information after registration, with different approval workflows based on the type of update.

---

## System Architecture

### Update Categories

| Category | Requires Admin Approval? | Time Restriction | Auto-Revert on Rejection |
|----------|-------------------------|------------------|-------------------------|
| **Store Name** | ✅ Yes | 180 days | ✅ Yes (48 hours) |
| **Seller Info** (LOCAL_SELLER) | ✅ Yes | 24 hours | ✅ Yes (48 hours) |
| **Company Info** (COMPANY) | ✅ Yes | 24 hours | ✅ Yes (48 hours) |
| **Person in Charge** (COMPANY) | ✅ Yes | 24 hours | ✅ Yes (48 hours) |
| **Business Type** (LOCAL_SELLER→COMPANY) | ✅ Yes | 24 hours | ✅ Yes (48 hours) |
| **Bank Details** | ✅ Yes | 24 hours | ✅ Yes (48 hours) |
| **Address Details** | ❌ No (Immediate) | None | N/A |
| **Store Categories** | ❌ No (Immediate) | None | N/A |
| **Store Logo/Banner** | ❌ No (Immediate) | None | N/A |
| **Holiday Mode** | ❌ No (Immediate) | None | N/A |

---

## Seller Flow - Updates Requiring Admin Approval

### 1. Seller Submits Update

**Endpoints:**
- POST `/partners/ecommerce/account/store/name` (Store name)
- POST `/partners/ecommerce/account/seller-info/update` (Seller info)
- POST `/partners/ecommerce/account/company-info/update` (Company info)
- POST `/partners/ecommerce/account/person-in-charge/update` (PIC)
- POST `/partners/ecommerce/account/business-type/change` (Business type)
- POST `/partners/ecommerce/account/bank-details/update` (Bank details)

**What Happens:**

```
┌─────────────────────────────────────────────────────────────┐
│ 1. Seller submits update request                           │
│    - System checks time restriction                         │
│    - Store name: Must wait 180 days from last approved     │
│    - Others: Must wait 24 hours from last approved         │
└─────────────────────────────────────────────────────────────┘
                            ↓
┌─────────────────────────────────────────────────────────────┐
│ 2. System validates the request                            │
│    - Check if time restriction allows update                │
│    - Check if there's already a pending change              │
│    - Validate all required fields                           │
└─────────────────────────────────────────────────────────────┘
                            ↓
┌─────────────────────────────────────────────────────────────┐
│ 3. Store as PENDING (not applied to active data yet)       │
│    Database:                                                 │
│    - pendingStoreName = "New Store Name"                    │
│    - pendingStoreNameReviewStatus = PENDING                 │
│    - pendingStoreNameSubmittedAt = now()                    │
│    - Keep original storeName unchanged                      │
└─────────────────────────────────────────────────────────────┘
                            ↓
┌─────────────────────────────────────────────────────────────┐
│ 4. Return response to seller                                │
│    {                                                         │
│      "success": true,                                        │
│      "message": "Changes submitted for admin review"        │
│    }                                                         │
└─────────────────────────────────────────────────────────────┘
```

**Example - Store Name Change:**

```typescript
// Seller submits
POST /partners/ecommerce/account/store/name
{
  "storeName": "My New Store Name"
}

// Database State:
Store {
  storeName: "Old Store Name",              // ← Still active
  storeNameStatus: ACTIVE,
  storeNameCanUpdateAfter: "2025-01-15",

  pendingStoreName: "My New Store Name",    // ← Pending change
  pendingStoreNameReviewStatus: PENDING,
  pendingStoreNameSubmittedAt: "2025-02-03T10:00:00Z"
}
```

### 2. Seller Views Their Update Status

**Endpoints:**
- GET `/partners/ecommerce/account/store`
- GET `/partners/ecommerce/account/seller-info`
- GET `/partners/ecommerce/account/company-info`
- GET `/partners/ecommerce/account/person-in-charge`
- GET `/partners/ecommerce/account/business-type`
- GET `/partners/ecommerce/account/bank-details`
- GET `/partners/ecommerce/account/business-details` (Combined)

**Response when PENDING:**

```json
{
  "success": true,
  "data": {
    "storeName": "Old Store Name",           // Current active name
    "storeNameStatus": "PENDING_REVIEW",     // Status indicator
    "canUpdateStoreName": false,              // Cannot submit another change

    "storeNameReviewInfo": {
      "status": "PENDING",
      "submittedAt": "2025-02-03T10:00:00Z",
      "pendingStoreName": "My New Store Name",  // What they submitted
      "originalStoreName": "Old Store Name"     // Original value
    }
  }
}
```

**Response when REJECTED:**

```json
{
  "success": true,
  "data": {
    "storeName": "Old Store Name",
    "storeNameStatus": "REJECTED",
    "canUpdateStoreName": false,

    "storeNameReviewInfo": {
      "status": "REJECTED",
      "submittedAt": "2025-02-03T10:00:00Z",
      "rejectedAt": "2025-02-03T14:00:00Z",
      "reasons": ["INAPPROPRIATE_CONTENT", "MISLEADING_INFORMATION"],
      "customReason": "Store name contains banned words",
      "autoRevertAt": "2025-02-05T14:00:00Z",    // 48 hours from rejection
      "hoursRemaining": 46,
      "canResubmit": true                         // Can fix and resubmit within 48h
    }
  }
}
```

### 3. Seller Resubmits After Rejection

If admin rejects the change, seller has **48 hours** to fix and resubmit.

```
┌─────────────────────────────────────────────────────────────┐
│ Admin rejects at 14:00                                      │
│ Seller has until 14:00 + 48 hours to resubmit              │
└─────────────────────────────────────────────────────────────┘
                            ↓
┌─────────────────────────────────────────────────────────────┐
│ Seller fixes issues and resubmits                          │
│ - Same endpoint, new data                                   │
│ - Overwrites rejected pending data                          │
│ - Status changes back to PENDING                            │
└─────────────────────────────────────────────────────────────┘
                            ↓
┌─────────────────────────────────────────────────────────────┐
│ If 48 hours pass without resubmission:                     │
│ - Auto-revert cron job runs (daily at 3 AM)                │
│ - Clears all pending fields                                 │
│ - Status returns to ACTIVE                                  │
│ - Seller can submit new change (respecting time restriction)│
└─────────────────────────────────────────────────────────────┘
```

---

## Admin Flow - Review Pending Changes

### 1. Admin Views All Pending Changes

**Endpoint:**
```
GET /admin/seller-account-changes/pending-changes
```

**Response:**

```json
{
  "success": true,
  "data": [
    {
      "id": "change_xyz123",
      "changeType": "STORE_NAME",
      "sellerId": "seller_abc",
      "partnerId": "PP-LK-EC-ABC123",
      "storeName": "Old Store Name",

      "currentValue": "Old Store Name",
      "pendingValue": "My New Store Name",

      "submittedAt": "2025-02-03T10:00:00Z",
      "reviewStatus": "PENDING"
    },
    {
      "id": "change_xyz124",
      "changeType": "BUSINESS_TYPE",
      "sellerId": "seller_def",
      "partnerId": "PP-LK-EC-DEF456",

      "currentValue": "LOCAL_SELLER",
      "pendingValue": "COMPANY",
      "pendingCompanyInfo": {
        "legalName": "ABC Company Ltd",
        "businessRegistrationNumber": "PV12345"
      },
      "pendingPicInfo": {
        "picFullName": "John Doe",
        "picIdType": "NIC"
      },

      "submittedAt": "2025-02-03T11:00:00Z",
      "reviewStatus": "PENDING"
    }
  ]
}
```

### 2. Admin Approves Change

**Endpoint:**
```
POST /admin/seller-account-changes/:changeId/approve
```

**What Happens:**

```
┌─────────────────────────────────────────────────────────────┐
│ 1. Admin clicks "Approve" for change_xyz123                │
└─────────────────────────────────────────────────────────────┘
                            ↓
┌─────────────────────────────────────────────────────────────┐
│ 2. System moves pending data to active fields               │
│    Before:                                                   │
│      storeName = "Old Store Name"                           │
│      pendingStoreName = "My New Store Name"                 │
│                                                              │
│    After:                                                    │
│      storeName = "My New Store Name"        ← Applied!      │
│      pendingStoreName = null                ← Cleared       │
└─────────────────────────────────────────────────────────────┘
                            ↓
┌─────────────────────────────────────────────────────────────┐
│ 3. Update time restriction fields                           │
│    storeNameLastUpdatedAt = now()                           │
│    storeNameCanUpdateAfter = now() + 180 days               │
│                                                              │
│    For other fields (24-hour restriction):                  │
│    sellerInfoCanUpdateAfter = now() + 24 hours              │
└─────────────────────────────────────────────────────────────┘
                            ↓
┌─────────────────────────────────────────────────────────────┐
│ 4. Clear all pending review fields                          │
│    pendingStoreNameReviewStatus = null                      │
│    pendingStoreNameSubmittedAt = null                       │
│    pendingStoreNameReviewReasons = []                       │
│    pendingStoreNameAutoRevertAt = null                      │
└─────────────────────────────────────────────────────────────┘
                            ↓
┌─────────────────────────────────────────────────────────────┐
│ 5. Special handling for business type changes               │
│    If changing LOCAL_SELLER → COMPANY:                      │
│    - Apply company info (legalName, registration, etc.)     │
│    - Apply PIC info (picFullName, picIdType, etc.)          │
│    - Transfer WhatsApp: sellerWhatsapp → businessWhatsapp   │
│    - Set businessType = COMPANY                             │
└─────────────────────────────────────────────────────────────┘
```

**Example Response:**

```json
{
  "success": true,
  "message": "Store name change approved successfully",
  "data": {
    "storeName": "My New Store Name",              // ← Updated!
    "storeNameStatus": "ACTIVE",
    "storeNameLastUpdatedAt": "2025-02-03T14:30:00Z",
    "storeNameCanUpdateAfter": "2025-08-02T14:30:00Z",  // 180 days later
    "canUpdateStoreName": false
  }
}
```

### 3. Admin Rejects Change

**Endpoint:**
```
POST /admin/seller-account-changes/:changeId/reject

Body:
{
  "reasons": ["INAPPROPRIATE_CONTENT", "MISLEADING_INFORMATION"],
  "customReason": "Store name contains banned words"
}
```

**What Happens:**

```
┌─────────────────────────────────────────────────────────────┐
│ 1. Admin clicks "Reject" with reasons                       │
└─────────────────────────────────────────────────────────────┘
                            ↓
┌─────────────────────────────────────────────────────────────┐
│ 2. Keep pending data, mark as REJECTED                      │
│    pendingStoreName = "My New Store Name"    ← Still stored │
│    pendingStoreNameReviewStatus = REJECTED                  │
│    pendingStoreNameReviewReasons = [...]                    │
│    pendingStoreNameCustomReason = "..."                     │
│    pendingStoreNameReviewedAt = now()                       │
│    pendingStoreNameAutoRevertAt = now() + 48 hours          │
└─────────────────────────────────────────────────────────────┘
                            ↓
┌─────────────────────────────────────────────────────────────┐
│ 3. Original data stays active                               │
│    storeName = "Old Store Name"              ← Unchanged    │
└─────────────────────────────────────────────────────────────┘
                            ↓
┌─────────────────────────────────────────────────────────────┐
│ 4. Seller can now:                                          │
│    - View rejection reasons via GET endpoint                │
│    - Fix issues and resubmit within 48 hours               │
│    - If 48 hours pass, pending data auto-clears            │
└─────────────────────────────────────────────────────────────┘
```

---

## Seller Flow - Immediate Updates (No Admin Approval)

### Address Details, Categories, Media, Holiday Mode

**Endpoints:**
- POST `/partners/ecommerce/account/address-details/update`
- PATCH `/partners/ecommerce/account/store/categories`
- POST `/partners/ecommerce/account/store/logo`
- POST `/partners/ecommerce/account/store/banner`
- POST `/partners/ecommerce/account/store/holiday-mode/activate`
- POST `/partners/ecommerce/account/store/holiday-mode/deactivate`

**What Happens:**

```
┌─────────────────────────────────────────────────────────────┐
│ 1. Seller submits update                                    │
└─────────────────────────────────────────────────────────────┘
                            ↓
┌─────────────────────────────────────────────────────────────┐
│ 2. System validates request                                 │
└─────────────────────────────────────────────────────────────┘
                            ↓
┌─────────────────────────────────────────────────────────────┐
│ 3. Apply changes IMMEDIATELY to active data                │
│    - No pending fields                                       │
│    - No admin review                                         │
│    - No time restrictions                                    │
└─────────────────────────────────────────────────────────────┘
                            ↓
┌─────────────────────────────────────────────────────────────┐
│ 4. Return success response                                  │
│    {                                                         │
│      "success": true,                                        │
│      "message": "Updated successfully",                     │
│      "data": { ... }                                        │
│    }                                                         │
└─────────────────────────────────────────────────────────────┘
```

**Example - Address Update:**

```typescript
// Seller submits (coordinates from map pinpoint)
POST /partners/ecommerce/account/address-details/update
{
  "businessContactName": "New Contact",
  "businessAddressLine1": "New Address",
  "businessLatitude": 6.927079,
  "businessLongitude": 80.778916,
  // warehouse / return fields...
}

// Database - Applied IMMEDIATELY:
SellerAddressDetails {
  businessContactName: "New Contact",      // ← Updated instantly
  businessAddressLine1: "New Address",     // ← Updated instantly
  businessLatitude: 6.927079,             // ← Updated instantly
  businessLongitude: 80.778916,           // ← Updated instantly
  updatedAt: "2025-02-03T10:00:00Z"
}
```

---

## Combined Business Details Endpoint

**Endpoint:**
```
GET /partners/ecommerce/account/business-details
```

**Purpose:** Get ALL business information in ONE API call

**For LOCAL_SELLER:**

```json
{
  "success": true,
  "data": {
    "businessType": {
      "businessType": "LOCAL_SELLER",
      "businessTypeStatus": "ACTIVE",
      "canUpdateBusinessType": true
    },
    "sellerInfo": {
      "sellerFullName": "John Doe",
      "sellerIdType": "NIC",
      "sellerInfoStatus": "PENDING_REVIEW",     // Shows if under review
      "canUpdateSellerInfo": false,
      "sellerInfoReviewInfo": {                  // Pending change details
        "status": "PENDING",
        "pendingFullName": "John Michael Doe"
      }
    }
  }
}
```

**For COMPANY:**

```json
{
  "success": true,
  "data": {
    "businessType": {
      "businessType": "COMPANY",
      "businessTypeStatus": "ACTIVE"
    },
    "companyInfo": {
      "legalName": "ABC Company Ltd",
      "companyInfoStatus": "ACTIVE",
      "canUpdateCompanyInfo": true
    },
    "personInCharge": {
      "picFullName": "Jane Doe",
      "picStatus": "ACTIVE",
      "canUpdatePic": true
    }
  }
}
```

---

## Automatic Background Processes

### 1. Auto Holiday Mode (Cron Job - Daily 2 AM)

**Purpose:** Automatically activate holiday mode for inactive sellers

```
┌─────────────────────────────────────────────────────────────┐
│ Cron runs: Every day at 2:00 AM                            │
└─────────────────────────────────────────────────────────────┘
                            ↓
┌─────────────────────────────────────────────────────────────┐
│ 1. Find sellers with lastLoginAt > 180 days ago            │
│    WHERE lastLoginAt < (now() - 180 days)                  │
│      AND isHolidayMode = false                             │
└─────────────────────────────────────────────────────────────┘
                            ↓
┌─────────────────────────────────────────────────────────────┐
│ 2. Activate holiday mode for each seller                   │
│    UPDATE Seller SET                                        │
│      isHolidayMode = true                                   │
│      holidayModeStartDate = now()                          │
│      holidayModeEndDate = null                             │
│      holidayModeAutoEnabled = true                         │
└─────────────────────────────────────────────────────────────┘
                            ↓
┌─────────────────────────────────────────────────────────────┐
│ 3. Store remains paused until seller manually deactivates  │
└─────────────────────────────────────────────────────────────┘
```

### 2. Auto Revert Rejected Changes (Cron Job - Daily 3 AM)

**Purpose:** Clear rejected pending changes after 48-hour resubmission window

```
┌─────────────────────────────────────────────────────────────┐
│ Cron runs: Every day at 3:00 AM                            │
└─────────────────────────────────────────────────────────────┘
                            ↓
┌─────────────────────────────────────────────────────────────┐
│ 1. Find all rejected changes past auto-revert deadline     │
│    WHERE pendingStoreNameReviewStatus = REJECTED           │
│      AND pendingStoreNameAutoRevertAt <= now()             │
└─────────────────────────────────────────────────────────────┘
                            ↓
┌─────────────────────────────────────────────────────────────┐
│ 2. Clear all pending fields                                 │
│    UPDATE Store SET                                         │
│      pendingStoreName = null                               │
│      pendingStoreNameReviewStatus = null                   │
│      pendingStoreNameSubmittedAt = null                    │
│      pendingStoreNameReviewReasons = []                    │
│      pendingStoreNameCustomReason = null                   │
│      pendingStoreNameAutoRevertAt = null                   │
└─────────────────────────────────────────────────────────────┘
                            ↓
┌─────────────────────────────────────────────────────────────┐
│ 3. Seller can now submit new change                        │
│    (Still must respect time restriction)                    │
└─────────────────────────────────────────────────────────────┘
```

**Applies to:**
- Store name changes
- Seller info changes
- Company info changes
- Person in charge changes
- Business type changes
- Bank details changes

---

## Database Field Patterns

### Pending Fields Pattern (For Approval Workflows)

Every field that requires admin approval has corresponding pending fields:

```prisma
model Store {
  // Active data (what's currently live)
  storeName                    String

  // Time restrictions
  storeNameLastUpdatedAt       DateTime?  // When last approved
  storeNameCanUpdateAfter      DateTime?  // When can update next

  // Pending change data
  pendingStoreName             String?    // What seller submitted
  pendingStoreNameOriginalName String?    // Original value for comparison
  pendingStoreNameUrl          String?    // File URL if applicable

  // Review metadata
  pendingStoreNameSubmittedAt     DateTime?
  pendingStoreNameReviewStatus    FieldReviewStatus?  // PENDING, APPROVED, REJECTED
  pendingStoreNameReviewReasons   String[]  @default([])
  pendingStoreNameCustomReason    String?
  pendingStoreNameReviewedAt      DateTime?
  pendingStoreNameReviewedBy      String?   // Admin ID
  pendingStoreNameAutoRevertAt    DateTime?  // When to auto-clear if rejected
}
```

### Immediate Update Pattern (No Approval)

Fields that don't require approval have no pending counterparts:

```prisma
model SellerAddressDetails {
  // Direct fields only - updated immediately
  businessContactName   String?
  businessAddressLine1  String?
  // ... no pending fields

  updatedAt DateTime @updatedAt
}
```

---

## Business Type Change Flow (Special Case)

**Requirement:** LOCAL_SELLER can change to COMPANY (one-way only)

### 1. Seller Submits Business Type Change

```
POST /partners/ecommerce/account/business-type/change

Body (multipart/form-data):
{
  "businessType": "COMPANY",

  // Company info
  "legalName": "ABC Company Ltd",
  "legalForm": "Private Limited",
  "businessRegistrationNumber": "PV12345",
  "businessRegistrationCert": [file],

  // Person in Charge info
  "picFullName": "John Doe",
  "picIdType": "NIC",
  "picNicNumber": "199512345678",
  "picNicFront": [file],
  "picNicBack": [file]
}
```

### 2. System Stores Everything as Pending

```typescript
BusinessDetails {
  // Current state
  businessType: "LOCAL_SELLER",          // Still LOCAL_SELLER

  // Pending business type change
  pendingBusinessType: "COMPANY",

  // Pending company info
  pendingLegalName: "ABC Company Ltd",
  pendingLegalForm: "Private Limited",
  pendingBusinessRegistrationNumber: "PV12345",
  pendingBusinessRegistrationCertUrl: "s3://...",

  // Pending PIC info
  pendingPicFullName: "John Doe",
  pendingPicIdType: "NIC",
  pendingPicNicNumber: "199512345678",
  pendingPicNicFrontUrl: "s3://...",
  pendingPicNicBackUrl: "s3://...",

  // Review status
  pendingBusinessTypeReviewStatus: "PENDING"
}
```

### 3. Admin Approves

```typescript
// System applies ALL changes together:
BusinessDetails {
  // Update business type
  businessType: "COMPANY",                    // ← Changed

  // Apply company info
  legalName: "ABC Company Ltd",               // ← Applied
  legalForm: "Private Limited",               // ← Applied
  businessRegistrationNumber: "PV12345",      // ← Applied
  businessRegistrationCertUrl: "s3://...",    // ← Applied

  // Apply PIC info
  picFullName: "John Doe",                    // ← Applied
  picIdType: "NIC",                           // ← Applied
  picNicNumber: "199512345678",               // ← Applied
  picNicFrontUrl: "s3://...",                 // ← Applied
  picNicBackUrl: "s3://...",                  // ← Applied

  // WhatsApp auto-transfer
  businessWhatsappNumber: "771234567",        // ← From sellerWhatsappNumber
  businessWhatsappVerified: true,             // ← Transferred verification
  sellerWhatsappNumber: null,                 // ← Cleared (moved to business)

  // Clear all pending fields
  pendingBusinessType: null,
  pendingLegalName: null,
  // ... all pending fields cleared

  // Set time restriction
  businessTypeLastUpdatedAt: now(),
  businessTypeCanUpdateAfter: now() + 24 hours
}
```

**Important:** WhatsApp number automatically transfers from seller → business on approval

---

## Complete API Endpoint Reference

### Seller Account Endpoints

#### Combined View
| Endpoint | Method | Description |
|----------|--------|-------------|
| `/partners/ecommerce/account/business-details` | GET | Get all business info in one call |

#### Store Management
| Endpoint | Method | Approval? | Time Restriction |
|----------|--------|-----------|------------------|
| `/partners/ecommerce/account/store` | GET | - | - |
| `/partners/ecommerce/account/store/name` | PATCH | ✅ Yes | 180 days |
| `/partners/ecommerce/account/store/categories` | PATCH | ❌ No | None |
| `/partners/ecommerce/account/store/logo` | POST | ❌ No | None |
| `/partners/ecommerce/account/store/banner` | POST | ❌ No | None |
| `/partners/ecommerce/account/store/holiday-mode/activate` | POST | ❌ No | None |
| `/partners/ecommerce/account/store/holiday-mode/deactivate` | POST | ❌ No | None |

#### Business Details (LOCAL_SELLER)
| Endpoint | Method | Approval? | Time Restriction |
|----------|--------|-----------|------------------|
| `/partners/ecommerce/account/seller-info` | GET | - | - |
| `/partners/ecommerce/account/seller-info/update` | POST | ✅ Yes | 24 hours |

#### Business Details (COMPANY)
| Endpoint | Method | Approval? | Time Restriction |
|----------|--------|-----------|------------------|
| `/partners/ecommerce/account/company-info` | GET | - | - |
| `/partners/ecommerce/account/company-info/update` | POST | ✅ Yes | 24 hours |
| `/partners/ecommerce/account/person-in-charge` | GET | - | - |
| `/partners/ecommerce/account/person-in-charge/update` | POST | ✅ Yes | 24 hours |

#### Business Type
| Endpoint | Method | Approval? | Time Restriction |
|----------|--------|-----------|------------------|
| `/partners/ecommerce/account/business-type` | GET | - | - |
| `/partners/ecommerce/account/business-type/change` | POST | ✅ Yes | 24 hours |

#### Bank Details
| Endpoint | Method | Approval? | Time Restriction |
|----------|--------|-----------|------------------|
| `/partners/ecommerce/account/bank-details` | GET | - | - |
| `/partners/ecommerce/account/bank-details/update` | POST | ✅ Yes | 24 hours |

#### Address Details
| Endpoint | Method | Approval? | Time Restriction |
|----------|--------|-----------|------------------|
| `/partners/ecommerce/account/address-details` | GET | - | - |
| `/partners/ecommerce/account/address-details/update` | POST | ❌ No | None |

### Admin Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/admin/seller-account-changes/pending-changes` | GET | Get all pending changes across all sellers |
| `/admin/seller-account-changes/:changeId/approve` | POST | Approve a pending change |
| `/admin/seller-account-changes/:changeId/reject` | POST | Reject a pending change with reasons |

---

## Key Takeaways

### For Sellers:
1. **Store Name** = Most restricted (180 days)
2. **Business Info/Bank** = 24-hour cooldown after approval
3. **Address/Categories/Media** = Update anytime, no approval needed
4. **Pending Changes** = View status via GET endpoints
5. **Rejection Window** = 48 hours to fix and resubmit
6. **Business Type Change** = One-way (LOCAL_SELLER → COMPANY), submit everything together

### For Admins:
1. **Unified Dashboard** = See all pending changes in one place
2. **Approve** = Apply changes + set time restrictions
3. **Reject** = Keep data as pending + give seller 48 hours to fix
4. **Business Type** = Approving applies company info, PIC, and transfers WhatsApp automatically

### Automatic Processes:
1. **Holiday Mode** = Auto-activates after 180 days inactivity (2 AM daily)
2. **Auto-Revert** = Clears rejected changes after 48 hours (3 AM daily)

---

## Status Flow Diagram

```
ACTIVE ──────────────────────┐
  ↑                          │
  │                          ↓ (Seller submits update)
  │                     PENDING_REVIEW
  │                          │
  │                     ┌────┴────┐
  │                     ↓         ↓
  │              (Admin Approve) (Admin Reject)
  │                     │         │
  │                     │         ↓
  └─────────────────────┘     REJECTED
                                  │
                          ┌───────┴────────┐
                          ↓                ↓
                    (Resubmit)      (48h timeout)
                          │                │
                          ↓                ↓
                   PENDING_REVIEW      ACTIVE
                                      (auto-revert)
```

---

This is the complete flow of the seller account management and admin approval system.
