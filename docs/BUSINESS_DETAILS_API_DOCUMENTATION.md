# Business Details API Documentation

Complete API reference for seller business details registration (Step 2 of seller registration).

---

## Table of Contents

1. [Overview](#overview)
2. [Business Details Flow](#business-details-flow)
3. [Business Types](#business-types)
4. [Status Management](#status-management)
5. [API Endpoints](#api-endpoints)
6. [Data Models](#data-models)
7. [File Upload Guidelines](#file-upload-guidelines)
8. [Testing Examples](#testing-examples)

---

## Overview

After completing store details registration, sellers must submit their business information. The system supports two business types:
- **Local Seller**: Individual sellers or freelancers
- **Company**: Registered businesses

### Key Features

- ✅ **Two Business Types** - Local Seller or Company
- ✅ **WhatsApp Verification** - Required for both seller and business contact
- ✅ **Document Upload** - NIC/Passport/Business certificates via S3
- ✅ **Validation** - Conditional validation based on business type
- ✅ **Status Workflow** - DISABLED → ACTIVE → PENDING → APPROVED/REJECTED
- ✅ **Auto-Activation** - Automatically activated when store becomes PENDING

---

## Business Details Flow

```
┌─────────────────────────────────────────────────────────────────────┐
│                  BUSINESS DETAILS REGISTRATION FLOW                 │
├─────────────────────────────────────────────────────────────────────┤
│                                                                     │
│  After Store Details Submitted (Store Status → PENDING)             │
│                          │                                          │
│                          ▼                                          │
│  ✅ BUSINESS DETAILS AUTO-ACTIVATED                                 │
│  ├── Triggered: When Store status changes to PENDING                │
│  ├── Status: DISABLED → ACTIVE                                      │
│  └── Access: Seller can now access business details endpoints       │
│                          │                                          │
│                          ▼                                          │
│  Step 1: SELECT BUSINESS TYPE                                       │
│  ├── Options: LOCAL_SELLER or COMPANY                               │
│  └── Required: Must select one before proceeding                    │
│                          │                                          │
│                          ▼                                          │
│  ┌────────────────────┐          ┌──────────────────────┐          │
│  │  LOCAL SELLER      │          │  COMPANY             │          │
│  ├────────────────────┤          ├──────────────────────┤          │
│  │ 1. Full Name       │          │ 1. Legal Name        │          │
│  │ 2. WhatsApp        │          │ 2. Legal Form        │          │
│  │    Verify OTP      │          │ 3. Reg. Number       │          │
│  │ 3. ID Type         │          │ 4. Reg. Certificate  │          │
│  │    (NIC/Passport)  │          │ 5. PIC Full Name     │          │
│  │ 4. ID Number       │          │ 6. Business WhatsApp │          │
│  │ 5. ID Images       │          │    Verify OTP        │          │
│  │    Upload          │          │ 7. PIC ID Type       │          │
│  └────────────────────┘          │    (NIC/Passport)    │          │
│                                  │ 8. PIC ID Number     │          │
│                                  │ 9. PIC ID Images     │          │
│                                  │    Upload            │          │
│                                  └──────────────────────┘          │
│                          │                                          │
│                          ▼                                          │
│  Step 2: VERIFY WHATSAPP                                            │
│  ├── Send OTP to WhatsApp number                                    │
│  ├── Verify 6-digit OTP code                                        │
│  └── Mark as verified (required before submission)                  │
│                          │                                          │
│                          ▼                                          │
│  Step 3: UPLOAD DOCUMENTS                                           │
│  ├── File Size: Max 10MB per file                                   │
│  ├── Formats: JPEG, PNG, WEBP, PDF                                  │
│  ├── Storage: AWS S3 (private bucket)                               │
│  └── Validation: File type and size checked                         │
│                          │                                          │
│                          ▼                                          │
│  Step 4: SUBMIT FOR REVIEW                                          │
│  ├── Validation: All required fields filled                         │
│  ├── Validation: WhatsApp verified                                  │
│  ├── Validation: Documents uploaded                                 │
│  ├── Action: Save to database                                       │
│  └── Status: ACTIVE → PENDING                                       │
│                          │                                          │
│                          ▼                                          │
│  Step 5: ADMIN REVIEW                                               │
│  ├── Admin checks all information                                   │
│  ├── Admin verifies documents                                       │
│  └── Status: PENDING → APPROVED or REJECTED                         │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
```

---

## Business Types

### LOCAL_SELLER

For individual sellers or freelancers in Sri Lanka.

**Required Fields:**
- Full Name (max 100 characters)
- WhatsApp Number (9 digits, starts with 7, must be verified)
- ID Type (NIC or PASSPORT)
- ID Number:
  - **NIC**: 9 digits + V/X OR 12 digits
  - **Passport**: Up to 20 characters
- ID Documents:
  - **If NIC**: Front side image + Back side image
  - **If Passport**: Passport image

**Validation Rules:**
- WhatsApp number must be unique (not used by other sellers or users)
- NIC number must be unique (not used by other sellers)
- Passport number must be unique (not used by other sellers)
- WhatsApp number must be verified via OTP before submission
- All document files must be under 10MB

---

### COMPANY

For registered businesses in Sri Lanka.

**Required Fields:**
- Legal Name (max 200 characters, must be unique)
- Legal Form (max 100 characters)
- Business Registration Number (max 50 characters, must be unique)
- Business Registration Certificate (PDF/Image file)
- Person in Charge (PIC) Full Name (max 100 characters)
- Business WhatsApp Number (9 digits, starts with 7, must be verified)
- PIC ID Type (NIC or PASSPORT)
- PIC ID Number:
  - **NIC**: 9 digits + V/X OR 12 digits
  - **Passport**: Up to 20 characters
- PIC ID Documents:
  - **If NIC**: Front side image + Back side image
  - **If Passport**: Passport image

**Validation Rules:**
- Legal name must be unique
- Business registration number must be unique
- Business WhatsApp number must be unique and verified
- All document files must be under 10MB
- Business registration certificate is mandatory

---

## Status Management

### Business Details Status Workflow

| Status | Description | Can Edit? | Next Actions |
|--------|-------------|-----------|--------------|
| `DISABLED` | Initial state, not yet accessible | ❌ No | Activated when store becomes PENDING |
| `ACTIVE` | Ready for seller to fill in details | ✅ Yes | Fill details and submit |
| `PENDING` | Submitted, awaiting admin review | ❌ No | Admin approves or rejects |
| `APPROVED` | Admin approved | ❌ No | Proceed to next registration step |
| `REJECTED` | Admin rejected | ✅ Yes | Resubmit with corrections |

### Trigger Rules

1. **DISABLED → ACTIVE**: When Store status changes from ACTIVE to PENDING
2. **ACTIVE → PENDING**: When seller submits business details
3. **PENDING → APPROVED**: When admin approves
4. **PENDING → REJECTED**: When admin rejects

---

## API Endpoints

### Base URL

```
http://localhost:3000/partner/registration/ecommerce/business-details
```

All endpoints require seller JWT authentication.

### Business Details Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/` | Get business details |
| POST | `/submit` | Submit business details with documents |
| POST | `/whatsapp/send-otp` | Send OTP to WhatsApp number |
| POST | `/whatsapp/verify-otp` | Verify WhatsApp OTP |
| POST | `/whatsapp/resend-otp` | Resend WhatsApp OTP |

---

### Get Business Details

**GET** `/partner/registration/ecommerce/business-details`

Retrieves business details for the authenticated seller.

#### Headers

```
Authorization: Bearer <JWT_TOKEN>
```

#### Success Response (200 OK)

```json
{
  "success": true,
  "message": "Business details retrieved successfully",
  "data": {
    "id": "cm4xyz...",
    "partnerId": "PP-LK-EC-7G92KX34",
    "storeId": "PTS-LK-EC-7G92KX34",
    "businessType": "LOCAL_SELLER",
    "sellerFullName": "John Doe",
    "sellerIdType": "NIC",
    "sellerNicNumber": "199512345678",
    "sellerPassportNumber": null,
    "sellerNicFrontUrl": "https://portal-lk-bucket.s3.ap-southeast-1.amazonaws.com/...",
    "sellerNicBackUrl": "https://portal-lk-bucket.s3.ap-southeast-1.amazonaws.com/...",
    "sellerPassportUrl": null,
    "sellerWhatsappNumber": "771234567",
    "sellerWhatsappVerified": true,
    "legalName": null,
    "legalForm": null,
    "businessRegistrationNumber": null,
    "businessRegistrationCertUrl": null,
    "picFullName": null,
    "picIdType": null,
    "picNicNumber": null,
    "picPassportNumber": null,
    "picNicFrontUrl": null,
    "picNicBackUrl": null,
    "picPassportUrl": null,
    "businessWhatsappNumber": null,
    "businessWhatsappVerified": false,
    "status": "APPROVED",
    "createdAt": "2025-12-10T08:00:00.000Z",
    "updatedAt": "2025-12-10T09:00:00.000Z",
    "submittedAt": "2025-12-10T08:30:00.000Z",
    "approvedAt": "2025-12-10T09:00:00.000Z",
    "rejectedAt": null
  }
}
```

#### Response When Not Initialized

```json
{
  "success": true,
  "message": "Business details not initialized",
  "data": null
}
```

---

### Submit Business Details

**POST** `/partner/registration/ecommerce/business-details/submit`

Submits business details with file uploads. Uses `multipart/form-data` for file uploads.

#### Headers

```
Authorization: Bearer <JWT_TOKEN>
Content-Type: multipart/form-data
```

#### Request Body (Form Data)

**For LOCAL_SELLER:**

| Field Name | Type | Required | Description |
|------------|------|----------|-------------|
| `businessType` | string | ✅ Yes | "LOCAL_SELLER" |
| `sellerFullName` | string | ✅ Yes | Full name (max 100 chars) |
| `sellerWhatsappNumber` | string | ✅ Yes | 9 digits starting with 7 |
| `sellerIdType` | string | ✅ Yes | "NIC" or "PASSPORT" |
| `sellerNicNumber` | string | If NIC | 9 digits + V/X or 12 digits |
| `sellerPassportNumber` | string | If Passport | Up to 20 characters |
| `sellerNicFront` | file | If NIC | Front side image (max 10MB) |
| `sellerNicBack` | file | If NIC | Back side image (max 10MB) |
| `sellerPassport` | file | If Passport | Passport image (max 10MB) |

**For COMPANY:**

| Field Name | Type | Required | Description |
|------------|------|----------|-------------|
| `businessType` | string | ✅ Yes | "COMPANY" |
| `legalName` | string | ✅ Yes | Legal name (max 200 chars) |
| `legalForm` | string | ✅ Yes | Legal form (max 100 chars) |
| `businessRegistrationNumber` | string | ✅ Yes | Reg number (max 50 chars) |
| `businessRegistrationCert` | file | ✅ Yes | Certificate (max 10MB) |
| `picFullName` | string | ✅ Yes | PIC name (max 100 chars) |
| `businessWhatsappNumber` | string | ✅ Yes | 9 digits starting with 7 |
| `picIdType` | string | ✅ Yes | "NIC" or "PASSPORT" |
| `picNicNumber` | string | If NIC | 9 digits + V/X or 12 digits |
| `picPassportNumber` | string | If Passport | Up to 20 characters |
| `picNicFront` | file | If NIC | Front side image (max 10MB) |
| `picNicBack` | file | If NIC | Back side image (max 10MB) |
| `picPassport` | file | If Passport | Passport image (max 10MB) |

#### Success Response (200 OK)

```json
{
  "success": true,
  "message": "Business details submitted successfully. Awaiting admin approval.",
  "data": {
    "id": "cm4xyz...",
    "partnerId": "PP-LK-EC-7G92KX34",
    "storeId": "PTS-LK-EC-7G92KX34",
    "businessType": "LOCAL_SELLER",
    "status": "PENDING",
    "sellerFullName": "John Doe",
    "sellerWhatsappNumber": "771234567",
    "sellerWhatsappVerified": true,
    "sellerIdType": "NIC",
    "sellerNicNumber": "199512345678",
    "sellerNicFrontUrl": "https://...",
    "sellerNicBackUrl": "https://...",
    "submittedAt": "2025-12-10T08:30:00.000Z",
    "approvedAt": null,
    "rejectedAt": null
  }
}
```

#### Error Responses

| Status | Error | Description |
|--------|-------|-------------|
| 400 | Please select business type | Business type not provided |
| 400 | WhatsApp number must be verified before submitting | WhatsApp OTP not verified |
| 400 | NIC front side image is required | Missing NIC front image |
| 400 | File size must be under 10MB | File too large |
| 400 | Cannot submit business details. Current status: PENDING | Already submitted |
| 404 | Business details not initialized | Not initialized yet |
| 409 | This NIC number is already registered | Duplicate NIC |
| 409 | Unable to register this WhatsApp number | Duplicate WhatsApp |
| 409 | Unable to register this legal name | Duplicate company name |

---

### Send WhatsApp OTP

**POST** `/partner/registration/ecommerce/business-details/whatsapp/send-otp`

Sends OTP to WhatsApp number for verification.

#### Headers

```
Authorization: Bearer <JWT_TOKEN>
```

#### Request Body

```json
{
  "whatsappNumber": "771234567"
}
```

#### Validation Rules

| Field | Rules |
|-------|-------|
| `whatsappNumber` | Required, 9 digits, starts with 7 |

#### Success Response (200 OK)

```json
{
  "success": true,
  "message": "OTP sent successfully to your WhatsApp number",
  "whatsappNumber": "771234567",
  "expiresAt": "2025-12-10T08:05:00.000Z",
  "resendCooldown": 60
}
```

#### Error Responses

| Status | Error | Description |
|--------|-------|-------------|
| 400 | Invalid WhatsApp number format | Format validation failed |
| 409 | Unable to register this WhatsApp number | Already used by another seller or user |

---

### Verify WhatsApp OTP

**POST** `/partner/registration/ecommerce/business-details/whatsapp/verify-otp`

Verifies the OTP sent to WhatsApp number.

#### Headers

```
Authorization: Bearer <JWT_TOKEN>
```

#### Request Body

```json
{
  "whatsappNumber": "771234567",
  "code": "123456"
}
```

#### Validation Rules

| Field | Rules |
|-------|-------|
| `whatsappNumber` | Required, 9 digits, starts with 7 |
| `code` | Required, exactly 6 digits |

#### Success Response (200 OK)

```json
{
  "success": true,
  "message": "WhatsApp number verified successfully",
  "whatsappNumber": "771234567"
}
```

#### Error Responses

| Status | Error | Description |
|--------|-------|-------------|
| 400 | Invalid OTP code | Code doesn't match or already used |
| 400 | The code you entered has expired | OTP expired (> 5 minutes) |

---

### Resend WhatsApp OTP

**POST** `/partner/registration/ecommerce/business-details/whatsapp/resend-otp`

Resends OTP to WhatsApp number. Subject to 60-second cooldown.

#### Headers

```
Authorization: Bearer <JWT_TOKEN>
```

#### Request Body

```json
{
  "whatsappNumber": "771234567"
}
```

#### Success Response (200 OK)

```json
{
  "success": true,
  "message": "OTP resent to your WhatsApp number",
  "whatsappNumber": "771234567",
  "expiresAt": "2025-12-10T08:10:00.000Z",
  "resendCooldown": 60
}
```

#### Error Responses

| Status | Error | Description |
|--------|-------|-------------|
| 400 | Please wait X seconds before requesting a new code | Cooldown active |

---

## Data Models

### BusinessDetails

```typescript
{
  id: string;                          // Internal CUID
  partnerId: string;                   // PP-LK-EC-XXXXXXXX (unique)
  storeId: string;                     // PTS-LK-EC-XXXXXXXX (unique)
  businessType: BusinessType | null;   // LOCAL_SELLER or COMPANY
  
  // Local Seller Fields
  sellerFullName: string | null;
  sellerIdType: IdType | null;         // NIC or PASSPORT
  sellerNicNumber: string | null;      // Unique
  sellerPassportNumber: string | null; // Unique
  sellerNicFrontUrl: string | null;    // S3 URL
  sellerNicBackUrl: string | null;     // S3 URL
  sellerPassportUrl: string | null;    // S3 URL
  sellerWhatsappNumber: string | null; // Unique
  sellerWhatsappVerified: boolean;
  
  // Company Fields
  legalName: string | null;                     // Unique
  legalForm: string | null;
  businessRegistrationNumber: string | null;    // Unique
  businessRegistrationCertUrl: string | null;   // S3 URL
  picFullName: string | null;
  picIdType: IdType | null;                     // NIC or PASSPORT
  picNicNumber: string | null;
  picPassportNumber: string | null;
  picNicFrontUrl: string | null;                // S3 URL
  picNicBackUrl: string | null;                 // S3 URL
  picPassportUrl: string | null;                // S3 URL
  businessWhatsappNumber: string | null;        // Unique
  businessWhatsappVerified: boolean;
  
  // Status
  status: BusinessDetailsStatus;        // DISABLED, ACTIVE, PENDING, APPROVED, REJECTED
  adminCommands: JSON | null;
  
  // Timestamps
  createdAt: DateTime;
  updatedAt: DateTime;
  submittedAt: DateTime | null;
  approvedAt: DateTime | null;
  rejectedAt: DateTime | null;
}
```

### Enums

```typescript
enum BusinessType {
  LOCAL_SELLER  // Individual/Freelancer
  COMPANY       // Registered company
}

enum IdType {
  NIC          // National Identity Card
  PASSPORT     // Passport
}

enum BusinessDetailsStatus {
  DISABLED     // Not yet accessible
  ACTIVE       // Editable by seller
  PENDING      // Awaiting admin review
  APPROVED     // Admin approved
  REJECTED     // Admin rejected
}
```

---

## File Upload Guidelines

### Allowed File Types

- **Images**: JPEG, JPG, PNG, WEBP
- **Documents**: PDF

### File Size Limit

- **Maximum**: 10MB per file

### S3 Bucket Structure

```
portal-lk-bucket/
└── Ecommerce/
    └── Private/
        └── Seller/
            └── Account/
                ├── ID/
                │   └── {partnerId}/
                │       ├── NIC/
                │       │   ├── front-{timestamp}-{random}.jpg
                │       │   └── back-{timestamp}-{random}.jpg
                │       ├── Passport/
                │       │   └── {timestamp}-{random}.jpg
                │       ├── PIC-NIC/
                │       │   ├── front-{timestamp}-{random}.jpg
                │       │   └── back-{timestamp}-{random}.jpg
                │       └── PIC-Passport/
                │           └── {timestamp}-{random}.jpg
                └── Business Registration Certificate/
                    └── {partnerId}/
                        └── {timestamp}-{random}.pdf
```

### File Naming Convention

- **Format**: `{timestamp}-{randomString}.{extension}`
- **Timestamp**: Unix timestamp in milliseconds
- **Random String**: 16 character hexadecimal
- **Example**: `1702387200000-a1b2c3d4e5f67890.jpg`

### Security

- All files are stored with **ACL: private**
- Files are only accessible via **signed URLs**
- Only authenticated sellers can upload files
- File size and type are validated server-side

---

## Testing Examples

### Complete Business Details Flow (cURL)

```bash
# Step 1: Send WhatsApp OTP (Local Seller)
curl -X POST http://localhost:3000/partner/registration/ecommerce/business-details/whatsapp/send-otp \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "whatsappNumber": "771234567"
  }'

# Step 2: Verify WhatsApp OTP
curl -X POST http://localhost:3000/partner/registration/ecommerce/business-details/whatsapp/verify-otp \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "whatsappNumber": "771234567",
    "code": "123456"
  }'

# Step 3: Submit Business Details (Local Seller with NIC)
curl -X POST http://localhost:3000/partner/registration/ecommerce/business-details/submit \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -F "businessType=LOCAL_SELLER" \
  -F "sellerFullName=John Doe" \
  -F "sellerWhatsappNumber=771234567" \
  -F "sellerIdType=NIC" \
  -F "sellerNicNumber=199512345678" \
  -F "sellerNicFront=@/path/to/nic_front.jpg" \
  -F "sellerNicBack=@/path/to/nic_back.jpg"

# Step 4: Get Business Details
curl -X GET http://localhost:3000/partner/registration/ecommerce/business-details \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

### Company Registration Example (cURL)

```bash
# Step 1: Send WhatsApp OTP (Company)
curl -X POST http://localhost:3000/partner/registration/ecommerce/business-details/whatsapp/send-otp \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "whatsappNumber": "772345678"
  }'

# Step 2: Verify WhatsApp OTP
curl -X POST http://localhost:3000/partner/registration/ecommerce/business-details/whatsapp/verify-otp \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "whatsappNumber": "772345678",
    "code": "654321"
  }'

# Step 3: Submit Business Details (Company with PIC NIC)
curl -X POST http://localhost:3000/partner/registration/ecommerce/business-details/submit \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -F "businessType=COMPANY" \
  -F "legalName=ABC (Pvt) Ltd" \
  -F "legalForm=Private Company" \
  -F "businessRegistrationNumber=PV12345" \
  -F "picFullName=Jane Smith" \
  -F "businessWhatsappNumber=772345678" \
  -F "picIdType=NIC" \
  -F "picNicNumber=198812345678" \
  -F "businessRegistrationCert=@/path/to/certificate.pdf" \
  -F "picNicFront=@/path/to/pic_nic_front.jpg" \
  -F "picNicBack=@/path/to/pic_nic_back.jpg"
```

---

## Registration Status API

The registration status endpoint now includes Business Details status.

**GET** `/partner/registration/ecommerce/store/status`

```json
{
  "success": true,
  "message": "Registration status retrieved successfully",
  "data": {
    "partnerId": "PP-LK-EC-7G92KX34",
    "accountStatus": {
      "isCreated": true,
      "createdAt": "2025-12-10T07:00:00.000Z"
    },
    "verificationStatus": {
      "mobileVerified": true,
      "emailVerified": true
    },
    "storeDetailsStatus": {
      "isInitialized": true,
      "storeId": "PTS-LK-EC-7G92KX34",
      "storeName": "My Store",
      "status": "PENDING",
      "submittedAt": "2025-12-10T08:00:00.000Z",
      "approvedAt": null,
      "rejectedAt": null
    },
    "businessDetailsStatus": {
      "isInitialized": true,
      "businessType": "LOCAL_SELLER",
      "status": "ACTIVE",
      "submittedAt": null,
      "approvedAt": null,
      "rejectedAt": null
    },
    "overallStatus": {
      "isRegistrationComplete": false,
      "nextStep": "SUBMIT_BUSINESS_DETAILS"
    }
  }
}
```

### Possible `nextStep` Values

| Value | Description |
|-------|-------------|
| `SUBMIT_BUSINESS_DETAILS` | Business details need to be submitted |
| `RESUBMIT_BUSINESS_DETAILS` | Business details were rejected, need resubmission |
| `WAITING_FOR_BUSINESS_APPROVAL` | Business details submitted, waiting for admin |
| `COMPLETE_NEXT_REGISTRATION_STEP` | Business approved, proceed to next step (Bank Details, etc.) |

---

**API Version:** 1.0.0  
**Last Updated:** December 12, 2025
