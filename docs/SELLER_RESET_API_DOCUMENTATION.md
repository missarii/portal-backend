# Seller Reset API Documentation new

## Overview

The Seller Reset API allows administrators to reset a seller's registration details back to the state when they completed signup. This is particularly useful for testing purposes, allowing you to reset seller data without deleting the entire account.

## Endpoint

```
POST /admin/sellers/{sellerId}/reset-to-signup?clearData={true|false}
```

## Authentication & Authorization

- **Authentication**: Admin JWT token required
- **Authorization**: Only `SUPER_ADMIN` and `ADMIN` roles can access this endpoint
- **Headers**: 
  ```
  Authorization: Bearer <admin_jwt_token>
  Content-Type: application/json
  ```

## Parameters

| Parameter | Type | Location | Required | Default | Description |
|-----------|------|----------|----------|---------|-------------|
| `sellerId` | string | Path | Yes | - | The unique ID of the seller to reset |
| `clearData` | string | Query | No | `true` | Whether to clear submitted data (`true`) or only review data (`false`) |

## Request Body

No request body required.

## Response

### Success Response (200 OK)

#### Complete Reset (clearData=true or default)
```json
{
  "success": true,
  "message": "Seller successfully reset to signup state with all data cleared",
  "seller": {
    "partnerId": "PP-LK-EC-12345678",
    "email": "seller@example.com",
    "mobile": "+94771234567",
    "previousStatus": "APPROVED",
    "newStatus": "INCOMPLETE"
  },
  "resetBy": {
    "adminId": "AD-LK-12345678",
    "resetAt": "2024-01-13T10:30:00.000Z"
  },
  "dataCleared": true
}
```

#### Soft Reset (clearData=false)
```json
{
  "success": true,
  "message": "Seller successfully reset to signup state (review data only)",
  "seller": {
    "partnerId": "PP-LK-EC-12345678",
    "email": "seller@example.com",
    "mobile": "+94771234567",
    "previousStatus": "APPROVED",
    "newStatus": "INCOMPLETE"
  },
  "resetBy": {
    "adminId": "AD-LK-12345678",
    "resetAt": "2024-01-13T10:30:00.000Z"
  },
  "dataCleared": false
}
```

### Error Responses

#### 404 Not Found
```json
{
  "statusCode": 404,
  "message": "Seller not found",
  "error": "Not Found"
}
```

#### 400 Bad Request
```json
{
  "statusCode": 400,
  "message": "Failed to reset seller to signup state",
  "error": "Bad Request"
}
```

#### 401 Unauthorized
```json
{
  "statusCode": 401,
  "message": "Unauthorized",
  "error": "Unauthorized"
}
```

#### 403 Forbidden
```json
{
  "statusCode": 403,
  "message": "Insufficient permissions",
  "error": "Forbidden"
}
```

## What This API Does

The API provides two reset modes controlled by the `clearData` query parameter:

### Complete Reset (clearData=true - Default)

### ✅ Clears All Submitted Data
- **Store Details**: Store name, description, categories, logo, banner, URL
- **Business Details**: Business type, seller name, legal name, ID documents, WhatsApp
- **Company Details**: Legal form, registration number, PIC details, certificates
- **Bank Details**: Account holder name, account number, bank/branch selection, statements
- **Address Details**: All business/warehouse/return address information

### ✅ Resets Registration State
- Sets `registrationStatus` to `INCOMPLETE`
- Sets `isRegistrationComplete` to `false`
- Clears claim information (`claimedBy`, `claimedByName`, `claimedAt`)
- Resets reminder tracking (`lastReminderSentAt`)

### ✅ Clears Review Data
- Resets all field review statuses to `null`
- Clears all rejection reasons and custom reasons
- Removes admin review metadata (`reviewedBy`, `reviewedAt`, `reviewNotes`)
- Clears admin commands and decisions

### ✅ Resets Component Statuses
- **Store**: Status reset to `ACTIVE`
- **Business Details**: Status reset to `DISABLED`
- **Bank Details**: Status reset to `DISABLED`
- **Address Details**: Status reset to `DISABLED`

### ✅ Clears Timestamps
- Removes `submittedAt`, `approvedAt`, `rejectedAt`, `resubmittedAt` timestamps
- Keeps `createdAt` and `updatedAt` timestamps intact

### ✅ Deletes Review History
- Removes all `SellerReview` records for the seller
- Clears complete audit trail of admin decisions

### ✅ Clears Category Associations
- Removes all store-category relationships
- Clears category IDs array

---

### Soft Reset (clearData=false)

### ✅ Preserves All Submitted Data
- **Keeps**: Store name, description, categories, logo, banner, URL
- **Keeps**: Business type, seller details, ID documents, WhatsApp numbers
- **Keeps**: Company details, legal information, PIC details
- **Keeps**: Bank account information, bank/branch selections
- **Keeps**: All address information (business/warehouse/return)

### ✅ Clears Only Review Data
- Resets all field review statuses to `null`
- Clears all rejection reasons and custom reasons
- Removes admin review metadata
- Clears admin commands and decisions
- Resets component statuses
- Clears timestamps
- Deletes review history

## What This API Does NOT Do

### ❌ Account Data Preservation (Both Modes)
- Does **not** delete the seller account
- Does **not** change seller's email, mobile, or password
- Does **not** affect authentication credentials
- Does **not** modify account creation date

### ❌ External Systems (Both Modes)
- Does **not** send notifications to the seller
- Does **not** affect external integrations
- Does **not** modify file storage or CDN data (S3 URLs remain intact)

## Use Cases

### Complete Reset (clearData=true)
Perfect for scenarios where you want a completely fresh start:

#### 1. **Fresh Testing Scenarios**
- Test entire registration flow from scratch
- Test different business types (LOCAL_SELLER vs COMPANY)
- Test different store categories and names
- Simulate completely new seller registrations

#### 2. **Development & QA**
- Clean testing environments with no residual data
- Test form validations with fresh inputs
- Test different data combinations

#### 3. **Training & Demos**
- Prepare completely clean states for training sessions
- Allow multiple complete registration demonstrations
- Test various business scenarios from ground up

### Soft Reset (clearData=false)
Perfect for scenarios where you want to keep the data but reset the review process:

#### 1. **Review Process Testing**
- Test different admin review outcomes with same data
- Test approval/rejection workflows repeatedly
- Test field-level review decisions

#### 2. **Support Scenarios**
- Allow seller to resubmit same information after system issues
- Clear problematic review states while preserving seller's work
- Reset after admin errors or incorrect decisions

#### 3. **Development & QA**
- Test review workflows without re-entering data
- Test notification systems with consistent data
- Test status transitions and business logic

## Security Considerations

### Access Control
- Restricted to `SUPER_ADMIN` and `ADMIN` roles only
- All reset actions are logged with admin information
- Audit trail maintained in application logs

### Data Safety
- Seller's core account data remains intact
- No permanent data loss occurs
- Seller can resubmit the same information

### Notifications
- Seller receives no automatic notification about the reset
- Admin should communicate reset to seller if necessary
- Reset action is logged for audit purposes

## Example Usage

### Using cURL

#### Complete Reset (Default)
```bash
curl -X POST \
  'https://api.example.com/admin/sellers/cm4abc123def456/reset-to-signup' \
  -H 'Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...' \
  -H 'Content-Type: application/json'
```

#### Complete Reset (Explicit)
```bash
curl -X POST \
  'https://api.example.com/admin/sellers/cm4abc123def456/reset-to-signup?clearData=true' \
  -H 'Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...' \
  -H 'Content-Type: application/json'
```

#### Soft Reset
```bash
curl -X POST \
  'https://api.example.com/admin/sellers/cm4abc123def456/reset-to-signup?clearData=false' \
  -H 'Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...' \
  -H 'Content-Type: application/json'
```

### Using JavaScript/Fetch

#### Complete Reset
```javascript
const response = await fetch('/admin/sellers/cm4abc123def456/reset-to-signup', {
  method: 'POST',
  headers: {
    'Authorization': `Bearer ${adminToken}`,
    'Content-Type': 'application/json'
  }
});

const result = await response.json();
console.log(result);
```

#### Soft Reset
```javascript
const response = await fetch('/admin/sellers/cm4abc123def456/reset-to-signup?clearData=false', {
  method: 'POST',
  headers: {
    'Authorization': `Bearer ${adminToken}`,
    'Content-Type': 'application/json'
  }
});

const result = await response.json();
console.log(result);
```

### Using Postman
1. Set method to `POST`
2. Set URL to `/admin/sellers/{sellerId}/reset-to-signup`
3. Add `Authorization` header with `Bearer <token>`
4. Add `Content-Type: application/json` header
5. Leave body empty
6. Send request

## Workflow After Reset

### After Complete Reset (clearData=true)

The seller will be in a completely fresh state:

1. **Registration Status**: `INCOMPLETE`
2. **Store Status**: `ACTIVE` (can edit and submit)
3. **Business Details**: `DISABLED` (locked until store is submitted)
4. **Bank Details**: `DISABLED` (locked until business details is submitted)
5. **Address Details**: `DISABLED` (locked until bank details is submitted)

**All form fields will be empty**, requiring the seller to:
- Enter store name and select categories again
- Choose business type (LOCAL_SELLER or COMPANY) again
- Fill in all business/company details from scratch
- Enter bank account information again
- Provide all address details again

### After Soft Reset (clearData=false)

The seller will have their data intact but review status reset:

1. **Registration Status**: `INCOMPLETE`
2. **Store Status**: `ACTIVE` (can edit and resubmit existing data)
3. **Business Details**: `DISABLED` (locked until store is submitted)
4. **Bank Details**: `DISABLED` (locked until business details is submitted)
5. **Address Details**: `DISABLED` (locked until bank details is submitted)

**All form fields will retain their previous values**, allowing the seller to:
- Review and resubmit existing store information
- Make minor edits if needed
- Progress through the registration flow with existing data
- Receive fresh admin reviews on the same information

## Logging

All reset operations are logged with the following information:
- Seller Partner ID
- Admin ID who performed the reset
- Previous registration status
- Whether submitted data was cleared
- Timestamp of reset operation
- Success/failure status

Example log entries:
```
Seller PP-LK-EC-12345678 reset to signup state by admin AD-LK-87654321. Previous status: APPROVED. Clear data: true
Seller PP-LK-EC-87654321 reset to signup state by admin AD-LK-12345678. Previous status: REJECTED. Clear data: false
```

## Related APIs

- `GET /admin/sellers/{sellerId}` - View seller details after reset
- `POST /admin/sellers/{sellerId}/claim` - Claim seller for review
- `DELETE /admin/sellers/{sellerId}` - Delete seller account (permanent)
- `POST /admin/sellers/{sellerId}/send-reminder` - Send reminder to seller

## Version History

- **v1.0.0** - Initial implementation of seller reset functionality
- Added comprehensive reset of all review states and admin data
- Implemented proper access control and logging