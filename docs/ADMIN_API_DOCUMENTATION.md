# Admin API Documentation

## Overview

The Admin API provides endpoints for admin users to manage and review seller registrations. All endpoints require admin authentication.

## Base URL
```
http://localhost:3000/admin
```

## Authentication

### Admin Login

Authenticate with email and password to obtain a JWT token.

**Endpoint:** `POST /admin/auth/login`

**Request Body:**
```json
{
  "email": "admin@portal.lk",
  "password": "Admin@123456"
}
```

**Response (200 OK):**
```json
{
  "message": "Login successful",
  "admin": {
    "adminId": "AD-LK-XXXXXXXX",
    "email": "admin@portal.lk",
    "fullName": "System Administrator",
    "role": "ADMIN",
    "permissions": ["REVIEW_SELLERS", "VIEW_ANALYTICS"]
  },
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
}
```

**Error Response (401 Unauthorized):**
```json
{
  "message": "Incorrect email or password",
  "error": "Unauthorized",
  "statusCode": 401
}
```

### Get Admin Profile

Get the currently logged-in admin's profile.

**Endpoint:** `GET /admin/auth/profile`

**Headers:**
```
Authorization: Bearer <jwt_token>
```

**Response (200 OK):**
```json
{
  "adminId": "AD-LK-XXXXXXXX",
  "email": "admin@portal.lk",
  "mobile": null,
  "fullName": "System Administrator",
  "role": "ADMIN",
  "permissions": ["REVIEW_SELLERS", "VIEW_ANALYTICS"],
  "lastLoginAt": "2025-12-22T10:30:00.000Z",
  "createdAt": "2025-12-22T08:00:00.000Z"
}
```

### Admin Logout

Log out the current admin session. This endpoint logs the logout event on the server side.

**Endpoint:** `POST /admin/auth/logout`

**Headers:**
```
Authorization: Bearer <jwt_token>
```

**Response (200 OK):**
```json
{
  "message": "Logout successful"
}
```

**Error Response (401 Unauthorized):**
```json
{
  "message": "Unauthorized",
  "statusCode": 401
}
```

---


## Seller Management

### List Sellers

Get a paginated list of sellers with optional filters.

**Endpoint:** `GET /admin/sellers`

**Query Parameters:**
| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| status | RegistrationStatus | No | Filter by registration status |
| search | string | No | Search by email, mobile, partner ID, or store name |
| startDate | string | No | Filter sellers who submitted applications on or after this date (ISO date string, e.g., "2024-01-01") |
| endDate | string | No | Filter sellers who submitted applications on or before this date (ISO date string, e.g., "2024-12-31") |
| page | number | No | Page number (default: 1) |
| limit | number | No | Items per page (default: 20, max: 100) |
| sortBy | string | No | Sort field (default: createdAt) |
| sortOrder | 'asc' \| 'desc' | No | Sort order (default: desc) |

**Registration Status Values:**
- `INCOMPLETE` - Seller hasn't submitted all details
- `PENDING` - All details submitted, waiting for review
- `UNDER_REVIEW` - Admin is currently reviewing
- `REJECTED` - Any section rejected (seller needs to resubmit)
- `RESUBMITTED` - Seller resubmitted after rejection
- `APPROVED` - All items approved

**Example Request:**
```
GET /admin/sellers?status=PENDING&page=1&limit=10
GET /admin/sellers?status=PENDING&startDate=2024-01-01&endDate=2024-12-31&page=1&limit=10
GET /admin/sellers?search=john&startDate=2024-01-01&page=1&limit=10
```

**Response (200 OK):**
```json
{
  "sellers": [
    {
      "id": "clxxxxx",
      "partnerId": "PP-LK-EC-12345678",
      "email": "seller@example.com",
      "mobile": "712345678",
      "registrationStatus": "PENDING",
      "sellerName": "John Doe",
      "storeName": "John's Electronics",
      "storeStatus": "PENDING",
      "businessDetailsStatus": "PENDING",
      "bankDetailsStatus": "PENDING",
      "addressDetailsStatus": "APPROVED",
      "createdAt": "2025-12-20T08:00:00.000Z",
      "submittedAt": "2025-12-21T10:30:00.000Z"
    }
  ],
  "pagination": {
    "total": 50,
    "page": 1,
    "limit": 10,
    "totalPages": 5
  }
}
```

### Get Seller Details

Get comprehensive information about a specific seller for review.

**Endpoint:** `GET /admin/sellers/:sellerId`

**Response (200 OK):**
```json
{
  "id": "clxxxxx",
  "partnerId": "PP-LK-EC-12345678",
  "email": "seller@example.com",
  "mobile": "712345678",
  "mobileVerified": true,
  "emailVerified": true,
  "registrationStatus": "PENDING",
  "isRegistrationComplete": false,
  "createdAt": "2025-12-20T08:00:00.000Z",
  
  "store": {
    "id": "clxxxxx",
    "storeId": "PTS-LK-EC-87654321",
    "storeName": "John's Electronics",
    "description": "Quality electronics at affordable prices",
    "categories": [
      { "id": "cat1", "name": "Electronics", "slug": "electronics" }
    ],
    "logo": "https://s3.../logo.png",
    "banner": null,
    "status": "PENDING",
    "submittedAt": "2025-12-21T10:30:00.000Z",
    "storeNameReviewStatus": null,
    "storeNameReviewReasons": [],
    "storeNameCustomReason": null,
    "reviewedBy": null,
    "reviewedAt": null
  },
  
  "businessDetails": {
    "id": "clxxxxx",
    "partnerId": "PP-LK-EC-12345678",
    "storeId": "PTS-LK-EC-87654321",
    "businessType": "LOCAL_SELLER",
    "status": "PENDING",
    "sellerFullName": "John Doe",
    "sellerIdType": "NIC",
    "sellerNicNumber": "199012345678",
    "sellerNicFrontUrl": "https://s3.../nic-front.jpg",
    "sellerNicBackUrl": "https://s3.../nic-back.jpg",
    "sellerWhatsappNumber": "712345678",
    "sellerWhatsappVerified": true,
    "sellerFullNameReviewStatus": null,
    "sellerNicNumberReviewStatus": null,
    "sellerNicFrontReviewStatus": null,
    "sellerNicBackReviewStatus": null
  },
  
  "bankDetails": {
    "id": "clxxxxx",
    "partnerId": "PP-LK-EC-12345678",
    "storeId": "PTS-LK-EC-87654321",
    "accountHolderName": "John Doe",
    "accountNumber": "001234567890",
    "bank": { "id": "bank1", "name": "Bank of Ceylon", "shortName": "BOC" },
    "branch": { "id": "branch1", "name": "Colombo Fort", "branchCode": "001" },
    "bankStatementUrl": "https://s3.../statement.pdf",
    "status": "PENDING",
    "accountHolderNameReviewStatus": null,
    "accountNumberReviewStatus": null,
    "bankStatementReviewStatus": null
  },
  
  "addressDetails": {
    "id": "clxxxxx",
    "businessAddressLine1": "123 Main Street",
    "businessLatitude": 6.927079,
    "businessLongitude": 80.778916,
    "businessCity": { "id": "city1", "name": "Colombo" },
    "status": "PENDING",
    "addressReviewStatus": null,
    "addressRejectReasonId": null,
    "addressCustomReason": null,
    "submittedAt": "2025-12-21T10:30:00.000Z",
    "approvedAt": null
  },
  
  "reviews": [
    {
      "id": "review1",
      "reviewType": "STORE",
      "reviewAction": "REJECTED",
      "overallStatus": "REJECTED",
      "fieldDecisions": {
        "storeName": {
          "status": "REJECTED",
          "reasons": [
            { "id": "clabc123...", "code": "INAPPROPRIATE_NAME", "label": "Inappropriate or offensive name" }
          ],
          "customReason": "Contains prohibited word"
        }
      },
      "admin": { "adminId": "AD-LK-XXXX", "fullName": "Admin User" },
      "createdAt": "2025-12-21T14:00:00.000Z"
    }
  ]
}
```

### Get Seller Status Summary

Quick overview of seller registration status.

**Endpoint:** `GET /admin/sellers/:sellerId/status`

**Response (200 OK):**
```json
{
  "registrationStatus": "PENDING",
  "isRegistrationComplete": false,
  "steps": {
    "store": "PENDING",
    "businessDetails": "PENDING",
    "bankDetails": "PENDING",
    "addressDetails": "PENDING"
  }
}
```

---

## Claim System

The claim system prevents multiple admins from reviewing the same seller simultaneously.

### How It Works

1. **Auto-claim on view** - When admin clicks to view seller details, the seller is automatically claimed to that admin
2. **Status changes to UNDER_REVIEW** - The seller's registration status changes from PENDING/RESUBMITTED to UNDER_REVIEW
3. **Exclusive access** - Other admins cannot view the seller details (blocked with 403 error)
4. **24-hour timeout** - Claims auto-release after 24 hours of inactivity
5. **Filter by "My Claims"** - Admin can filter to see only sellers they have claimed using `?myClaims=true`
6. **Manual release** - Admin can release their claim if they don't want to continue
7. **Super Admin override** - Super Admins can force-release or reassign claims
8. **Auto-clear on complete** - Claim is cleared when review is complete (APPROVED or REJECTED)

### Auto-Claim Flow

When admin views a seller with status `PENDING` or `RESUBMITTED`:

```
GET /admin/sellers/:sellerId
```

The system automatically:
1. Sets `registrationStatus` to `UNDER_REVIEW`
2. Sets `claimedBy` to the admin's ID
3. Sets `claimedByName` to the admin's name
4. Sets `claimedAt` to current timestamp

**Response includes claim info:**
```json
{
  "id": "clxxxxx",
  "registrationStatus": "UNDER_REVIEW",
  "claim": {
    "claimedBy": "admin-uuid",
    "claimedByName": "John Admin",
    "claimedAt": "2025-12-23T10:00:00.000Z",
    "isClaimedByMe": true
  },
  ...
}
```

**If another admin tries to view the same seller (403 Forbidden):**
```json
{
  "message": "This seller is already being reviewed by John Admin",
  "error": "Forbidden",
  "statusCode": 403
}
```

### Claim a Seller

Claim a seller for review. Sets status to `UNDER_REVIEW` and locks to the current admin.

**Note:** This endpoint is optional since auto-claim happens on view. Use this only if you want to claim without viewing full details.

**Endpoint:** `POST /admin/sellers/:sellerId/claim`

**Required Role:** SUPER_ADMIN, ADMIN, MODERATOR

**Response (200 OK):**
```json
{
  "success": true,
  "message": "Seller claimed successfully for review",
  "data": {
    "sellerId": "clxxxxx",
    "claimedBy": "admin-uuid",
    "claimedByName": "John Admin",
    "claimedAt": "2025-12-23T10:00:00.000Z"
  }
}
```

**Error Responses:**

*Seller already claimed (409 Conflict):*
```json
{
  "message": "This seller is already claimed by Jane Admin",
  "error": "Conflict",
  "statusCode": 409
}
```

*Max claims reached (400 Bad Request):*
```json
{
  "message": "You have reached the maximum limit of 20 active claims. Please complete or release some reviews first.",
  "error": "Bad Request",
  "statusCode": 400
}
```

*Invalid status (400 Bad Request):*
```json
{
  "message": "Cannot claim seller with status: APPROVED. Only PENDING or RESUBMITTED sellers can be claimed.",
  "error": "Bad Request",
  "statusCode": 400
}
```

### Release Claim

Release a claim on a seller. Admin can release their own claim, Super Admin can release any claim.

**Endpoint:** `POST /admin/sellers/:sellerId/release`

**Required Role:** SUPER_ADMIN, ADMIN, MODERATOR

**Response (200 OK):**
```json
{
  "success": true,
  "message": "Claim released successfully"
}
```

**Error Response (403 Forbidden):**
```json
{
  "message": "You can only release your own claims. This seller is claimed by Jane Admin",
  "error": "Forbidden",
  "statusCode": 403
}
```

### Reassign Seller (Super Admin Only)

Force reassign a seller to another admin.

**Endpoint:** `POST /admin/sellers/:sellerId/reassign`

**Required Role:** SUPER_ADMIN only

---

## Rejection Reasons Configuration 🔧

Admins can retrieve the list of active rejection reasons used when rejecting specific fields during review. Super Admins can create, update and delete reasons.

### Get Rejection Reasons

Return active rejection reasons grouped by section and field. Each reason includes its unique ID for easy reference.

**Endpoint:** `GET /admin/sellers/config/rejection-reasons`

**Query Parameters:**
| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| section | string | No | Filter by section (STORE, BUSINESS_DETAILS, BANK_DETAILS) |
| fieldName | string | No | Filter by field name within section |

**Required Role:** Any admin with `REVIEW_SELLERS` permission

**Response (200 OK):**
```json
{
  "STORE": {
    "storeName": [
      {
        "id": "clabc123...",
        "code": "INAPPROPRIATE_NAME",
        "label": "Store name contains restricted or offensive words"
      },
      {
        "id": "clabc124...",
        "code": "TRADEMARK_VIOLATION",
        "label": "Store name similar to an existing trademark or brand"
      },
      {
        "id": "clabc125...",
        "code": "MISLEADING_NAME",
        "label": "Store name includes contact info or web links"
      },
      {
        "id": "clabc126...",
        "code": "MISLEADING_NAME",
        "label": "Store name has misleading or prohibited words"
      },
      {
        "id": "clabc127...",
        "code": "SPECIAL_CHARS",
        "label": "Store name has unsupported special characters"
      }
    ]
  },
  "BUSINESS_DETAILS": {
    "businessRegistrationCert": [
      {
        "id": "clabc128...",
        "code": "INCOMPLETE_DOCUMENT",
        "label": "Business registration certificate is incomplete or missing pages"
      },
      {
        "id": "clabc129...",
        "code": "BLURRY_IMAGE",
        "label": "Business registration certificate is unclear or unreadable, please reupload"
      },
      {
        "id": "clabc130...",
        "code": "EXPIRED_DOCUMENT",
        "label": "Business registration certificate is expired"
      },
      {
        "id": "clabc131...",
        "code": "WRONG_DOCUMENT",
        "label": "Unsupported or wrong document uploaded"
      },
      {
        "id": "clabc132...",
        "code": "TAMPERED_DOCUMENT",
        "label": "Business registration certificate appears edited, tampered, or altered"
      }
    ],
    "legalForm": [
      {
        "id": "clabc133...",
        "code": "INVALID_BUSINESS_TYPE",
        "label": "Business type is not eligible for registration"
      },
      {
        "id": "clabc134...",
        "code": "MISMATCH_WITH_CERT",
        "label": "Legal form does not match uploaded business registration certificate"
      }
    ],
    "sellerFullName": [
      {
        "id": "clabc135...",
        "code": "MISMATCH_WITH_ID",
        "label": "Full name does not match uploaded national identity card"
      },
      {
        "id": "clabc136...",
        "code": "INVALID_FORMAT",
        "label": "Name contains unsupported characters"
      }
    ],
    "sellerNicNumber": [
      {
        "id": "clabc137...",
        "code": "MISMATCH_WITH_DOCUMENT",
        "label": "National identity card number does not match uploaded document"
      }
    ],
    "nicFront": [
      {
        "id": "clabc138...",
        "code": "BLURRY_IMAGE",
        "label": "National identity card is unclear or unreadable, please reupload"
      },
      {
        "id": "clabc139...",
        "code": "WRONG_DOCUMENT",
        "label": "Unsupported or wrong document uploaded"
      },
      {
        "id": "clabc140...",
        "code": "EXPIRED_DOCUMENT",
        "label": "National identity card is expired"
      },
      {
        "id": "clabc141...",
        "code": "TAMPERED_DOCUMENT",
        "label": "National identity card appears edited, tampered, or altered"
      }
    ],
    "nicBack": [
      {
        "id": "clabc142...",
        "code": "BLURRY_IMAGE",
        "label": "National identity card is unclear or unreadable, please reupload"
      },
      {
        "id": "clabc143...",
        "code": "WRONG_DOCUMENT",
        "label": "Unsupported or wrong document uploaded"
      },
      {
        "id": "clabc144...",
        "code": "EXPIRED_DOCUMENT",
        "label": "National identity card is expired"
      },
      {
        "id": "clabc145...",
        "code": "TAMPERED_DOCUMENT",
        "label": "National identity card appears edited, tampered, or altered"
      },
      {
        "id": "clabc146...",
        "code": "SAME_SIDE_UPLOADED",
        "label": "Same side of NIC uploaded for both sides"
      }
    ],
    "passport": [
      {
        "id": "clabc147...",
        "code": "BLURRY_IMAGE",
        "label": "Passport is unclear or unreadable, please reupload"
      },
      {
        "id": "clabc148...",
        "code": "WRONG_DOCUMENT",
        "label": "Unsupported or wrong document uploaded"
      },
      {
        "id": "clabc149...",
        "code": "EXPIRED_DOCUMENT",
        "label": "Passport is expired"
      },
      {
        "id": "clabc150...",
        "code": "TAMPERED_DOCUMENT",
        "label": "Passport appears edited, tampered, or altered"
      }
    ],
    "picFullName": [
      {
        "id": "clabc151...",
        "code": "MISMATCH_WITH_ID",
        "label": "Full name does not match uploaded national identity card"
      },
      {
        "id": "clabc152...",
        "code": "INVALID_FORMAT",
        "label": "Name contains unsupported characters"
      }
    ],
    "picNicNumber": [
      {
        "id": "clabc153...",
        "code": "MISMATCH_WITH_DOCUMENT",
        "label": "National identity card number does not match uploaded document"
      }
    ],
    "picNicFront": [
      {
        "id": "clabc154...",
        "code": "BLURRY_IMAGE",
        "label": "National identity card is unclear or unreadable, please reupload"
      },
      {
        "id": "clabc155...",
        "code": "WRONG_DOCUMENT",
        "label": "Unsupported or wrong document uploaded"
      },
      {
        "id": "clabc156...",
        "code": "EXPIRED_DOCUMENT",
        "label": "National identity card is expired"
      },
      {
        "id": "clabc157...",
        "code": "TAMPERED_DOCUMENT",
        "label": "National identity card appears edited, tampered, or altered"
      }
    ],
    "picNicBack": [
      {
        "id": "clabc158...",
        "code": "BLURRY_IMAGE",
        "label": "National identity card is unclear or unreadable, please reupload"
      },
      {
        "id": "clabc159...",
        "code": "WRONG_DOCUMENT",
        "label": "Unsupported or wrong document uploaded"
      },
      {
        "id": "clabc160...",
        "code": "EXPIRED_DOCUMENT",
        "label": "National identity card is expired"
      },
      {
        "id": "clabc161...",
        "code": "TAMPERED_DOCUMENT",
        "label": "National identity card appears edited, tampered, or altered"
      },
      {
        "id": "clabc162...",
        "code": "SAME_SIDE_UPLOADED",
        "label": "Same side of NIC uploaded for both sides"
      }
    ],
    "picPassport": [
      {
        "id": "clabc163...",
        "code": "BLURRY_IMAGE",
        "label": "Passport is unclear or unreadable, please reupload"
      },
      {
        "id": "clabc164...",
        "code": "WRONG_DOCUMENT",
        "label": "Unsupported or wrong document uploaded"
      },
      {
        "id": "clabc165...",
        "code": "EXPIRED_DOCUMENT",
        "label": "Passport is expired"
      },
      {
        "id": "clabc166...",
        "code": "TAMPERED_DOCUMENT",
        "label": "Passport appears edited, tampered, or altered"
      }
    ],
    "picPassportNumber": [
      {
        "id": "clabc167...",
        "code": "MISMATCH_WITH_DOCUMENT",
        "label": "Passport number does not match uploaded document"
      }
    ],
    "sellerPassportNumber": [
      {
        "id": "clabc168...",
        "code": "MISMATCH_WITH_DOCUMENT",
        "label": "Passport number does not match uploaded document"
      }
    ],
    "legalName": [
      {
        "id": "clabc169...",
        "code": "MISMATCH_WITH_CERT",
        "label": "Legal name does not match uploaded business registration certificate"
      }
    ],
    "businessRegistrationNumber": [
      {
        "id": "clabc170...",
        "code": "MISMATCH_WITH_CERT",
        "label": "Business registration number does not match uploaded business registration certificate"
      }
    ]
  },
  "BANK_DETAILS": {
    "accountHolderName": [
      {
        "id": "clabc171...",
        "code": "MISMATCH_WITH_STATEMENT",
        "label": "Account holder name does not match uploaded bank statement"
      },
      {
        "id": "clabc172...",
        "code": "MISMATCH_WITH_ID",
        "label": "Account holder name does not match with a legal name"
      }
    ],
    "accountNumber": [
      {
        "id": "clabc173...",
        "code": "MISMATCH_WITH_STATEMENT",
        "label": "Account number does not match uploaded bank statement"
      }
    ],
    "bankName": [
      {
        "id": "clabc174...",
        "code": "MISMATCH_WITH_STATEMENT",
        "label": "Bank name does not match uploaded bank statement"
      }
    ],
    "bankStatement": [
      {
        "id": "clabc175...",
        "code": "INCOMPLETE_DOCUMENT",
        "label": "Bank statement is incomplete or missing pages"
      },
      {
        "id": "clabc176...",
        "code": "BLURRY_IMAGE",
        "label": "Bank statement is unclear or unreadable, please reupload"
      },
      {
        "id": "clabc177...",
        "code": "WRONG_DOCUMENT",
        "label": "Unsupported or wrong document uploaded"
      },
      {
        "id": "clabc178...",
        "code": "OUTDATED_STATEMENT",
        "label": "Bank statement is outdated, please upload a recent one"
      },
      {
        "id": "clabc179...",
        "code": "TAMPERED_DOCUMENT",
        "label": "Document appears edited, tampered, or altered"
      }
    ],
    "branchName": [
      {
        "id": "clabc180...",
        "code": "MISMATCH_WITH_STATEMENT",
        "label": "Branch name does not match uploaded bank statement"
      }
    ]
  }
}
```

**Example Requests:**
```
GET /admin/sellers/config/rejection-reasons
GET /admin/sellers/config/rejection-reasons?section=STORE
GET /admin/sellers/config/rejection-reasons?section=BUSINESS_DETAILS&fieldName=sellerFullName
```

### Create Rejection Reason (Super Admin only) ✅

Create a new reason for a specific section and field.

**Endpoint:** `POST /admin/sellers/config/rejection-reasons`

**Required Role:** SUPER_ADMIN

**Request Body:**
```json
{
  "section": "STORE",
  "fieldName": "storeName",
  "label": "Possible trademark violation",
  "code": "TRADEMARK_VIOLATION"  // Optional: code is optional; leave out to create an id-only free text reason
}
```

**Response (201 Created):**
```json
{
  "id": "clabc181...",
  "section": "STORE",
  "fieldName": "storeName",
  "code": "TRADEMARK_VIOLATION",
  "label": "Possible trademark violation",
  "isActive": true,
  "createdAt": "2026-01-09T09:58:00.000Z"
}
```

### Update Rejection Reason (Super Admin only) ✏️

Update label or active flag for an existing reason.

**Endpoint:** `PUT /admin/sellers/config/rejection-reasons/:id`

**Required Role:** SUPER_ADMIN

**Request Body (partial):**
```json
{
  "label": "Updated label",
  "isActive": false
}
```

**Response (200 OK):**
```json
{
  "id": "clabc181...",
  "section": "STORE",
  "fieldName": "storeName",
  "code": "TRADEMARK_VIOLATION",
  "label": "Updated label",
  "isActive": false,
  "updatedAt": "2026-01-09T09:59:00.000Z"
}
```

### Delete Rejection Reason (Super Admin only) 🗑️

Delete a rejection reason record.

**Endpoint:** `DELETE /admin/sellers/config/rejection-reasons/:id`

**Required Role:** SUPER_ADMIN

**Response (200 OK):**
```json
{
  "id": "clabc181...",
  "section": "STORE",
  "fieldName": "storeName",
  "code": "TRADEMARK_VIOLATION",
  "label": "Possible trademark violation",
  "isActive": true
}
```

---



**Request Body:**
```json
{
  "targetAdminId": "target-admin-uuid",
  "reason": "Original admin is on leave"
}
```

**Response (200 OK):**
```json
{
  "success": true,
  "message": "Seller reassigned to Jane Admin",
  "data": {
    "sellerId": "clxxxxx",
    "previousClaimedBy": "John Admin",
    "newClaimedBy": "Jane Admin",
    "reassignedAt": "2025-12-23T12:00:00.000Z"
  }
}
```

### Get My Claims

Get list of all sellers claimed by the current admin.

**Endpoint:** `GET /admin/sellers/my-claims`

**Required Role:** SUPER_ADMIN, ADMIN, MODERATOR

**Response (200 OK):**
```json
{
  "totalClaims": 3,
  "maxClaims": 20,
  "claims": [
    {
      "sellerId": "clxxxxx",
      "partnerId": "PP-LK-EC-12345678",
      "email": "seller1@example.com",
      "sellerName": "John Doe",
      "storeName": "John's Electronics",
      "storeStatus": "PENDING",
      "businessDetailsStatus": "PENDING",
      "registrationStatus": "UNDER_REVIEW",
      "claimedAt": "2025-12-23T10:00:00.000Z",
      "claimAgeHours": 2,
      "willExpireAt": "2025-12-24T10:00:00.000Z"
    }
  ]
}
```

### Claim Info in List Sellers

When listing sellers, each seller includes claim information:

```json
{
  "sellers": [
    {
      "id": "clxxxxx",
      "partnerId": "PP-LK-EC-12345678",
      "registrationStatus": "UNDER_REVIEW",
      "claim": {
        "claimedBy": "admin-uuid",
        "claimedByName": "John Admin",
        "claimedAt": "2025-12-23T10:00:00.000Z",
        "isClaimedByMe": false
      }
    }
  ]
}
```

**Filter by My Claims:**
```
GET /admin/sellers?myClaims=true
```

---

## Seller Management Actions

### Send Reminder to Incomplete Seller

Send reminder email and SMS to sellers who haven't completed their registration.

**Endpoint:** `POST /admin/sellers/:sellerId/send-reminder`

**Required Role:** SUPER_ADMIN, ADMIN, MODERATOR

**Cooldown:** Configurable via `REMINDER_COOLDOWN_DAYS` environment variable (default: 7 days)

**Request:**
```bash
POST /admin/sellers/clxxxxx/send-reminder
Authorization: Bearer <admin_jwt_token>
```

**Response (200 OK):**
```json
{
  "message": "Reminder sent successfully",
  "seller": {
    "partnerId": "PP-LK-EC-12345678",
    "email": "seller@example.com",
    "mobile": "712345678"
  },
  "notifications": {
    "emailSent": true,
    "smsSent": true
  },
  "nextReminderAllowedAt": "2026-01-31T10:30:00.000Z"
}
```

**Error Responses:**

*Cooldown active (400 Bad Request):*
```json
{
  "message": "Reminder can only be sent once every 7 days. Please wait 3 more day(s).",
  "error": "Bad Request",
  "statusCode": 400
}
```

*Registration complete (400 Bad Request):*
```json
{
  "message": "Seller registration is already complete",
  "error": "Bad Request",
  "statusCode": 400
}
```

### Delete Incomplete Seller

Delete seller accounts that haven't completed registration. Only works for incomplete sellers and accounts older than the minimum age.

**Endpoint:** `DELETE /admin/sellers/:sellerId`

**Required Role:** SUPER_ADMIN, ADMIN

**Restrictions:** 
- Allowed Seller Statuses: INCOMPLETE, PENDING, REJECTED, RESUBMITTED, UNDER_REVIEW
- Minimum Account Age: Configurable via `MIN_ACCOUNT_AGE_FOR_DELETE_DAYS` environment variable (default: 90 days)

**Request:**
```bash
DELETE /admin/sellers/clxxxxx
Authorization: Bearer <admin_jwt_token>
```

**Response (200 OK):**
```json
{
  "message": "Seller deleted successfully",
  "deletedSeller": {
    "partnerId": "PP-LK-EC-12345678",
    "email": "seller@example.com",
    "mobile": "712345678",
    "registrationStatus": "INCOMPLETE",
    "createdAt": "2025-12-20T08:00:00.000Z"
  },
  "deletedBy": {
    "adminId": "AD-LK-XXXXXXXX",
    "deletedAt": "2026-01-24T10:30:00.000Z"
  }
}
```

**Error Responses:**

*Account too new (400 Bad Request):*
```json
{
  "message": "Cannot delete seller: Account must be at least 90 days old. Please wait 45 more day(s).",
  "error": "Bad Request",
  "statusCode": 400
}
```

*Registration complete (400 Bad Request):*
```json
{
  "message": "Cannot delete seller: Registration is already complete",
  "error": "Bad Request",
  "statusCode": 400
}
```

*Seller approved (400 Bad Request):*
```json
{
  "message": "Cannot delete seller: Seller is already approved",
  "error": "Bad Request",
  "statusCode": 400
}
```

*Invalid status (400 Bad Request):*
```json
{
  "message": "Cannot delete seller with status: APPROVED",
  "error": "Bad Request",
  "statusCode": 400
}
```

---

## Review Endpoints

### Review Store Details

Approve, reject, or edit & approve store details.

**Endpoint:** `POST /admin/sellers/:sellerId/review/store`

**Request Body:**

**Action: APPROVE**
```json
{
  "action": "APPROVE"
}
```

**Action: REJECT**
```json
{
  "action": "REJECT",
  // "storeNameRejectReasons": ["INAPPROPRIATE_NAME", "TRADEMARK_VIOLATION"],
  "storeNameReasonIds": ["clabc123..."], // prefer ids (cuid) when available; codes are still supported for legacy clients
  "storeNameCustomReason": "Store name contains a prohibited word"
}
```

Notes:
- `storeNameReasonIds` (array of reason `id` values) is preferred. The server validates that the provided IDs are active and belong to the `STORE` section and `storeName` field.
- For backward compatibility you can still use `storeNameRejectReasons` (array of codes).
- The review record will store labeled reason objects (`{ id?, code?, label }`) so the UI can display friendly text without extra lookups.

**Action: EDIT_AND_APPROVE**
```json
{
  "action": "EDIT_AND_APPROVE",
  "editedStoreName": "John's Quality Electronics"
}
```

**Response (200 OK):**
```json
{
  "message": "Store approved successfully",
  "store": {
    "id": "clxxxxx",
    "storeId": "PTS-LK-EC-87654321",
    "storeName": "John's Quality Electronics",
    "status": "APPROVED",
    "storeNameReviewStatus": "APPROVED"
  },
  "reviewId": "review123"
}
```

### Review Business Details

Review business details with field-level decisions.

**Endpoint:** `POST /admin/sellers/:sellerId/review/business-details`

Each field decision supports three statuses: `APPROVED`, `REJECTED`, or `EDIT_AND_APPROVE`.

> **`EDIT_AND_APPROVE`** is available for the text fields listed in the tables below. The admin provides a corrected value via `editedValue`, which overwrites the seller's submitted value on the live record. The review status is stored as `APPROVED` in the database.

**Example (LOCAL_SELLER — with EDIT_AND_APPROVE):**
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
      "status": "REJECTED",
      "reasonIds": ["clabc123..."],
      "customReason": "Photo is too dark to verify"
    },
    {
      "fieldName": "sellerNicBack",
      "status": "APPROVED"
    }
  ],
  "notes": "Corrected name spelling and NIC format. Please resubmit NIC front with better lighting."
}
```

**Example (COMPANY — with EDIT_AND_APPROVE):**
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
      "status": "APPROVED"
    },
    {
      "fieldName": "businessRegistrationCert",
      "status": "REJECTED",
      "reasonIds": ["clabc123..."],
      "customReason": "Registration certificate is expired"
    },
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
  "notes": "Corrected PIC name and NIC number. Please resubmit expired registration certificate."
}
```

**Valid Field Names (LOCAL_SELLER):**
| Field | Supports EDIT_AND_APPROVE |
|---|---|
| `sellerFullName` | ✅ |
| `sellerNicNumber` | ✅ |
| `sellerPassportNumber` | ✅ |
| `sellerNicFront` | — |
| `sellerNicBack` | — |
| `sellerPassport` | — |

**Valid Field Names (COMPANY):**
| Field | Supports EDIT_AND_APPROVE |
|---|---|
| `legalName` | ✅ |
| `legalForm` | ✅ |
| `businessRegistrationNumber` | ✅ |
| `businessRegistrationCert` | — |
| `picFullName` | ✅ |
| `picNicNumber` | ✅ |
| `picPassportNumber` | ✅ |
| `picNicFront` | — |
| `picNicBack` | — |
| `picPassport` | — |

**Response (200 OK):**
```json
{
  "message": "Business details reviewed successfully",
  "overallStatus": "REJECTED",
  "businessDetails": {
    "id": "clxxxxx",
    "status": "REJECTED"
  },
  "reviewId": "review456"
}
```

### Review Bank Details

Review bank details with field-level decisions.

**Endpoint:** `POST /admin/sellers/:sellerId/review/bank-details`

> **`EDIT_AND_APPROVE`** is supported for `accountHolderName` and `accountNumber`. Provide the corrected value in `editedValue` to overwrite the seller's submitted value directly on the live record.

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
      "reasonIds": ["clabc123..."],
      "customReason": "Statement is from 6 months ago"
    }
  ],
  "notes": "Corrected account holder name and number. Please provide a recent bank statement."
}
```

**Valid Field Names:**
| Field | Supports EDIT_AND_APPROVE |
|---|---|
| `accountHolderName` | ✅ |
| `accountNumber` | ✅ |
| `bankName` | — |
| `branchName` | — |
| `bankStatement` | — |

**Response (200 OK):**
```json
{
  "message": "Bank details reviewed successfully",
  "overallStatus": "REJECTED",
  "bankDetails": {
    "id": "clxxxxx",
    "status": "REJECTED"
  },
  "reviewId": "review789"
}
```

---

### Review Address Details (Initial Registration)

Review all three addresses (business, warehouse, return) as a **single unit** for the **initial registration flow only**.

**Endpoint:** `POST /admin/sellers/:sellerId/review/address-details`

**Roles:** SUPER_ADMIN, ADMIN, MODERATOR

> This endpoint is for **registration review only** (`addressDetails.status === PENDING`).
> For reviewing post-registration address updates, use `POST /admin/seller-accounts/:sellerId/review/address-details` instead.

**Request Body — APPROVE:**
```json
{
  "action": "APPROVE"
}
```

**Request Body — REJECT:**
```json
{
  "action": "REJECT",
  "addressRejectReasonId": "clxxxxxxxxxxxxx",
  "addressCustomReason": "Warehouse coordinates do not match the stated address"
}
```

> Get `addressRejectReasonId` from `GET /admin/sellers/config/rejection-reasons` under `ADDRESS_DETAILS.addressDetails`.
> `addressCustomReason` is optional.

**Response (200 OK) — APPROVE:**
```json
{
  "message": "Address details approved",
  "status": "APPROVED",
  "reviewAction": "APPROVED"
}
```

**Response (200 OK) — REJECT:**
```json
{
  "message": "Address details rejected",
  "status": "REJECTED",
  "reviewAction": "REJECTED"
}
```

**Error (400) — No pending registration review:**
```json
{
  "message": "No pending registration address review found for this seller",
  "statusCode": 400
}
```

---

### Review Address Details Update (Post-Registration)

Review a **post-registration address update** submitted by the seller via the account management page.

**Endpoint:** `POST /admin/seller-accounts/:sellerId/review/address-details`

**Roles:** SUPER_ADMIN, ADMIN, MODERATOR

> This endpoint only handles `pendingAddressReviewStatus === PENDING` (account update pending changes).
> The seller's `isRegistrationComplete` and overall registration status are **never affected** by this review.

**Request Body — APPROVE** (pending fields promoted to live):
```json
{
  "action": "APPROVE"
}
```

**Request Body — REJECT** (pending fields cleared, 48h resubmission window starts):
```json
{
  "action": "REJECT",
  "addressRejectReasonId": "clxxxxxxxxxxxxx",
  "addressCustomReason": "Warehouse GPS coordinates do not match the stated district"
}
```

> `addressCustomReason` is optional.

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

> After rejection, `pendingAddressAutoRevertAt` is set to 48h from now. If seller does not resubmit, the daily 3AM cron auto-clears all pending fields. Live address data is always preserved.

**Error (404) — No pending account update:**
```json
{
  "message": "No pending address details change found",
  "statusCode": 404
}
```

---
**Send Reminder to Incomplete Seller**

```
POST /admin/sellers/:sellerId/send-reminder
```

**Authentication:** Admin JWT required  
**Roles:** SUPER_ADMIN, ADMIN, MODERATOR

**Request:**
```bash
POST /admin/sellers/clxxxxx/send-reminder
Authorization: Bearer <admin_jwt_token>
```

**Response (200 OK):**
```json
{
  "message": "Reminder sent successfully",
  "seller": {
    "partnerId": "PP-LK-EC-12345678",
    "email": "seller@example.com",
    "mobile": "712345678"
  },
  "notifications": {
    "emailSent": true,
    "smsSent": true
  }
}
```

**Error Responses:**

*Seller not found (404):*
```json
{
  "message": "Seller not found",
  "error": "Not Found",
  "statusCode": 404
}
```

*Registration already complete (400):*
```json
{
  "message": "Seller registration is already complete",
  "error": "Bad Request",
  "statusCode": 400
}
```

*Seller already approved (400):*
```json
{
  "message": "Seller is already approved",
  "error": "Bad Request",
  "statusCode": 400
}
```

---


---

## Master Data

### Brands

#### Create a New Brand

Create a new brand in the system. Requires `SUPER_ADMIN` or `ADMIN` role.

**Endpoint:** `POST /admin/master-data/brands`

**Headers:**
```
Authorization: Bearer <jwt_token>
```

**Request Body:**
```json
{
  "name": "New Brand Name",
  "logoUrl": "https://example.com/logo.png",
  "isActive": true
}
```

**Response (201 Created):**
```json
{
  "id": "clxxxxxx",
  "name": "New Brand Name",
  "logoUrl": "https://example.com/logo.png",
  "isActive": true,
  "sortOrder": 0,
  "createdAt": "2025-12-24T10:00:00.000Z",
  "updatedAt": "2025-12-24T10:00:00.000Z"
}
```

**Error Response (400 Bad Request):**
```json
{
  "message": [
    "name should not be empty"
  ],
  "error": "Bad Request",
  "statusCode": 400
}
```

**Error Response (403 Forbidden):**
```json
{
  "message": "Forbidden resource",
  "error": "Forbidden",
  "statusCode": 403
}
```

---

## Admin Roles & Permissions

| Role | Description | Permissions |
|------|-------------|-------------|
| SUPER_ADMIN | Full system access | All operations |
| ADMIN | Full access except admin management | Review sellers, view analytics |
| MODERATOR | Seller review only | Review and approve/reject sellers |
| VIEWER | Read-only access | View seller information |

---

## Seller Notification System 📧📱

Automatic email and SMS notifications are sent to sellers when their registration application status **transitions to a final state** (APPROVED or REJECTED). This system ensures sellers receive notifications only when there's a meaningful status change, preventing duplicate emails.

### How Notifications Work

**Trigger Points:**

The system monitors registration status changes and sends notifications only when:

1. **Status Transitions to APPROVED:**
   - ALL 4 components (Store, Business, Bank, Address) are APPROVED
   - AND previous status was NOT already APPROVED
   - → **Sends Approval Notification**

2. **Status Transitions to REJECTED:**
   - ANY component (Store, Business, Bank, Address) is REJECTED
   - AND **ALL 4 components have been REVIEWED** (APPROVED or REJECTED)
   - AND previous status was NOT already REJECTED with complete review
   - → **Sends Rejection Notification (Once, with ALL rejection reasons)**

3. **No notification in these cases:**
   - Status remains the same (e.g., already REJECTED, stays REJECTED)
   - Review in progress (some components still PENDING/UNDER_REVIEW)
   - Partial review (admin rejected one component but hasn't reviewed others yet)
   - Intermediate states (RESUBMITTED, INCOMPLETE)

**Notifications sent via:**
- ✉️ **Professional Email** (from: `sellerhub@portal.lk`)
- 📱 **SMS** (via QuickSend.lk)

### Complete Review Before Notification

**Key Design Principle:** Admins must complete reviewing ALL components before rejection email is sent

```
Example Scenario:

Step 1: Admin rejects Store Details
├─ Status: PENDING → REJECTED
├─ ❌ Email NOT sent (review incomplete - business/bank not reviewed yet)
└─ Seller not notified yet

Step 2: Admin rejects Business Details
├─ Status: REJECTED → REJECTED (NO CHANGE)
├─ ❌ Email NOT sent (review still incomplete - bank not reviewed yet)
└─ Seller still not notified

Step 3: Admin approves Bank Details
├─ Status: REJECTED → REJECTED (still rejected due to Store/Business)
├─ ✅ ALL COMPONENTS NOW REVIEWED (Store: REJECTED, Business: REJECTED, Bank: APPROVED, Address: APPROVED)
├─ 📧 Email #1 sent (complete rejection with ALL reasons)
└─ Seller gets 1 comprehensive email with all rejection details

Result: Seller gets 1 email with ALL rejection reasons from ALL components
(Admin can review components in any order without sending premature emails)
```

### Approval Notification 🎉

**Triggered:** When all 4 components (Store, Business, Bank, Address) are APPROVED

**Email Content:**
- Subject: `Welcome to Portal Seller Hub - Account Approved`
- Message: Congratulations email with:
  - ✓ Account approved confirmation
  - 🎁 0% commission promotion for 60 days
  - 📱 Instructions to open Portal app and start selling
  - 📞 Support contact information
  - 🔗 App download links (App Store, Play Store, App Gallery)
  - 📱 Social media links

**SMS Content:**
```
Dear Seller, your seller account is approved. Enjoy 0% commission for 60 days. 
Please open the Portal app, log in to the Seller Hub, and start selling now.
```

### Rejection Notification ⚠️

**Triggered:** When ANY component (Store, Business, Bank, Address) is REJECTED

**Email Content:**
- Subject: `Portal Seller Hub Registration - Action Required`
- Message: Rejection email with:
  - ⚠️ Action required notification
  - 📋 Grouped rejection reasons by section:
    - **Store Setup** - Specific reasons why store name was rejected
    - **Business Details** - Specific reasons why business details were rejected
    - **Bank Details** - Specific reasons why bank details were rejected
  - 🔴 Red-themed visual highlighting rejected items
  - 📝 Specific reasons extracted from admin's review decision
  - ✏️ Instructions to update and resubmit
  - ⏱️ Timeline: "Review within 2 working days"
  - 📞 Support contact information
  - 🔗 App download links and social media

**SMS Content:**
```
Dear Seller, thank you for registering. A few items need your attention. 
Please open the Portal app and log in to the Seller Hub to review and update them.
```

### Notification Details

**Seller Information Used:**
- Email Address: `seller.email` (from SellerAccount)
- Mobile Number: `seller.mobile` (from SellerAccount)
- Seller Name: `sellerFullName` (from BusinessDetails) or `legalName` (for companies)

**Rejection Reasons:**
The email dynamically extracts rejection reasons from all admin reviews for the seller, grouping them by section. Only the most recent reason for each field is included to keep the email concise.

**Email Template:**
- Professional design with Portal branding (#6b53ff purple header)
- Mobile-responsive HTML
- Footer with:
  - App store download suggestions
  - Social media links (Facebook, Instagram, Twitter, TikTok, YouTube, LinkedIn)
  - Copyright notice

**Error Handling:**
- ✅ Notifications are non-blocking - even if email/SMS fails, the review is completed
- 📝 All notification attempts are logged for troubleshooting
- 🔄 Failed notifications don't require manual retry (logged for admin review)

### Example Workflow with Notifications

**Scenario 1: Complete Review Before Rejection Email**

```
Step 1: Admin reviews Store Details
├─ Action: REJECT (with reasons)
├─ Seller Status: PENDING → REJECTED
├─ Components Status: Store=REJECTED, Business=PENDING, Bank=PENDING, Address=APPROVED
├─ Review Complete? NO (Business & Bank still pending)
├─ 📧 Notification: NONE (waiting for complete review)
└─ Seller: No email yet

Step 2: Admin reviews Business Details  
├─ Action: REJECT (with reasons)
├─ Seller Status: REJECTED → REJECTED (no change)
├─ Components Status: Store=REJECTED, Business=REJECTED, Bank=PENDING, Address=APPROVED
├─ Review Complete? NO (Bank still pending)
├─ 📧 Notification: NONE (waiting for complete review)
└─ Seller: Still no email

Step 3: Admin reviews Bank Details
├─ Action: APPROVE
├─ Seller Status: REJECTED → REJECTED (no change)
├─ Components Status: Store=REJECTED, Business=REJECTED, Bank=APPROVED, Address=APPROVED
├─ Review Complete? YES (All components reviewed: 2 rejected, 2 approved)
├─ 📧 Notification: REJECTION EMAIL with ALL reasons from Store + Business
└─ Seller: Gets 1 comprehensive email with all rejection details

Result: 1 email with complete rejection information
```

**Scenario 2: All Approved (Unchanged)**

```
Step 1: Admin approves Store Details
├─ Components Status: Store=APPROVED, Business=PENDING, Bank=PENDING, Address=APPROVED
├─ All Approved? NO
├─ 📧 Notification: NONE
└─ Seller: No email

Step 2: Admin approves Business Details
├─ Components Status: Store=APPROVED, Business=APPROVED, Bank=PENDING, Address=APPROVED  
├─ All Approved? NO
├─ 📧 Notification: NONE
└─ Seller: No email

Step 3: Admin approves Bank Details
├─ Components Status: Store=APPROVED, Business=APPROVED, Bank=APPROVED, Address=APPROVED
├─ All Approved? YES
├─ 📧 Notification: APPROVAL EMAIL
└─ Seller: Gets approval email

Result: 1 approval email when everything is complete
```ED
└─ ✉️ REJECTION EMAIL SENT
   ├─ Email to: seller.email
   ├─ SMS to: seller.mobile
   └─ Content: Store rejection reasons

Step 2: Admin reviews Business Details  
├─ Action: REJECT (with reasons)
├─ Seller Status: REJECTED → REJECTED (NO CHANGE)
└─ ❌ NO EMAIL SENT (status didn't change)

Step 3: Admin reviews Bank Details
├─ Action: APPROVE
├─ Seller Status: REJECTED → REJECTED (still rejected due to earlier rejections)
└─ ❌ NO EMAIL SENT (status unchanged)

Result: 1 email total - Seller informed once about rejection
```

**Scenario 2: Approval After Initial Rejection**

```
Initial Review Cycle:
Step 1: Store rejected → Email #1 sent
Step 2: Business rejected → No email (already rejected)
Step 3: Bank approved → No email (still rejected)

Seller Resubmits After Fixes:
Step 1: Store now approved (rereviewed)
Step 2: Business now approved (rereviewed)
Step 3: Bank approved (unchanged)
├─ All 4 components now APPROVED
├─ Seller Status: REJECTED → APPROVED
└─ ✉️ APPROVAL EMAIL SENT
   ├─ Email to: seller.email
   ├─ SMS to: seller.mobile
   └─ Content: Congratulations + 0% commission promotion

Result: 2 emails total - 1 rejection (first submission), 1 approval (after resubmission)
```

**Scenario 3: Approval Without Rejection**

```
Step 1: Admin reviews Store Details
├─ Action: APPROVE
├─ Seller Status: PENDING → PENDING (not final)
└─ ❌ NO EMAIL (not a final state)

Step 2: Admin reviews Business Details  
├─ Action: APPROVE
├─ Seller Status: PENDING → PENDING (not final)
└─ ❌ NO EMAIL (not a final state)

Step 3: Admin reviews Bank Details & Address already APPROVED
├─ All 4 components now APPROVED
├─ Seller Status: PENDING → APPROVED
└─ ✉️ APPROVAL EMAIL SENT
   ├─ Email to: seller.email
   ├─ SMS to: seller.mobile
   └─ Content: Congratulations + next steps

Result: 1 email total - Sent only when all components are finally approved
```

### Troubleshooting Notifications

**Email/SMS not sent?**
- Check seller has valid `email` and `mobile` in database
- Check ZEPTOMAIL_SMTP credentials are configured (for email)
- Check SMS_API_EMAIL and SMS_API_KEY are configured (for SMS)
- Review application logs for notification errors

**View Notification Logs:**
- Application logs include entry: `"Approval notification sent to seller {sellerId}"`
- Or: `"Rejection notification sent to seller {sellerId}"`
- Failed attempts logged as: `"Failed to send notification for seller {sellerId}"`

---

## Error Responses

**401 Unauthorized:**
```json
{
  "message": "Invalid or expired token",
  "error": "Unauthorized",
  "statusCode": 401
}
```

**403 Forbidden:**
```json
{
  "message": "This action requires one of these roles: SUPER_ADMIN, ADMIN",
  "error": "Forbidden",
  "statusCode": 403
}
```

**404 Not Found:**
```json
{
  "message": "Seller not found",
  "error": "Not Found",
  "statusCode": 404
}
```

**400 Bad Request:**
```json
{
  "message": "Invalid field name: invalidField",
  "error": "Bad Request",
  "statusCode": 400
}
```

---

## Seeded Admin Accounts (Development)

| Role | Email | Password |
|------|-------|----------|
| SUPER_ADMIN | superadmin@portal.lk | SuperAdmin@123 |
| ADMIN | admin@portal.lk | Admin@123456 |
| MODERATOR | moderator@portal.lk | Moderator@123 |

---

## Complete Review Workflow

1. **Admin Login** → Get JWT token
2. **List Sellers** → Filter by status `PENDING` or `RESUBMITTED`
3. **Get Seller Details** → View all registration data
4. **Review Store** → Approve/Reject/Edit&Approve store name
5. **Review Business Details** → Field-level approve/reject
6. **Review Bank Details** → Field-level approve/reject
7. Repeat for resubmissions

When ALL components (Store, Business, Bank, Address) are `APPROVED`, the seller's `registrationStatus` becomes `APPROVED` and `isRegistrationComplete` becomes `true`.
---

## Seller Account Changes Review System

### Overview

The system allows sellers to update their account details after registration. All changes require admin approval to ensure data quality and prevent fraud.

**Key Features:**
- Unified admin dashboard for all pending changes
- Time restrictions: 180 days (store name) or 24 hours (other fields)
- 48-hour resubmission window after rejection
- Auto-revert mechanism for expired rejections
- Admin sees only changed fields
- Field-level approval: Approve/reject individual fields within a change group

### Authentication

⚠️ **All seller account change endpoints require admin JWT authentication.**

**Headers Required:**
```
Authorization: Bearer <admin_jwt_token>
```

Get your token from `POST /admin/auth/login`.

### Endpoints

#### 1. Get All Pending Changes

**GET** `/admin/seller-accounts/pending-changes`

Returns all pending changes across all modules.

**Authentication:** Required (Admin JWT)

**Query Parameters:**
- `status` (optional): Filter by status (PENDING)
- `changeType` (optional): STORE_NAME, COMPANY_INFO, PERSON_IN_CHARGE, SELLER_INFO, BUSINESS_TYPE, BANK_DETAILS
- `sellerId` (optional): Filter by specific seller
- `page` (optional): Page number (default: 1)
- `limit` (optional): Items per page (default: 20, max: 100)

**Response:** Changes are **grouped by seller** — a seller with multiple pending changes appears once with all changes listed under their entry.

```json
{
  "success": true,
  "sellers": [
    {
      "sellerId": "cm4abc123",
      "partnerId": "PP-LK-EC-ABC123",
      "sellerName": "John Doe",
      "sellerEmail": "john@example.com",
      "sellerMobile": "+94771234567",
      "storeName": "John's Electronics",
      "changes": [
        {
          "id": "companyInfo_cm4abc123",
          "changeType": "COMPANY_INFO",
          "status": "PENDING",
          "submittedAt": "2025-02-01T10:30:00.000Z",
          "businessType": "COMPANY",
          "changes": {
            "legalName": { "current": "ABC Ltd", "new": "ABC Holdings Ltd" },
            "legalForm": { "current": "LLC", "new": "PVT" },
            "businessRegistrationNumber": { "current": "BR123", "new": "BR456" },
            "businessRegistrationCertUrl": { "current": "https://...", "new": "https://..." }
          }
        },
        {
          "id": "pic_cm4abc123",
          "changeType": "PERSON_IN_CHARGE",
          "status": "PENDING",
          "submittedAt": "2025-02-01T10:30:00.000Z",
          "changes": {
            "picFullName": { "current": "John Doe", "new": "Jonathan Doe" },
            "picIdType": { "current": "NIC", "new": "NIC" },
            "picNicNumber": { "current": "199012345678", "new": "199012345679" }
          }
        }
      ]
    },
    {
      "sellerId": "cm4def456",
      "partnerId": "PP-LK-EC-DEF456",
      "sellerName": "Jane Smith",
      "sellerEmail": "jane@example.com",
      "sellerMobile": "+94779876543",
      "storeName": "Jane's Boutique",
      "changes": [
        {
          "id": "bankDetails_cm4def456",
          "changeType": "BANK_DETAILS",
          "status": "PENDING",
          "submittedAt": "2025-02-01T09:15:00.000Z",
          "changes": {
            "accountHolderName": { "current": "Jane Smith", "new": "Jane Smith Holdings" },
            "accountNumber": { "current": "1234567890", "new": "0987654321" },
            "bankName": { "current": "Bank of Ceylon", "new": "Commercial Bank" },
            "branchName": { "current": "Colombo 03", "new": "Colombo 07" },
            "bankStatementUrl": { "new": "https://signed-url..." }
          }
        }
      ]
    }
  ],
  "pagination": {
    "total": 12,
    "page": 1,
    "limit": 20,
    "totalPages": 1
  }
}
```

#### 2. Approve Change (DEPRECATED)

**POST** `/admin/seller-accounts/pending-changes/:changeId/approve`

⚠️ **DEPRECATED:** Use field-level review endpoints below instead for granular control.

Approves a pending change. Change is applied immediately.

**Request Body:**
```json
{
  "adminNotes": "Verified documents, approved"
}
```

**Response:**
```json
{
  "success": true,
  "message": "Store name change approved"
}
```

**What Happens:**
- Pending values copied to current fields
- Time restriction timer starts (180 days or 24 hours)
- Pending fields cleared
- Review status set to APPROVED

#### 3. Reject Change (DEPRECATED)

**POST** `/admin/seller-accounts/pending-changes/:changeId/reject`

⚠️ **DEPRECATED:** Use field-level review endpoints below instead for granular control.

Rejects a pending change. Seller has 48 hours to resubmit.

**Request Body:**
```json
{
  "reasons": ["INAPPROPRIATE_NAME", "TRADEMARK_ISSUE"],
  "customReason": "This name is too similar to an existing trademark",
  "adminNotes": "Rejected due to trademark conflict"
}
```

**Response:**
```json
{
  "success": true,
  "message": "Store name change rejected"
}
```

**What Happens:**
- Review status set to REJECTED
- Reasons stored for seller to see
- Auto-revert scheduled for 48 hours later
- Seller can resubmit within 48 hours
- After 48 hours, auto-revert cron clears pending fields

---

## 🆕 Field-Level Review Endpoints (Recommended)

The new field-level review system allows admins to **approve or reject individual fields** within a change group, rather than approving/rejecting everything together.

### Why Field-Level Review?

**Old Way (All-or-Nothing):**
```
Seller updates company info:
  - legalName: "ABC Ltd" → "ABC Holdings Ltd" ✅ Correct
  - legalForm: "PVT LTD" ✅ Correct
  - registrationCert: [blurry document] ❌ Needs reupload

Admin must reject ENTIRE company info group
→ Seller must resubmit ALL 3 fields, even though 2 were correct
```

**New Way (Atomic Group with Field-Level Feedback):**
```
Admin marks legalName → APPROVED
Admin marks legalForm → APPROVED
Admin marks registrationCert → REJECTED with specific reasons

→ Nothing goes live yet (because one field was rejected)
→ Seller sees exactly which field was rejected and why
→ Seller resubmits all fields with the cert fixed
→ Admin approves all → everything goes live together
```

> **Key Design:** The group is treated atomically — all fields in the review call go live together only when every field is APPROVED. If any field is rejected, nothing applies until the seller fixes it and resubmits.

### Field-Level Review Endpoints

#### 1. Review Store Name Update

**POST** `/admin/seller-accounts/:sellerId/review/store-name`

Review a pending store name change. Mirrors `POST /admin/sellers/:sellerId/review/store` from registration.

**Action: APPROVE**
```json
{
  "action": "APPROVE"
}
```

**Action: EDIT_AND_APPROVE** — admin corrects the name instead of applying the seller's submitted value
```json
{
  "action": "EDIT_AND_APPROVE",
  "editedStoreName": "John's Quality Electronics"
}
```

**Action: REJECT**
```json
{
  "action": "REJECT",
  "storeNameReasonIds": ["clabc123...", "clabc124..."],
  "storeNameCustomReason": "Store name contains a prohibited word"
}
```

| Field | Required | Notes |
|---|---|---|
| `action` | ✅ | `"APPROVE"`, `"REJECT"`, or `"EDIT_AND_APPROVE"` |
| `editedStoreName` | EDIT_AND_APPROVE only | Admin-corrected store name to apply |
| `storeNameReasonIds` | REJECT (preferred) | IDs from `RejectionReason` table (`section=STORE`, `fieldName=storeName`) |
| `storeNameRejectReasons` | REJECT (legacy fallback) | Raw reason code strings |
| `storeNameCustomReason` | Optional | Free-text rejection reason |

**Response:**
```json
{
  "success": true,
  "message": "Store name approve successfully"
}
```

---

#### 2. Review Business Details Update

**POST** `/admin/seller-accounts/:sellerId/review/business-details`

Review business details changes with field-level decisions. Handles **COMPANY_INFO**, **PERSON_IN_CHARGE**, and **SELLER_INFO** changes.

> **Business Type Upgrade (LOCAL_SELLER → COMPANY):** Do NOT include `businessType` in `fieldDecisions`. It is automatically confirmed or reverted based on the outcome of COMPANY_INFO + PIC reviews. See [Business Type Upgrade](#business-type-upgrade) below.

> **`EDIT_AND_APPROVE`** is available for the text fields listed in the tables below. Provide the corrected value in `editedValue` — it overwrites the seller's pending value when applied to the live record. All other fields only support `APPROVED` or `REJECTED`.

**Example: Partial Approval with EDIT_AND_APPROVE (LOCAL_SELLER)**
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
      "status": "APPROVED"
    },
    {
      "fieldName": "sellerNicFront",
      "status": "APPROVED"
    },
    {
      "fieldName": "sellerNicBack",
      "status": "REJECTED",
      "reasonIds": ["clabc176d0000..."],
      "customReason": "Image is blurry"
    }
  ],
  "notes": "Corrected name spelling. NIC back needs reupload."
}
```

**Example: Partial Approval (COMPANY INFO)**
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
      "reasonIds": ["clabc176d0000..."],
      "customReason": "Registration number format is invalid"
    },
    {
      "fieldName": "businessRegistrationCert",
      "status": "REJECTED",
      "reasonIds": ["clabc177e0000...", "clabc178f0000..."],
      "customReason": "Document is too blurry to verify details"
    }
  ],
  "notes": "Approved company name and legal form. Certificate needs reupload."
}
```

**Response:**
```json
{
  "success": true,
  "message": "Business details reviewed: 2 approved, 2 rejected"
}
```

**⚠️ Important:** Field names do NOT include "pending" prefix.

**Company Info Fields:**
| Field | Supports EDIT_AND_APPROVE |
|---|---|
| `legalName` | ✅ |
| `legalForm` | ✅ |
| `businessRegistrationNumber` | ✅ |
| `businessRegistrationCert` | — |

**Person in Charge Fields (COMPANY):**
| Field | Supports EDIT_AND_APPROVE |
|---|---|
| `picFullName` | ✅ |
| `picIdType` | — |
| `picNicNumber` | ✅ |
| `picPassportNumber` | ✅ |
| `picNicFront` | — |
| `picNicBack` | — |
| `picPassport` | — |

**Seller Info Fields (LOCAL_SELLER):**
| Field | Supports EDIT_AND_APPROVE |
|---|---|
| `sellerFullName` | ✅ |
| `sellerIdType` | — |
| `sellerNicNumber` | ✅ |
| `sellerPassportNumber` | ✅ |
| `sellerNicFront` | — |
| `sellerNicBack` | — |
| `sellerPassport` | — |

> ⚠️ `businessType` is **not** a valid field in `fieldDecisions` — it is auto-handled.

---

#### 3. Review Bank Details Update

**POST** `/admin/seller-accounts/:sellerId/review/bank-details`

Review bank details changes with field-level decisions.

**Example: Approve Most, Reject One**
```json
{
  "fieldDecisions": [
    {
      "fieldName": "accountHolderName",
      "status": "APPROVED"
    },
    {
      "fieldName": "accountNumber",
      "status": "APPROVED"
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
      "reasonIds": ["clabc180g0000...", "clabc181h0000..."],
      "customReason": "Bank statement is from wrong month (need December 2025)"
    }
  ],
  "notes": "Account details verified. Awaiting correct statement."
}
```

**Response:**
```json
{
  "success": true,
  "message": "Bank details reviewed: 4 approved, 1 rejected"
}
```

**⚠️ Important:** Field names do NOT include "pending" prefix.

**Bank Details Fields:**
- `accountHolderName`
- `accountNumber`
- `bankName`
- `branchName`
- `bankStatement`

---

### Rejection Reasons

#### Store Name (`/review/store-name`)

Rejection reasons are passed as top-level fields on the request body:

1. **Rejection Reason IDs (Recommended):**
   ```json
   {
     "action": "REJECT",
     "storeNameReasonIds": ["clabc123...", "clabc124..."],
     "storeNameCustomReason": "Additional context"
   }
   ```

2. **Legacy Reason Codes (Fallback):**
   ```json
   {
     "action": "REJECT",
     "storeNameRejectReasons": ["INAPPROPRIATE_NAME", "TRADEMARK_VIOLATION"],
     "storeNameCustomReason": "Contains copyrighted brand name"
   }
   ```

System validates that reason IDs exist in the database and belong to `section=STORE`, `fieldName=storeName`.

#### Business & Bank Details (`/review/business-details`, `/review/bank-details`)

Rejection reasons are passed inside each `fieldDecisions` entry:

1. **Rejection Reason IDs (Recommended):**
   ```json
   {
     "fieldDecisions": [
       {
         "fieldName": "legalName",
         "status": "REJECTED",
         "reasonIds": ["clabc123...", "clabc124..."],
         "customReason": "Additional context"
       }
     ]
   }
   ```

2. **Legacy Reason Codes (Fallback):**
   ```json
   {
     "fieldDecisions": [
       {
         "fieldName": "legalName",
         "status": "REJECTED",
         "rejectReasons": ["INVALID_FORMAT"],
         "customReason": "Contains copyrighted brand name"
       }
     ]
   }
   ```

System validates that reason IDs exist and belong to the correct section (BUSINESS_DETAILS, BANK_DETAILS).

**⚠️ Field Name Format:** Business/bank field names do NOT include "pending" prefix (e.g., `legalName`, not `pendingLegalName`)

**Get Available Rejection Reasons:**
```
GET /admin/sellers/config/rejection-reasons?section=STORE&fieldName=storeName
GET /admin/sellers/config/rejection-reasons?section=BUSINESS_DETAILS
GET /admin/sellers/config/rejection-reasons?section=BANK_DETAILS
```

---

### Field-Level Behavior (Atomic Group Logic)

The review uses **atomic group logic**: all field decisions in a single review call are treated as one unit.

#### When ALL Fields Are APPROVED ✅
1. **All** pending values applied to actual fields simultaneously
2. **All** pending fields cleared (set to null)
3. Review status set to `APPROVED`
4. Auto-revert cleared (not needed)

**Database Example:**
```prisma
// Before (all approved):
legalName: "Old Company Ltd"
pendingLegalName: "New Company Ltd"
legalForm: "LLC"
pendingLegalForm: "PVT"

// After (all approved):
legalName: "New Company Ltd"    // ← Applied
pendingLegalName: null          // ← Cleared
legalForm: "PVT"                // ← Applied
pendingLegalForm: null          // ← Cleared
pendingCompanyInfoReviewStatus: APPROVED
```

#### When ANY Field Is REJECTED ❌
1. **Nothing** goes live — no approved field values are applied
2. **All** pending values stay in DB (both approved and rejected)
3. Rejection reasons stored for the rejected fields
4. Group review status set to `REJECTED`
5. **48-hour auto-revert scheduled** for the entire group
6. Seller must resubmit to fix the rejected fields

**Database Example:**
```prisma
// After: legalName=APPROVED, legalForm=REJECTED
legalName: "Old Company Ltd"                    // ← Unchanged (nothing applied)
pendingLegalName: "New Company Ltd"             // ← Still in DB (not cleared)
legalForm: "LLC"                                // ← Unchanged
pendingLegalForm: "PVT"                         // ← Still in DB
pendingCompanyInfoReviewStatus: REJECTED
pendingCompanyInfoAutoRevertAt: now() + 48 hours
```

#### Mixed Approval/Rejection Example

**Seller submits 4 company info fields:**
- Legal name: Correct ✅
- Legal form: Correct ✅
- Registration number: Wrong format ❌
- Registration cert: Too blurry ❌

**Admin reviews:**
```json
POST /admin/seller-accounts/:sellerId/review/business-details
{
  "fieldDecisions": [
    {"fieldName": "legalName", "status": "APPROVED"},
    {"fieldName": "legalForm", "status": "APPROVED"},
    {"fieldName": "businessRegistrationNumber", "status": "REJECTED", "reasonIds": [...]},
    {"fieldName": "businessRegistrationCert", "status": "REJECTED", "reasonIds": [...]}
  ]
}
```

**Result:**
- **Nothing goes live** — because `registrationNumber` and `cert` were rejected
- All 4 pending values stay in DB
- Seller is notified: fix `registrationNumber` and `cert`
- 48-hour timer starts

**If seller resubmits (fixes the rejected fields):**
- All fields go back to PENDING
- Admin reviews again
- If all approved → all 4 go live together

**If seller does NOT resubmit within 48h:**
- Cron clears ALL pending fields (including the "approved" ones)
- Live data stays at old values entirely
- Seller must submit fresh changes whenever ready

**Benefits of atomic group review:**
- ✅ Admin provides specific feedback on exactly which fields are wrong
- ✅ Seller knows exactly what to fix (field-level rejection reasons)
- ✅ Data stays consistent — no partial updates where some fields are new and others are old
- ✅ Everything goes live together when the group is fully correct

### Change Types

#### STORE_NAME
- **Restriction:** 180 days from last approval
- **Fields:** storeName, storeURL
- **Note:** Critical for branding consistency

#### COMPANY_INFO (COMPANY sellers only)
- **Restriction:** 24 hours from last approval
- **Fields:** legalName, legalForm, businessRegistrationNumber, certificate

#### PERSON_IN_CHARGE (COMPANY sellers only)
- **Restriction:** 24 hours from last approval
- **Fields:** picFullName, picIdType, picNicNumber/picPassportNumber, documents

#### SELLER_INFO (LOCAL_SELLER sellers only)
- **Restriction:** 24 hours from last approval
- **Fields:** sellerFullName, sellerIdType, sellerNicNumber/sellerPassportNumber, documents

#### BUSINESS_TYPE (Auto-handled)
- **Restriction:** 24 hours from last approval
- **Note:** Only LOCAL_SELLER → COMPANY allowed (not vice versa)
- **Not reviewed explicitly** — outcome is derived from COMPANY_INFO + PIC review results
- `businessType` is set to COMPANY **immediately on seller submission** (optimistic)
- Both COMPANY_INFO + PIC approved → COMPANY confirmed, cooldown set
- Any rejection → stays COMPANY for 48h grace, then **cron reverts to LOCAL_SELLER**

#### BANK_DETAILS
- **Restriction:** 24 hours from last approval
- **Fields:** accountHolderName, accountNumber, bankName, bankStatement

### Automated Processes

#### Auto-Revert Cron Job
- **Schedule:** Daily at 3:00 AM
- **Purpose:** Clear ALL pending fields for a group after the 48-hour window expires
- **Behavior (Atomic Group):**
  - Finds groups with `reviewStatus = REJECTED` and `autoRevertAt <= now`
  - **Clears ALL pending fields** in the group (including fields that were "approved" in the review)
  - This is correct because approved fields were never applied to live (atomic logic)
  - After clearing, live data is exactly what it was before the seller submitted
  - Seller can submit fresh changes whenever they're ready
- **Business Type special behavior:** When the business type group's 48h timer expires, the cron also sets `businessType = LOCAL_SELLER` (reverts the optimistic apply done at submission time)

**Example:**
```
Company info — legalName=APPROVED, legalForm=REJECTED in review:
  - legalName: "Old Company Ltd" (live, unchanged)
  - pendingLegalName: "New Company Ltd" (still in DB — was never applied)
  - legalForm: "LLC" (live, unchanged)
  - pendingLegalForm: "PVT" (still in DB — was never applied)

After 48h auto-revert cron runs:
  - pendingLegalName = null (cleared)
  - pendingLegalForm = null (cleared)
  - legalName = "Old Company Ltd" (unchanged — was never touched)
  - legalForm = "LLC" (unchanged — was never touched)
  - All pending group metadata cleared
```

### Business Rules

1. **Time Restrictions:**
   - Store name: 180 days from last approval
   - All others: 24 hours from last approval
   - Timer starts when admin approves, not when seller submits

2. **Resubmission:**
   - After any rejection in the group, nothing goes live
   - Seller has 48 hours to resubmit the group with corrections
   - If resubmitted, all fields go back to PENDING for admin review
   - If not resubmitted within 48h, cron clears ALL pending fields — live data stays at old values

3. **Business Type Upgrade (LOCAL_SELLER → COMPANY):**
   - LOCAL_SELLER can upgrade to COMPANY ✅ — COMPANY cannot downgrade ❌
   - `businessType` is set to COMPANY **immediately on submission** (optimistic apply)
   - Admin reviews COMPANY_INFO + PIC fields only — no `businessType` in `fieldDecisions`
   - Both COMPANY_INFO + PIC approved → upgrade confirmed, `businessTypeLastUpdatedAt` set
   - Any rejection → `businessType` stays COMPANY for 48h (seller can resubmit), then cron reverts to LOCAL_SELLER
   - On resubmission after rejection → `businessType` is set to COMPANY again immediately

4. **Pending Changes:**
   - Only one pending change per module at a time
   - New submission while PENDING returns error
   - New submission while REJECTED (within 48h) replaces previous

### Integration with Existing Systems

- Does NOT affect `GET /admin/sellers?status=PENDING` (registration status)
- Separate from initial registration approval workflow
- Uses existing Prisma models with new pending fields
- Compatible with existing admin authentication

---

## 📋 Quick Reference: Field Names

**⚠️ IMPORTANT:** All field names should be used **WITHOUT** the "pending" prefix when making API requests.

### Store Name Fields
```
storeName
```

### Company Info Fields (COMPANY sellers)
```
legalName
legalForm
businessRegistrationNumber
businessRegistrationCert
```

### Person in Charge Fields (COMPANY sellers)
```
picFullName
picIdType
picNicNumber
picPassportNumber
picNicFront
picNicBack
picPassport
```

### Seller Info Fields (LOCAL_SELLER sellers)
```
sellerFullName
sellerIdType
sellerNicNumber
sellerPassportNumber
sellerNicFront
sellerNicBack
sellerPassport
```

### Business Type
> `businessType` is **auto-handled** — do NOT include in `fieldDecisions`.
> Upgrade (LOCAL_SELLER → COMPANY) is confirmed automatically when both COMPANY_INFO + PIC are approved.

### Bank Details Fields
```
accountHolderName
accountNumber
bankName
branchName
bankStatement
```

### Example: Correct vs Incorrect

✅ **CORRECT:**
```json
{
  "fieldName": "legalName",
  "status": "APPROVED"
}
```

❌ **INCORRECT:**
```json
{
  "fieldName": "pendingLegalName",
  "status": "APPROVED"
}
```

**Error Message:**
```json
{
  "message": "Invalid field name: pendingLegalName",
  "error": "Bad Request",
  "statusCode": 400
}
```

### Complete Review Request Example

```bash
curl -X POST http://localhost:3000/admin/seller-accounts/:sellerId/review/business-details \
  -H "Authorization: Bearer YOUR_ADMIN_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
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
        "reasonIds": ["reason-id-123"],
        "customReason": "Format is incorrect"
      },
      {
        "fieldName": "businessRegistrationCert",
        "status": "REJECTED",
        "reasonIds": ["reason-id-456"],
        "customReason": "Document is too blurry"
      }
    ],
    "notes": "Approved basic info. Documents need reupload."
  }'
```

---
