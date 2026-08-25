# Bank Details Implementation - Complete Documentation

## Overview

Bank Details is **Step 3** of the seller registration process, implemented after Store Details (Step 1) and Business Details (Step 2). This module handles bank account information collection for seller payment processing.

**Implementation Date:** December 16, 2025  
**Status:** ✅ Complete and Tested

---

## Table of Contents

1. [Features](#features)
2. [Database Schema](#database-schema)
3. [API Endpoints](#api-endpoints)
4. [Auto-Creation & Auto-Activation Flow](#auto-creation--auto-activation-flow)
5. [Status Workflow](#status-workflow)
6. [Validation Rules](#validation-rules)
7. [File Upload Specification](#file-upload-specification)
8. [Integration Points](#integration-points)
9. [Testing](#testing)

---

## Features

### Core Functionality
- ✅ **Auto-Creation**: Bank details created automatically during seller signup with DISABLED status
- ✅ **Auto-Activation**: Status changes from DISABLED → ACTIVE when business details is submitted
- ✅ **Bank & Branch Selection**: Dropdown selection from master data (referential integrity enforced)
- ✅ **Account Number Uniqueness**: Prevents duplicate account numbers across all sellers
- ✅ **Bank Statement Upload**: S3 file upload with 10MB size limit
- ✅ **JWT Authentication**: Secured endpoints using seller JWT strategy
- ✅ **Admin Review**: Pending → Approved/Rejected workflow with admin commands

### Security Features
- JWT-based authentication (seller-jwt strategy)
- File validation (type, size, mimetype)
- Private S3 bucket storage
- Foreign key constraints for data integrity
- Unique account number validation

---

## Database Schema

### BankDetails Model

```prisma
model BankDetails {
  id                    String              @id @default(cuid())
  partnerId             String              @unique
  storeId               String              @unique
  
  // Account Information
  accountHolderName     String?
  accountNumber         String?             @unique
  
  // Master Data References
  bankId                String?
  bank                  Bank?               @relation(...)
  branchId              String?
  branch                Branch?             @relation(...)
  
  // Document
  bankStatementUrl      String?
  
  // Status
  status                BankDetailsStatus   @default(DISABLED)
  adminCommands         Json?
  
  // Relation
  sellerId              String              @unique
  seller                SellerAccount       @relation(...)
  
  // Timestamps
  createdAt             DateTime            @default(now())
  updatedAt             DateTime            @updatedAt
  submittedAt           DateTime?
  approvedAt            DateTime?
  rejectedAt            DateTime?
  
  @@index([partnerId])
  @@index([storeId])
  @@index([status])
  @@index([bankId])
  @@index([branchId])
  @@index([accountNumber])
  @@map("bank_details")
}
```

### BankDetailsStatus Enum

```prisma
enum BankDetailsStatus {
  ACTIVE              // Currently editable (when business details is PENDING)
  DISABLED            // Not yet accessible (initial state)
  PENDING             // Submitted for admin review
  APPROVED            // Admin approved
  REJECTED            // Admin rejected
}
```

### Migration

**Migration Name:** `20251216084744_add_bank_details`

**Key Changes:**
- Created `BankDetailsStatus` enum
- Created `bank_details` table
- Added foreign key to `banks` table
- Added foreign key to `branches` table
- Added unique constraint on `accountNumber`
- Added indexes for performance

---

## API Endpoints

### Base URL
```
/partners/ecommerce/registration/bank-details
```

### 1. Get Bank Details
**Endpoint:** `GET /partners/ecommerce/registration/bank-details`

**Authentication:** Required (JWT Bearer Token)

**Description:** Retrieves bank details for the authenticated seller

**Response:**
```json
{
  "id": "clxxx",
  "partnerId": "PP-LK-EC-00000001",
  "storeId": "PTS-LK-EC-00000001",
  "accountHolderName": "John Doe",
  "accountNumber": "123456789012",
  "bankId": "clxxx",
  "bankName": "Bank of Ceylon",
  "bankCode": "7010",
  "branchId": "clxxx",
  "branchName": "Colombo Fort Branch",
  "branchCode": "001",
  "bankStatementUrl": "https://portal-lk-bucket.s3.amazonaws.com/...",
  "status": "PENDING",
  "adminCommands": null,
  "createdAt": "2025-12-16T08:47:44.000Z",
  "updatedAt": "2025-12-16T08:50:00.000Z",
  "submittedAt": "2025-12-16T08:50:00.000Z",
  "approvedAt": null,
  "rejectedAt": null
}
```

**Error Responses:**
- `401 Unauthorized` - Invalid or missing JWT token
- `404 Not Found` - Bank details not found for seller

---

### 2. Submit Bank Details
**Endpoint:** `POST /partners/ecommerce/registration/bank-details/submit`

**Authentication:** Required (JWT Bearer Token)

**Content-Type:** `multipart/form-data`

**Request Body:**
```
accountHolderName: "John Doe"                    (string, required)
accountNumber: "123456789012"                    (string, required, unique)
bankId: "clxxx"                                  (string, required, UUID)
branchId: "clxxx"                                (string, required, UUID)
bankStatement: (file, required, max 10MB)
```

**Validation Rules:**
- Account holder name: Required, max 200 characters
- Account number: Required, max 50 characters, must be unique
- Bank ID: Required, must exist in banks table
- Branch ID: Required, must belong to selected bank
- Bank statement: Required, JPEG/PNG/WEBP/PDF only, max 10MB

**Success Response:** `200 OK`
```json
{
  "id": "clxxx",
  "partnerId": "PP-LK-EC-00000001",
  "storeId": "PTS-LK-EC-00000001",
  "accountHolderName": "John Doe",
  "accountNumber": "123456789012",
  "bankId": "clxxx",
  "bankName": "Bank of Ceylon",
  "bankCode": "7010",
  "branchId": "clxxx",
  "branchName": "Colombo Fort Branch",
  "branchCode": "001",
  "bankStatementUrl": "https://portal-lk-bucket.s3.amazonaws.com/...",
  "status": "PENDING",
  "createdAt": "2025-12-16T08:47:44.000Z",
  "updatedAt": "2025-12-16T08:50:00.000Z",
  "submittedAt": "2025-12-16T08:50:00.000Z"
}
```

**Error Responses:**
- `400 Bad Request` - Validation failed
  - Missing required fields
  - Invalid file type or size
  - Account number already exists
  - Invalid bank or branch selection
  - Status not ACTIVE or REJECTED
- `401 Unauthorized` - Invalid or missing JWT token
- `404 Not Found` - Bank details, bank, or branch not found
- `409 Conflict` - Account number already registered

**Example Error:**
```json
{
  "statusCode": 409,
  "message": "Unable to register this account number",
  "error": "Conflict"
}
```

---

## Auto-Creation & Auto-Activation Flow

### 1. Auto-Creation (During Seller Signup)

**When:** Seller completes signup (Step 4 of authentication)

**Service:** `SellerAuthService.verifyEmailAndComplete()`

**Implementation:**
```typescript
// 1. Create seller account
// 2. Initialize store (ACTIVE status)
// 3. Create business details (DISABLED status)
// 4. Create bank details (DISABLED status)
await this.bankDetailsService.createBankDetailsDisabled(
    seller.id,
    partnerId,
    store.storeId
);
```

**Result:**
- Empty bank details record created
- Status: `DISABLED`
- All fields: `null` (except IDs)
- Seller **cannot** access or edit yet

---

### 2. Auto-Activation (When Business Details Submitted)

**When:** Seller submits business details successfully

**Service:** `BusinessDetailsService.submitBusinessDetails()`

**Implementation:**
```typescript
// After business details updated to PENDING
await this.bankDetailsService.initializeBankDetails(sellerId);
```

**Logic:**
```typescript
// Only activate if currently DISABLED
if (bankDetails.status === BankDetailsStatus.DISABLED) {
    await this.prisma.bankDetails.update({
        where: { sellerId },
        data: { status: BankDetailsStatus.ACTIVE }
    });
}
```

**Result:**
- Status changes: `DISABLED` → `ACTIVE`
- Seller can now access and submit bank details

---

## Status Workflow

```
┌──────────┐
│ DISABLED │ ← Created during signup
└─────┬────┘
      │ Business details submitted
      ▼
┌──────────┐
│  ACTIVE  │ ← Seller can now edit
└─────┬────┘
      │ Seller submits bank details
      ▼
┌──────────┐
│ PENDING  │ ← Waiting for admin review
└─────┬────┘
      │
      ├─── Admin approves ──→ ┌──────────┐
      │                       │ APPROVED │
      │                       └──────────┘
      │
      └─── Admin rejects ──→ ┌──────────┐
                              │ REJECTED │ ← Can resubmit
                              └──────────┘
```

### Status Descriptions

| Status | Description | Seller Actions | Admin Actions |
|--------|-------------|----------------|---------------|
| **DISABLED** | Initial state, not accessible | None | None |
| **ACTIVE** | Editable by seller | Submit bank details | None |
| **PENDING** | Under admin review | View only | Approve/Reject |
| **APPROVED** | Admin approved | View only | Update later |
| **REJECTED** | Admin rejected | Resubmit | None |

### Status Transitions

| From | To | Trigger | Action |
|------|------|---------|--------|
| DISABLED | ACTIVE | Business details submitted | Auto-activation |
| ACTIVE | PENDING | Seller submits | Service validation |
| REJECTED | PENDING | Seller resubmits | Service validation |
| PENDING | APPROVED | Admin approves | Admin panel (future) |
| PENDING | REJECTED | Admin rejects | Admin panel (future) |

---

## Validation Rules

### Field Validations

#### Account Holder Name
- ✅ Required
- ✅ String type
- ✅ Maximum 200 characters
- ❌ Cannot be empty or whitespace only

#### Account Number
- ✅ Required
- ✅ String type
- ✅ Maximum 50 characters
- ✅ **Must be unique** across all sellers
- ❌ Cannot be duplicate

#### Bank ID
- ✅ Required
- ✅ Must exist in `banks` table
- ✅ Foreign key validation

#### Branch ID
- ✅ Required
- ✅ Must exist in `branches` table
- ✅ **Must belong to the selected bank**
- ✅ Foreign key validation

#### Bank Statement
- ✅ Required
- ✅ File type: JPEG, PNG, WEBP, PDF
- ✅ Maximum size: 10MB
- ❌ Cannot be missing

### Business Logic Validations

#### Status Check
```typescript
if (bankDetails.status !== BankDetailsStatus.ACTIVE && 
    bankDetails.status !== BankDetailsStatus.REJECTED) {
    throw BadRequestException(
        'Cannot submit bank details. Status must be ACTIVE or REJECTED.'
    );
}
```

#### Bank-Branch Relationship
```typescript
const branch = await this.prisma.branch.findFirst({
    where: {
        id: dto.branchId,
        bankId: dto.bankId,  // Must match selected bank
    },
});

if (!branch) {
    throw BadRequestException(
        'Invalid branch selected for the chosen bank'
    );
}
```

#### Account Number Uniqueness
```typescript
const existingAccount = await this.prisma.bankDetails.findFirst({
    where: {
        accountNumber: dto.accountNumber,
        NOT: {
            sellerId: sellerId,  // Exclude current seller
        },
    },
});

if (existingAccount) {
    throw ConflictException(
        'Unable to register this account number'
    );
}
```

---

## File Upload Specification

### S3 Bucket Structure

```
portal-lk-bucket/
└── Ecommerce/
    └── Private/
        └── Seller/
            └── Account/
                └── Bank Statement/
                    └── {partnerId}/
                        └── {timestamp}-{random}.{ext}
```

**Example Path:**
```
portal-lk-bucket/Ecommerce/Private/Seller/Account/Bank Statement/PP-LK-EC-00000001/1734342600000-a1b2c3d4e5f6g7h8.pdf
```

### File Validation

**Allowed MIME Types:**
- `image/jpeg`
- `image/jpg`
- `image/png`
- `image/webp`
- `application/pdf`

**Size Limit:** 10MB (10,485,760 bytes)

**ACL:** Private (not publicly accessible)

### Upload Implementation

**Service:** `S3Service.uploadBankStatement()`

```typescript
async uploadBankStatement(
    file: Express.Multer.File, 
    partnerId: string
): Promise<string> {
    // 1. Validate file type and size
    this.validateFile(file);
    
    // 2. Generate unique filename
    const fileName = this.generateFileName(file.originalname);
    
    // 3. Construct S3 key
    const key = `Ecommerce/Private/Seller/Account/Bank Statement/${partnerId}/${fileName}`;
    
    // 4. Upload to S3
    await this.s3Client.send(new PutObjectCommand({
        Bucket: this.bucketName,
        Key: key,
        Body: file.buffer,
        ContentType: file.mimetype,
        ACL: 'private',
    }));
    
    // 5. Return full URL
    return `https://${this.bucketName}.s3.${this.region}.amazonaws.com/${key}`;
}
```

---

## Integration Points

### 1. Seller Authentication (`SellerAuthService`)

**File:** `src/partners-auth/ecommerce/services/seller-auth.service.ts`

**Integration:** Auto-creation during signup

**Modified Method:** `verifyEmailAndComplete()`

```typescript
// After store initialization
await this.bankDetailsService.createBankDetailsDisabled(
    seller.id,
    partnerId,
    store.storeId
);
```

**Module Import:**
```typescript
// ecommerce-auth.module.ts
imports: [
    BankDetailsModule,  // Added
    StoreDetailsModule,
    BusinessDetailsModule,
]
```

---

### 2. Business Details (`BusinessDetailsService`)

**File:** `src/partner-registration/ecommerce/business-details/services/business-details.service.ts`

**Integration:** Auto-activation when business details submitted

**Modified Method:** `submitBusinessDetails()`

```typescript
// After business details updated to PENDING
await this.bankDetailsService.initializeBankDetails(sellerId);
```

**Module Import:**
```typescript
// business-details.module.ts
imports: [
    forwardRef(() => BankDetailsModule),  // Added
]

constructor(
    @Inject(forwardRef(() => BankDetailsService))
    private bankDetailsService: BankDetailsService,
)
```

**Note:** Uses `forwardRef()` to resolve circular dependency

---

### 3. Registration Status API (`StoreDetailsService`)

**File:** `src/partner-registration/ecommerce/store-details/services/store-details.service.ts`

**Integration:** Include bank details in registration status

**Modified Method:** `getRegistrationStatus()`

**Added to Response:**
```typescript
bankDetailsStatus: {
    isInitialized: !!seller.bankDetails,
    accountNumber: seller.bankDetails?.accountNumber || null,
    status: seller.bankDetails?.status || null,
    submittedAt: seller.bankDetails?.submittedAt || null,
    approvedAt: seller.bankDetails?.approvedAt || null,
    rejectedAt: seller.bankDetails?.rejectedAt || null,
}
```

**Next Step Logic:**
```typescript
else if (seller.businessDetails.status === 'APPROVED') {
    // Check bank details status
    if (!seller.bankDetails || seller.bankDetails.status === 'DISABLED') {
        nextStep = 'WAITING_FOR_BANK_DETAILS_ACTIVATION';
    } else if (seller.bankDetails.status === 'ACTIVE' && !seller.bankDetails.accountNumber) {
        nextStep = 'SUBMIT_BANK_DETAILS';
    } else if (seller.bankDetails.status === 'REJECTED') {
        nextStep = 'RESUBMIT_BANK_DETAILS';
    } else if (seller.bankDetails.status === 'PENDING') {
        nextStep = 'WAITING_FOR_BANK_APPROVAL';
    } else if (seller.bankDetails.status === 'APPROVED') {
        nextStep = 'COMPLETE_NEXT_REGISTRATION_STEP'; // Address details, etc.
    }
}
```

---

### 4. S3 Service (`S3Service`)

**File:** `src/common/services/s3.service.ts`

**Integration:** Added bank statement upload method

**New Method:** `uploadBankStatement()`

**Bucket Structure Updated:**
```typescript
/**
 * portal-lk-bucket/
 * └── Ecommerce/
 *     └── Private/
 *         └── Seller/
 *             └── Account/
 *                 ├── Business Registration Certificate/
 *                 ├── Bank Statement/          // NEW
 *                 └── ID/
 */
```

---

## Testing

### Test Scenarios

#### 1. Auto-Creation Test
**Steps:**
1. Complete seller signup (4-step process)
2. Verify bank details created with DISABLED status
3. Check all fields are null except IDs

**Expected Result:**
```json
{
  "status": "DISABLED",
  "accountHolderName": null,
  "accountNumber": null,
  "bankId": null,
  "branchId": null,
  "bankStatementUrl": null
}
```

---

#### 2. Auto-Activation Test
**Steps:**
1. Submit business details successfully
2. Check bank details status changed to ACTIVE

**Expected Result:**
```json
{
  "status": "ACTIVE"  // Changed from DISABLED
}
```

---

#### 3. Submit Bank Details Test
**Steps:**
1. Login as seller
2. GET `/partners/ecommerce/registration/bank-details`
3. Verify status is ACTIVE
4. Select bank from master data
5. Select branch for that bank
6. Upload bank statement (PDF, <10MB)
7. POST `/partners/ecommerce/registration/bank-details/submit`

**Expected Result:**
```json
{
  "status": "PENDING",
  "accountHolderName": "John Doe",
  "accountNumber": "123456789012",
  "bankName": "Bank of Ceylon",
  "branchName": "Colombo Fort Branch",
  "bankStatementUrl": "https://...",
  "submittedAt": "2025-12-16T08:50:00.000Z"
}
```

---

#### 4. Validation Tests

**Test 4.1: Missing Required Fields**
```bash
POST /partners/ecommerce/registration/bank-details/submit
Content-Type: multipart/form-data

accountHolderName: "John Doe"
# Missing accountNumber, bankId, branchId, bankStatement
```

**Expected:** `400 Bad Request` - Validation errors for missing fields

---

**Test 4.2: Duplicate Account Number**
```bash
POST /partners/ecommerce/registration/bank-details/submit
Content-Type: multipart/form-data

accountNumber: "123456789012"  # Already used by another seller
```

**Expected:** `409 Conflict` - "Unable to register this account number"

---

**Test 4.3: Invalid Branch for Bank**
```bash
POST /partners/ecommerce/registration/bank-details/submit
Content-Type: multipart/form-data

bankId: "bank-1-id"      # Bank of Ceylon
branchId: "branch-5-id"  # Branch belongs to different bank
```

**Expected:** `400 Bad Request` - "Invalid branch selected for the chosen bank"

---

**Test 4.4: File Size Exceeded**
```bash
POST /partners/ecommerce/registration/bank-details/submit
Content-Type: multipart/form-data

bankStatement: (file > 10MB)
```

**Expected:** `400 Bad Request` - "File size must be under 10MB"

---

**Test 4.5: Invalid File Type**
```bash
POST /partners/ecommerce/registration/bank-details/submit
Content-Type: multipart/form-data

bankStatement: document.docx  # Not allowed
```

**Expected:** `400 Bad Request` - "Invalid file type. Only JPEG, PNG, WEBP, and PDF files are allowed"

---

**Test 4.6: Submit When Status is PENDING**
```bash
# Bank details already submitted (status = PENDING)
POST /partners/ecommerce/registration/bank-details/submit
```

**Expected:** `400 Bad Request` - "Cannot submit bank details. Current status: PENDING"

---

#### 5. Registration Status Test
**Steps:**
1. GET `/partner/registration/ecommerce/store/status`

**Expected Result:**
```json
{
  "storeDetailsStatus": {
    "status": "APPROVED"
  },
  "businessDetailsStatus": {
    "status": "APPROVED"
  },
  "bankDetailsStatus": {
    "isInitialized": true,
    "accountNumber": "123456789012",
    "status": "PENDING",
    "submittedAt": "2025-12-16T08:50:00.000Z"
  },
  "overallStatus": {
    "nextStep": "WAITING_FOR_BANK_APPROVAL"
  }
}
```

---

## Summary

### Implementation Checklist

- [x] Database schema and migration
- [x] Prisma model with relationships
- [x] BankDetailsStatus enum
- [x] BankDetailsService with all methods
- [x] BankDetailsController with 2 endpoints
- [x] BankDetailsModule
- [x] S3 bank statement upload
- [x] Auto-creation during signup
- [x] Auto-activation on business details submit
- [x] Integration with registration status API
- [x] JWT authentication
- [x] Validation (all fields, uniqueness, file)
- [x] Error handling
- [x] Module dependencies (including forwardRef)
- [x] Build successful
- [x] Server running
- [x] Endpoints registered

### API Endpoints Summary

| Method | Endpoint | Auth | Purpose |
|--------|----------|------|---------|
| GET | `/partners/ecommerce/registration/bank-details` | JWT | Get bank details |
| POST | `/partners/ecommerce/registration/bank-details/submit` | JWT | Submit bank details |

### Next Steps (Future)

1. **Admin Panel** - Approve/reject functionality
2. **Address Details** - Step 4 of registration
3. **Edit After Approval** - Allow sellers to update approved bank details
4. **Bank Statement Verification** - OCR or manual verification tools
5. **Audit Log** - Track all changes to bank details

---

**Document Version:** 1.0.0  
**Last Updated:** December 16, 2025  
**Implementation Status:** ✅ Complete
