# Seller Account Update Field-Level Approval System

## Overview

This document describes the **field-level approval system** for seller account updates, which matches the existing seller registration approval pattern. Admins can now approve or reject individual fields within a change group, rather than being forced to approve or reject all fields together.

---

## Design: Atomic Group Approval

The system uses **atomic group logic** — all fields reviewed in a single call are treated as one unit. Either everything in the group goes live (when all are approved), or nothing goes live (when any field is rejected).

### How It Works

**Admin Side (Field-Level Decisions):**
```
Admin marks each field individually:
  ✅ legalName → APPROVED
  ✅ legalForm → APPROVED
  ❌ registrationNumber → REJECTED (reason: "Invalid format")
  ❌ registrationCert → REJECTED (reason: "Too blurry")
```

**System Behavior:**
```
Because any field was rejected → NOTHING goes live
All 4 pending values stay in DB
Live data = still old values
48-hour timer starts
```

**If all fields are approved:**
```
All pending values applied to live simultaneously
All pending fields cleared
Everything goes live together ✅
```

### Why Atomic?

Fields within a group are logically related. For example, `legalName`, `legalForm`, `registrationNumber`, and `registrationCert` all describe the same legal entity. Allowing some to go live while others are rejected can create inconsistent state (e.g., new company name but old/invalid cert).

### The Benefits

✅ **Clear field-level feedback** - Seller knows exactly which field was rejected and why

✅ **Data consistency** - No partial updates; related fields always update together

✅ **Clean state** - If seller doesn't fix it within 48h, everything reverts cleanly to old values

✅ **Better admin control** - Admin can mark each field clearly without worrying about partial live state

### Example Flow

**Day 1, 10:00 AM:** Seller submits 4 company info fields
```
legalName: "ABC Ltd" → "ABC Holdings Ltd"
legalForm: "PVT LTD" → "PVT LTD"
registrationNumber: "BR12345" → "BR67890"
registrationCert: [blurry document]
```

**Day 1, 2:00 PM:** Admin reviews with field-level decisions
```
✅ legalName → APPROVED
✅ legalForm → APPROVED
❌ registrationNumber → REJECTED ("Invalid format")
❌ registrationCert → REJECTED ("Too blurry")
```

**Day 1, 2:01 PM:** Live data — UNCHANGED (because any field was rejected)
```
legalName: "ABC Ltd"           ← Still OLD (nothing went live)
legalForm: "PVT LTD"          ← Still OLD (nothing went live)
registrationNumber: "BR12345"  ← Still OLD
registrationCert: [old cert]   ← Still OLD
pendingCompanyInfoReviewStatus: REJECTED
autoRevertAt: Day 3, 2:00 PM (48h)
```

**Day 2, 9:00 AM:** Seller sees rejection reasons, fixes issues and resubmits ALL fields
```
PUT /seller/account/company-info
{
  "legalName": "ABC Holdings Ltd",
  "legalForm": "PVT LTD",
  "registrationNumber": "BR-12345-2023",   // Fixed
  "registrationCertUrl": "[clear document]" // Reuploaded
}
→ All 4 go back to PENDING, 48h timer resets
```

**Day 2, 3:00 PM:** Admin re-reviews all 4 fields
```
✅ legalName APPROVED
✅ legalForm APPROVED
✅ registrationNumber APPROVED
✅ registrationCert APPROVED
```

**Result:** All 4 fields go live simultaneously!

---

### If Seller Does NOT Resubmit Within 48h

**Day 3, 3:00 AM:** Cron job runs
```
Finds: pendingCompanyInfoReviewStatus = REJECTED, autoRevertAt passed
Action: Clears ALL pending fields (legalName, legalForm, regNumber, cert)
Result:
  legalName: "ABC Ltd"          ← Old value (unchanged throughout)
  pendingLegalName: null        ← Cleared by cron
  legalForm: "PVT LTD"         ← Old value (unchanged throughout)
  pendingLegalForm: null        ← Cleared by cron
  registrationNumber: "BR12345" ← Old value
  pendingRegNumber: null        ← Cleared
```

Seller can submit fresh changes at any time after this.

---

## API Endpoints

### New Field-Level Review Endpoints (Matches Registration Pattern)

#### 1. Review Store Name Update
```
POST /admin/seller-accounts/:sellerId/review/store-name
```

Store name uses an action-based format (not fieldDecisions), because it's a single field.

**Action: APPROVE**
```json
{ "action": "APPROVE" }
```

**Action: EDIT_AND_APPROVE** — admin corrects the name
```json
{
  "action": "EDIT_AND_APPROVE",
  "editedStoreName": "John's Electronics"
}
```

**Action: REJECT**
```json
{
  "action": "REJECT",
  "storeNameReasonIds": ["clabc123..."],
  "storeNameCustomReason": "Contains prohibited word"
}
```

**Response:**
```json
{
  "success": true,
  "message": "Store name approve successfully"
}
```

---

#### 2. Review Business Details Update
```
POST /admin/seller-accounts/:sellerId/review/business-details
```

Handles: **COMPANY_INFO**, **PERSON_IN_CHARGE**, **SELLER_INFO**

⚠️ Field names do **NOT** include the `pending` prefix.
⚠️ Do **NOT** include `businessType` in `fieldDecisions` — it is auto-handled (see [Business Type Upgrade](#business-type-upgrade-local_seller--company) below).

Each field accepts `APPROVED`, `REJECTED`, or `EDIT_AND_APPROVE`.

> **`EDIT_AND_APPROVE`** is supported only for `sellerFullName`, `sellerNicNumber`, `picFullName`, and `picNicNumber`. Supply `editedValue` with the corrected text — it overwrites the seller's pending value when the group goes live. All other fields only accept `APPROVED` or `REJECTED`.

**Request Body (COMPANY_INFO — standard approval/rejection):**
```json
{
  "fieldDecisions": [
    {
      "fieldName": "legalName",
      "status": "APPROVED"
    },
    {
      "fieldName": "legalForm",
      "status": "APPROVED"
    },
    {
      "fieldName": "businessRegistrationNumber",
      "status": "REJECTED",
      "reasonIds": ["clabc176..."],
      "customReason": "Number format is invalid"
    },
    {
      "fieldName": "businessRegistrationCert",
      "status": "REJECTED",
      "reasonIds": ["clabc177..."],
      "customReason": "Document is too blurry to read"
    }
  ],
  "notes": "Please resubmit registration documents"
}
```

**Request Body (SELLER_INFO — with EDIT_AND_APPROVE):**
```json
{
  "fieldDecisions": [
    {
      "fieldName": "sellerFullName",
      "status": "EDIT_AND_APPROVE",
      "editedValue": "Kamal Perera"
    },
    {
      "fieldName": "sellerNicNumber",
      "status": "EDIT_AND_APPROVE",
      "editedValue": "199012345678"
    },
    {
      "fieldName": "sellerNicFront",
      "status": "APPROVED"
    },
    {
      "fieldName": "sellerNicBack",
      "status": "APPROVED"
    }
  ],
  "notes": "Corrected name spelling and NIC format."
}
```

**Request Body (PERSON_IN_CHARGE — with EDIT_AND_APPROVE):**
```json
{
  "fieldDecisions": [
    {
      "fieldName": "picFullName",
      "status": "EDIT_AND_APPROVE",
      "editedValue": "Nimal Silva"
    },
    {
      "fieldName": "picNicNumber",
      "status": "EDIT_AND_APPROVE",
      "editedValue": "199087654321"
    },
    {
      "fieldName": "picNicFront",
      "status": "APPROVED"
    },
    {
      "fieldName": "picNicBack",
      "status": "APPROVED"
    }
  ],
  "notes": "Corrected PIC name and NIC number."
}
```

**Fields supporting EDIT_AND_APPROVE:**
| Field | Group |
|---|---|
| `sellerFullName` | SELLER_INFO (LOCAL_SELLER) |
| `sellerNicNumber` | SELLER_INFO (LOCAL_SELLER) |
| `sellerPassportNumber` | SELLER_INFO (LOCAL_SELLER) |
| `picFullName` | PERSON_IN_CHARGE (COMPANY) |
| `picNicNumber` | PERSON_IN_CHARGE (COMPANY) |
| `picPassportNumber` | PERSON_IN_CHARGE (COMPANY) |
| `legalName` | COMPANY_INFO (COMPANY) |
| `legalForm` | COMPANY_INFO (COMPANY) |
| `businessRegistrationNumber` | COMPANY_INFO (COMPANY) |

**Response:**
```json
{
  "success": true,
  "message": "Business details reviewed: 2 approved, 2 rejected"
}
```

> **Atomic behavior:** Because 2 fields were rejected, the 2 approved fields (`legalName`, `legalForm`) are also NOT applied to live. Nothing changes until seller resubmits and all fields are approved.

---

#### 3. Review Bank Details Update
```
POST /admin/seller-accounts/:sellerId/review/bank-details
```

⚠️ Field names do **NOT** include the `pending` prefix.

> **`EDIT_AND_APPROVE`** is supported for `accountHolderName` and `accountNumber`. Provide the corrected value in `editedValue` — it overwrites the seller's pending value when applied to the live record.

**Request Body (with EDIT_AND_APPROVE):**
```json
{
  "fieldDecisions": [
    {
      "fieldName": "accountHolderName",
      "status": "EDIT_AND_APPROVE",
      "editedValue": "Kamal Perera"
    },
    {
      "fieldName": "accountNumber",
      "status": "EDIT_AND_APPROVE",
      "editedValue": "1234567890"
    },
    {
      "fieldName": "bankName",
      "status": "APPROVED"
    },
    {
      "fieldName": "branchName",
      "status": "APPROVED"
    },
    {
      "fieldName": "bankStatement",
      "status": "REJECTED",
      "reasonIds": ["clabc180...", "clabc181..."],
      "customReason": "Statement is from wrong month"
    }
  ],
  "notes": "Corrected account holder name and number. Awaiting correct bank statement."
}
```

**Fields supporting EDIT_AND_APPROVE:**
| Field | Supports EDIT_AND_APPROVE |
|---|---|
| `accountHolderName` | ✅ |
| `accountNumber` | ✅ |
| `bankName` | — |
| `branchName` | — |
| `bankStatement` | — |

**Response:**
```json
{
  "success": true,
  "message": "Bank details reviewed: 4 approved, 1 rejected"
}
```

> **Atomic behavior:** Because `bankStatement` was rejected, none of the 4 approved fields go live. Seller must resubmit with correct statement.

---

#### 4. Review Address Details Update
```
POST /admin/seller-accounts/:sellerId/review/address-details
```

All three addresses (business, warehouse, return) are reviewed as **one unit** with a single Approve or Reject action. No field-level decisions — simpler than store/bank/business.

> **Note on endpoint paths:**
> - `POST /admin/sellers/:sellerId/review/address-details` → **initial registration** review only (SellerManagementController)
> - `POST /admin/seller-accounts/:sellerId/review/address-details` → **post-registration account update** review only (SellerAccountChangesController — this endpoint)

> **Pending changes pattern**: When a seller updates their address via `POST /partners/ecommerce/account/address-details/update`, the new values go into `pending*` fields. The live address data is untouched until admin approves here. If rejected (or seller never resubmits within 48h), live address stays as the previously approved version — seller never loses ability to sell.

**Request Body — APPROVE** (pending fields promoted to live):
```json
{
  "action": "APPROVE"
}
```

**Request Body — REJECT** (pending fields cleared, 48h resubmission window starts, live data untouched):
```json
{
  "action": "REJECT",
  "addressRejectReasonId": "clxxxxxxxxxxxxx",
  "addressCustomReason": "Warehouse GPS coordinates do not match the stated district"
}
```

> Get `addressRejectReasonId` from `GET /admin/sellers/config/rejection-reasons` under `ADDRESS_DETAILS.addressDetails`.
> `addressCustomReason` is optional — use it when none of the predefined reasons fully describe the issue.

**Response (200 OK) — APPROVE:**
```json
{
  "success": true,
  "message": "Address details update approved and applied"
}
```

**Response (200 OK) — REJECT:**
```json
{
  "success": true,
  "message": "Address details update rejected"
}
```

> After rejection, `pendingAddressAutoRevertAt` is set to **48 hours from now**. If the seller does not resubmit within 48h, the daily cron at 3:00 AM auto-clears all pending fields. Live address data is always preserved.

**Error (404) — No pending change:**
```json
{
  "message": "No pending address details change found",
  "statusCode": 404
}
```

**Error (400) — Invalid rejection reason:**
```json
{
  "message": "Invalid rejection reason for address details",
  "statusCode": 400
}
```

---

### Legacy Endpoints (Deprecated)

These endpoints still work but are deprecated in favor of field-level review:

```
POST /admin/seller-accounts/pending-changes/:changeId/approve
POST /admin/seller-accounts/pending-changes/:changeId/reject
```

---

## Field Names Reference

### Store Name Update
| Field Name | Description |
|------------|-------------|
| `pendingStoreName` | New store name |

### Business Details Update

#### Company Info Fields
| Field Name | Description |
|------------|-------------|
| `pendingLegalName` | Legal company name |
| `pendingLegalForm` | Legal form (PVT LTD, PLC, etc.) |
| `pendingBusinessRegistrationNumber` | BR number |
| `pendingBusinessRegistrationCertUrl` | BR certificate URL |

#### Person in Charge Fields (COMPANY type)
| Field Name | Description |
|------------|-------------|
| `pendingPicFullName` | PIC full name |
| `pendingPicIdType` | PIC ID type (NIC/PASSPORT) |
| `pendingPicNicNumber` | PIC NIC number |
| `pendingPicPassportNumber` | PIC passport number |
| `pendingPicNicFrontUrl` | PIC NIC front image URL |
| `pendingPicNicBackUrl` | PIC NIC back image URL |
| `pendingPicPassportUrl` | PIC passport image URL |

#### Seller Info Fields (LOCAL_SELLER type)
| Field Name | Description |
|------------|-------------|
| `pendingSellerFullName` | Seller full name |
| `pendingSellerIdType` | Seller ID type (NIC/PASSPORT) |
| `pendingSellerNicNumber` | Seller NIC number |
| `pendingSellerPassportNumber` | Seller passport number |
| `pendingSellerNicFrontUrl` | Seller NIC front image URL |
| `pendingSellerNicBackUrl` | Seller NIC back image URL |
| `pendingSellerPassportUrl` | Seller passport image URL |

### Bank Details Update
| Field Name | Description |
|------------|-------------|
| `pendingAccountHolderName` | Account holder name |
| `pendingAccountNumber` | Bank account number |
| `pendingBankId` | Bank ID |
| `pendingBranchId` | Branch ID |
| `pendingBankStatementUrl` | Bank statement document URL |

### Address Details Update
All pending address fields are written together and reviewed as one unit.

#### Business Address Pending Fields
| Field Name | Description |
|------------|-------------|
| `pendingBusinessContactName` | Business contact name |
| `pendingBusinessContactNumber` | Business contact number |
| `pendingBusinessAddressLine1` | Business address line 1 |
| `pendingBusinessAddressLine2` | Business address line 2 |
| `pendingBusinessLatitude` | Business GPS latitude (Decimal 10,7) |
| `pendingBusinessLongitude` | Business GPS longitude (Decimal 10,7) |
| `pendingBusinessCountryId` | Business country ID |
| `pendingBusinessProvinceId` | Business province ID |
| `pendingBusinessDistrictId` | Business district ID |
| `pendingBusinessCityId` | Business city ID |

#### Warehouse Address Pending Fields
| Field Name | Description |
|------------|-------------|
| `pendingIsWarehouseSameAsBusiness` | Whether warehouse = business |
| `pendingWarehouseContactName` | Warehouse contact name |
| `pendingWarehouseContactNumber` | Warehouse contact number |
| `pendingWarehouseAddressLine1` | Warehouse address line 1 |
| `pendingWarehouseAddressLine2` | Warehouse address line 2 |
| `pendingWarehouseLatitude` | Warehouse GPS latitude — used by Koombiyo pickup |
| `pendingWarehouseLongitude` | Warehouse GPS longitude — used by Koombiyo pickup |
| `pendingWarehouseCountryId` | Warehouse country ID |
| `pendingWarehouseProvinceId` | Warehouse province ID |
| `pendingWarehouseDistrictId` | Warehouse district ID |
| `pendingWarehouseCityId` | Warehouse city ID |

#### Return Address Pending Fields
| Field Name | Description |
|------------|-------------|
| `pendingIsReturnSameAsBusiness` | Whether return = business |
| `pendingReturnContactName` | Return contact name |
| `pendingReturnContactNumber` | Return contact number |
| `pendingReturnAddressLine1` | Return address line 1 |
| `pendingReturnAddressLine2` | Return address line 2 |
| `pendingReturnLatitude` | Return GPS latitude |
| `pendingReturnLongitude` | Return GPS longitude |
| `pendingReturnCountryId` | Return country ID |
| `pendingReturnProvinceId` | Return province ID |
| `pendingReturnDistrictId` | Return district ID |
| `pendingReturnCityId` | Return city ID |

#### Review Status Fields
| Field Name | Description |
|------------|-------------|
| `pendingAddressReviewStatus` | PENDING / APPROVED / REJECTED |
| `pendingAddressRejectReasonId` | FK to rejection reason |
| `pendingAddressCustomReason` | Admin custom explanation |
| `pendingAddressSubmittedAt` | When seller submitted the change |
| `pendingAddressReviewedAt` | When admin reviewed |
| `pendingAddressReviewedBy` | Admin ID who reviewed |

---

## Business Type Upgrade (LOCAL_SELLER → COMPANY)

Business type upgrade is **not reviewed as a separate field**. It is automatically triggered by the outcome of COMPANY_INFO + PIC reviews.

### How It Works

When a seller submits a business type upgrade request:
1. `businessType` is **immediately set to COMPANY** (optimistic apply)
2. `pendingBusinessType`, `pendingCompanyInfo`, and `pendingPic` are all set to PENDING
3. Admin reviews company info and PIC fields normally — no `businessType` field in `fieldDecisions`
4. System auto-determines the business type outcome based on both groups

### Outcome Rules

| COMPANY_INFO status | PIC status | businessType result |
|---|---|---|
| ✅ APPROVED | ✅ APPROVED | Stays **COMPANY** — confirmed, cooldown set |
| ❌ REJECTED | any | Stays **COMPANY** for 48h, then **cron reverts to LOCAL_SELLER** |
| any | ❌ REJECTED | Stays **COMPANY** for 48h, then **cron reverts to LOCAL_SELLER** |
| ✅ APPROVED (call 1) | still PENDING | Waits — businessType unchanged |
| still PENDING | ✅ APPROVED (call 2) | Checks call 1 result from DB — applies if both now APPROVED |

### Separate-Call Support

Admin can review COMPANY_INFO and PIC in separate calls. The system checks the current DB status of whichever group was NOT included in the current call:

**Call 1 — Review COMPANY_INFO only (all approved):**
```
pendingCompanyInfoReviewStatus = APPROVED
pendingPicReviewStatus         = PENDING  ← not reviewed yet
businessType                   = COMPANY  ← no change, waiting for PIC
```

**Call 2 — Review PIC only (all approved):**
```
effectiveCompanyInfoStatus = APPROVED  ← from DB (call 1)
effectivePicStatus         = APPROVED  ← this call
→ Both approved → businessType confirmed as COMPANY, pending fields cleared
```

### On Rejection

Admin rejects any field in COMPANY_INFO or PIC:
```
pendingBusinessTypeReviewStatus = REJECTED
pendingBusinessTypeAutoRevertAt = now + 48h
businessType                    = COMPANY  ← still, for 48h grace period
```

**After 48h (cron fires):**
```
businessType    = LOCAL_SELLER  ← reverted by cron
pendingBusinessType = null      ← cleared
```

The seller sees rejection reasons, can fix and resubmit. On resubmission, `businessType` is set to COMPANY again immediately.

### Example Full Flow

**Day 1, 10:00 AM** — Seller submits upgrade:
```
businessType                   = COMPANY  ← applied immediately
pendingBusinessType            = COMPANY
pendingCompanyInfoReviewStatus = PENDING
pendingPicReviewStatus         = PENDING
```

**Day 1, 2:00 PM** — Admin reviews all fields, rejects registrationCert:
```
❌ registrationCert → REJECTED
→ pendingCompanyInfoReviewStatus = REJECTED
→ pendingPicReviewStatus         = REJECTED (atomic with company info)
→ pendingBusinessTypeReviewStatus = REJECTED
→ pendingBusinessTypeAutoRevertAt = Day 3, 2:00 PM
→ businessType = COMPANY  ← still (48h grace)
```

**Day 2, 9:00 AM** — Seller resubmits with fixed cert:
```
businessType                   = COMPANY  ← still (resubmit resets to PENDING)
pendingBusinessTypeReviewStatus = PENDING
pendingCompanyInfoReviewStatus  = PENDING
pendingPicReviewStatus          = PENDING
```

**Day 2, 3:00 PM** — Admin reviews all, approves everything:
```
✅ All fields APPROVED
→ businessType confirmed as COMPANY
→ businessTypeLastUpdatedAt = now
→ pendingBusinessType = null (cleared)
```

---

## Rejection Reasons

The system reuses the existing `RejectionReason` system from seller registration:

### Using Rejection Reason IDs (Preferred)
```json
{
  "fieldName": "pendingStoreName",
  "status": "REJECTED",
  "reasonIds": ["clabc123...", "clabc124..."],
  "customReason": "Additional context from admin"
}
```

**Validation:**
- System validates that reason IDs exist in database
- System validates that reasons belong to correct section (STORE, BUSINESS_DETAILS, BANK_DETAILS)
- System validates that reasons match the field being rejected

### Legacy Reason Codes (Fallback)
```json
{
  "fieldName": "pendingStoreName",
  "status": "REJECTED",
  "rejectReasons": ["INAPPROPRIATE_NAME", "TRADEMARK_VIOLATION"],
  "customReason": "Contains copyrighted brand name"
}
```

---

## Database Behavior

### On ALL Fields APPROVED ✅
1. **All** pending values applied to actual fields simultaneously
2. **All** pending fields cleared (set to null)
3. Group review status set to `APPROVED`
4. Auto-revert cleared (not needed)

**Example:**
```prisma
// Before (all approved):
legalName: "Old Company Ltd"
pendingLegalName: "New Company Ltd"
legalForm: "LLC"
pendingLegalForm: "PVT"
pendingCompanyInfoReviewStatus: PENDING

// After (all approved):
legalName: "New Company Ltd"    // ← Applied
pendingLegalName: null          // ← Cleared
legalForm: "PVT"                // ← Applied
pendingLegalForm: null          // ← Cleared
pendingCompanyInfoReviewStatus: APPROVED
pendingCompanyInfoReviewedAt: now()
pendingCompanyInfoReviewedBy: "admin_id"
```

### On ANY Field REJECTED ❌
1. **Nothing** applied to live — all pending values stay in DB
2. Rejection reasons stored for rejected fields
3. Group review status set to `REJECTED`
4. **48-hour auto-revert timer** starts for the whole group
5. Seller must resubmit to fix the rejected fields

**Example (legalName approved, legalForm rejected):**
```prisma
// After review:
legalName: "Old Company Ltd"       // ← Unchanged (nothing went live)
pendingLegalName: "New Company Ltd" // ← Still in DB (NOT cleared)
legalForm: "LLC"                   // ← Unchanged
pendingLegalForm: "PVT"            // ← Still in DB (NOT cleared)
pendingCompanyInfoReviewStatus: REJECTED
pendingCompanyInfoFieldDecisions: {
  legalName: { status: "APPROVED" },
  legalForm: { status: "REJECTED", reasons: ["INVALID_FORMAT"] }
}
pendingCompanyInfoAutoRevertAt: now() + 48 hours
```

---

## Auto-Revert Mechanism (48 Hours)

**Service:** `src/partner-account/ecommerce/services/seller-pending-changes-auto-revert.service.ts`
**Schedule:** Daily at 3:00 AM

### Behavior (Atomic Group)
When 48h timer expires, the cron clears **ALL pending fields** in the group — including fields that were individually "approved" in the review. This is correct because approved fields were never applied to live (atomic logic prevents partial updates).

```typescript
// Cron clears ALL pending fields for the group
await prisma.businessDetails.update({
  where: { id: bd.id },
  data: {
    pendingLegalName: null,                  // cleared (was "approved")
    pendingLegalForm: null,                  // cleared (was "rejected")
    pendingBusinessRegistrationNumber: null,  // cleared
    pendingBusinessRegistrationCertUrl: null, // cleared
    pendingCompanyInfoSubmittedAt: null,
    pendingCompanyInfoReviewStatus: null,
    pendingCompanyInfoAutoRevertAt: null,
    // ... all metadata cleared
  },
});
```

**Result after cron:** Live data is exactly what it was before the seller submitted. Seller can submit fresh changes whenever ready.

### Business Type Auto-Revert

For the LOCAL_SELLER → COMPANY upgrade, when the 48h timer expires after rejection:

```typescript
// Cron also reverts businessType when clearing business type pending fields
await prisma.businessDetails.update({
  where: { id: bd.id },
  data: {
    businessType: 'LOCAL_SELLER',  // ← reverted here by cron
    pendingBusinessType: null,
    pendingBusinessTypeReviewStatus: null,
    pendingBusinessTypeAutoRevertAt: null,
    // ...
  },
});
```

Note: `businessType` is only reverted when the **business type** group's 48h timer expires — not when company info or PIC groups expire. The business type pending fields have their own 48h timer set at the time of rejection.

---

## Comparison with Registration Approval

| Aspect | Registration Approval | Account Update Approval |
|--------|---------------------|----------------------|
| **Endpoints** | `POST /admin/sellers/:sellerId/review/store`<br>`POST /admin/sellers/:sellerId/review/business-details`<br>`POST /admin/sellers/:sellerId/review/bank-details` | `POST /admin/seller-accounts/:sellerId/review/store-name`<br>`POST /admin/seller-accounts/:sellerId/review/business-details`<br>`POST /admin/seller-accounts/:sellerId/review/bank-details` |
| **DTO Structure** | `FieldReviewDecisionDto`<br>`ReviewBusinessDetailsDto` | `AccountUpdateFieldDecisionDto`<br>`ReviewBusinessDetailsUpdateDto` |
| **Field Names** | `sellerFullName`, `legalName`, etc. | `pendingSellerFullName`, `pendingLegalName`, etc. |
| **Applies To** | Initial registration data | Pending update data |
| **On Approval** | Sets status to APPROVED | Applies pending to actual + clears pending |
| **On Rejection** | Keeps data, sets status | Keeps pending data, sets auto-revert |
| **Time Restrictions** | None (first-time submission) | Yes (180 days for store, 24h for others) |

---

## Implementation Files Modified

1. **DTOs** - `src/admin/seller-account-changes/dto/pending-changes-response.dto.ts`
   - Added `AccountUpdateFieldDecisionDto`
   - Added `ReviewStoreNameUpdateDto`
   - Added `ReviewBusinessDetailsUpdateDto`
   - Added `ReviewBankDetailsUpdateDto`

2. **Service** - `src/admin/seller-account-changes/services/seller-account-changes.service.ts`
   - Added field mapping functions (3 methods)
   - Added `reviewStoreNameUpdate()` method
   - Added `reviewBusinessDetailsUpdate()` method
   - Added `reviewBankDetailsUpdate()` method
   - Injected `RejectionReasonsService`

3. **Controller** - `src/admin/seller-account-changes/controllers/seller-account-changes.controller.ts`
   - Changed base path from `admin/seller-accounts/pending-changes` to `admin/seller-accounts`
   - Added 3 new review endpoints
   - Updated existing endpoints to include `pending-changes/` prefix

4. **Module** - `src/admin/seller-account-changes/seller-account-changes.module.ts`
   - Added `RejectionReasonsModule` to imports

---

## Pending Tasks

### 1. Add Audit Model (Optional - Recommended)
Create `AccountUpdateReview` model in Prisma schema to track field-level decisions:

```prisma
model AccountUpdateReview {
  id             String   @id @default(cuid())
  sellerId       String
  seller         SellerAccount @relation(fields: [sellerId], references: [id], onDelete: Cascade)
  adminId        String
  changeType     AccountUpdateChangeType
  changeId       String
  fieldDecisions Json?    // { fieldName: { status, reasons, customReason } }
  adminNotes     String?
  createdAt      DateTime @default(now())

  @@index([sellerId, changeType, createdAt])
  @@map("account_update_reviews")
}

enum AccountUpdateChangeType {
  STORE_NAME
  COMPANY_INFO
  PERSON_IN_CHARGE
  SELLER_INFO
  BUSINESS_TYPE
  BANK_DETAILS
}
```

**Migration:**
```bash
npx prisma migrate dev --name add_account_update_review_model
```

### 2. Update Auto-Revert Service
Modify `src/partner-account/ecommerce/services/seller-pending-changes-auto-revert.service.ts` to only clear REJECTED fields instead of clearing all pending fields in a group.

### 3. Add Admin Authentication
Replace `adminId = 'admin_temp_id'` with actual JWT-based admin ID extraction in controller methods.

---

## Testing

### Unit Test Example
```typescript
describe('reviewStoreNameUpdate', () => {
  it('should approve store name and apply changes', async () => {
    const dto = {
      fieldDecisions: [
        {
          fieldName: 'pendingStoreName',
          status: FieldReviewStatus.APPROVED,
        },
      ],
    };

    const result = await service.reviewStoreNameUpdate('seller_123', 'admin_456', dto);

    expect(result.success).toBe(true);
    // Verify pending value applied to actual field
    // Verify pending fields cleared
    // Verify time restriction set
  });

  it('should reject store name and set auto-revert', async () => {
    const dto = {
      fieldDecisions: [
        {
          fieldName: 'pendingStoreName',
          status: FieldReviewStatus.REJECTED,
          reasonIds: ['reason_123'],
          customReason: 'Contains inappropriate words',
        },
      ],
    };

    const result = await service.reviewStoreNameUpdate('seller_123', 'admin_456', dto);

    expect(result.success).toBe(true);
    // Verify original value unchanged
    // Verify rejection reasons stored
    // Verify auto-revert set to 48 hours from now
  });
});
```

### Manual Testing Flow
1. **Seller submits update** → Multiple fields become pending
2. **Admin reviews** → Uses field-level endpoint to approve some, reject others
3. **Verify database**:
   - Approved fields: Applied to actual fields, pending cleared
   - Rejected fields: Still pending, reasons stored, auto-revert set
4. **Seller resubmits** → Must include ALL fields in group (API requirement), but only rejected fields are reprocessed
5. **After 48 hours** → Auto-revert clears only rejected pending fields

---

## Benefits

✅ **Clear field-level feedback** - Sellers know exactly which field was rejected and why

✅ **Data consistency** - Related fields in a group always go live together (no partial updates)

✅ **Clean rollback** - If seller doesn't fix it within 48h, everything reverts cleanly to old values

✅ **Better admin control** - Admin can mark each field independently, with specific rejection reasons per field

✅ **No inconsistent state** - e.g., new company name won't go live while registration cert is still invalid

✅ **Flexibility** - Can mix approved/rejected statuses in a single review call

---

## Migration Notes

### Backward Compatibility
- Old endpoints (`/pending-changes/:changeId/approve`, `/pending-changes/:changeId/reject`) still work
- These are marked as deprecated in comments
- Gradual migration recommended: update frontend to use new endpoints over 2-week period
- Remove old endpoints after confirmation of zero usage

### Frontend Changes Required
Update admin frontend to:
1. Use new endpoints with `sellerId` instead of `changeId`
2. Send `fieldDecisions` array instead of single approve/reject action
3. Display field-level review UI (checkboxes/radio buttons per field)
4. Support selecting rejection reasons per field
5. Show field-level status to sellers (which fields approved/rejected)

---

## Summary

The seller account update approval system uses **atomic group approval with field-level decisions**. Admins mark each field as APPROVED or REJECTED individually (for granular feedback), but the group is treated atomically — everything goes live only when all fields in the review call are approved.

**Key rules:**
- All fields APPROVED → all go live simultaneously
- Any field REJECTED → nothing goes live, 48h timer starts
- 48h passes without resubmission → cron clears ALL pending fields, live data unchanged
- Seller resubmits → all fields go back to PENDING, admin reviews again

**Business type upgrade (LOCAL_SELLER → COMPANY) — special rules:**
- `businessType` is applied to COMPANY **immediately on submission** (optimistic)
- Admin does NOT include `businessType` in `fieldDecisions` — it is auto-handled
- Both COMPANY_INFO + PIC approved → `businessType` confirmed as COMPANY
- Any rejection → `businessType` stays COMPANY for **48h grace period**, then cron reverts to LOCAL_SELLER
- Seller can resubmit within 48h — `businessType` stays COMPANY and review resets to PENDING

**Implemented:**
1. ✅ Auto-revert service clears ALL pending fields (atomic cleanup) + reverts `businessType` to LOCAL_SELLER
2. ✅ `reviewBusinessDetailsUpdate` — defers approved fields until no rejections; auto-handles business type
3. ✅ `reviewBankDetailsUpdate` — same atomic pattern
4. ✅ `AccountUpdateReview` audit model records every review decision
5. ✅ Admin JWT authentication on all endpoints

**Remaining:**
1. Update frontend to use new endpoints with `sellerId` instead of `changeId`
2. Display field-level rejection reasons to sellers in their dashboard
3. Remove deprecated endpoints after migration complete
