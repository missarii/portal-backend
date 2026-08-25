# Seller Address Details Implementation - Complete

## Overview
Address Details is the **final step (Step 4)** in the seller registration process. This implementation includes auto-activation, admin review, and registration completion logic.

> **Updated**: Address details now require **admin review** (no longer auto-approved). Post-registration address updates use the **pending changes pattern** (same as store/bank/business) — live data is never overwritten until admin approves.

## Features Implemented

### 1. Database Schema
- **Model**: `SellerAddressDetails`
- **Status Enum**: `AddressDetailsStatus` (ACTIVE, DISABLED, PENDING, APPROVED, REJECTED)
- **Three Address Types** (treated as one unit for review):
  - **Business Address** (always required)
  - **Warehouse Address** (optional, can be same as business)
  - **Return Address** (optional, can be same as business)
  
- **Fields per Address**:
  - Contact Name
  - Contact Number  
  - Address Line 1
  - Address Line 2 (optional)
  - **Latitude** (map pinpoint, Decimal 10,7) — used by Koombiyo pickup API
  - **Longitude** (map pinpoint, Decimal 10,7) — used by Koombiyo pickup API
  - Country, Province, District, City (with relations)

- **Admin Review Fields** (registration):
  - `addressReviewStatus` — APPROVED / REJECTED
  - `addressRejectReasonId` — FK to `RejectionReason` (section: ADDRESS_DETAILS)
  - `addressCustomReason` — free-text explanation

- **Pending Change Fields** (post-registration account updates):
  - `pending*` mirror of all address fields (business, warehouse, return)
  - `pendingAddressReviewStatus` — PENDING / APPROVED / REJECTED
  - `pendingAddressRejectReasonId`, `pendingAddressCustomReason`
  - `pendingAddressSubmittedAt`, `pendingAddressReviewedAt`, `pendingAddressReviewedBy`

### 2. Status Workflow

#### Registration (first-time)
```
DISABLED (created at signup)
   ↓ (when bank details becomes PENDING)
ACTIVE (seller can now submit)
   ↓ (seller submits address details)
PENDING (awaits admin review)
   ↓ (admin approves)
APPROVED → isRegistrationComplete = true ✅
   or
   ↓ (admin rejects)
REJECTED → seller resubmits → PENDING → admin reviews again
```

#### Post-Registration Account Update (pending changes pattern)
```
status = APPROVED (seller already registered, stays selling)
   ↓ (seller submits update)
pendingAddressReviewStatus = PENDING (live data untouched)
   ↓ (admin approves)
pending fields promoted to live fields ✅ (status stays APPROVED)
   or
   ↓ (admin rejects)
pending fields cleared ✅ (live data stays as old approved version)
Seller never loses ability to sell
```

### 3. API Endpoints

#### Registration: `/partner-registration/ecommerce/seller/address-details`

| Method | Endpoint | Description | Auth |
|--------|----------|-------------|------|
| POST | `/initialize` | Activate address details (DISABLED → ACTIVE) | SellerJWT |
| GET | `/` | Get address details with location names | SellerJWT |
| POST | `/submit` | Submit address details → PENDING (awaits admin review) | SellerJWT |

#### Account Management: `/partners/ecommerce/account/address-details`

| Method | Endpoint | Description | Auth |
|--------|----------|-------------|------|
| GET | `/` | Get current + pending address details | SellerJWT |
| POST | `/update` | Submit address change → stored in pending fields | SellerJWT |

#### Admin: `/admin/sellers/:sellerId`

| Method | Endpoint | Description | Auth |
|--------|----------|-------------|------|
| POST | `/review/address-details` | Approve or reject address (registration or pending change) | AdminJWT |

### 4. Auto-Activation Logic
**Trigger**: When bank details status changes to PENDING  
**Action**: Address details status changes from DISABLED to ACTIVE  
**Location**: `BankDetailsService.submitBankDetails()`

### 5. Admin Review Logic
**Trigger**: Admin calls `POST /admin/sellers/:sellerId/review/address-details`

**For initial registration** (`status === PENDING`):
1. APPROVE → `status = APPROVED`, `approvedAt = now`, `isRegistrationComplete = true`
2. REJECT → `status = REJECTED`, seller must resubmit

**For post-registration account update** (`pendingAddressReviewStatus === PENDING`):
1. APPROVE → all `pending*` fields copied to live fields, pending fields cleared, `status` stays APPROVED
2. REJECT → `pending*` fields cleared, live data untouched, `status` stays APPROVED, seller stays active

**One rejection reason** seeded:
- `ADDRESS_DETAILS.addressDetails.COORDINATES_MISMATCH` — "Select city on the map that matches the map location"

### 6. Registration Status API Updates
Updated `GET /partners/ecommerce/registration/store/registration-status` to include:

```json
{
  "addressDetailsStatus": {
    "isInitialized": true,
    "status": "APPROVED",
    "submittedAt": "2024-01-01T00:00:00.000Z",
    "approvedAt": "2024-01-01T00:00:00.000Z",
    "rejectedAt": null,
    "adminComments": null
  }
}
```

### 7. Next Step Logic
The registration status API now returns these address-related next steps:

- `WAITING_FOR_ADDRESS_DETAILS_ACTIVATION` - Address details is still DISABLED
- `SUBMIT_ADDRESS_DETAILS` - Address details is ACTIVE but not submitted
- `RESUBMIT_ADDRESS_DETAILS` - Address details was REJECTED
- `REGISTRATION_COMPLETE` - Address details is APPROVED, registration complete!

## Files Created

### DTOs
1. `src/partner-registration/ecommerce/seller-address-details/dto/submit-address-details.dto.ts`
   - Comprehensive validation for all three address types
   - Conditional validation (warehouse/return only required if not same as business)
   - Mobile number validation: `/^7[0-9]{8}$/`
   - String trimming via Transform decorator
   - MaxLength constraints
   - **Latitude/longitude required for business; optional for warehouse/return when same-as-business**
   - **Coordinate bounds validated against Sri Lanka map bounds (5.55–10.15, 79.35–82.25)**

2. `src/partner-registration/ecommerce/seller-address-details/dto/address-details-response.dto.ts`
   - Complete response with all address fields
   - Includes location names (not just IDs)
   - Status and admin comments
   - Timestamps
   - **Includes `businessLatitude`, `businessLongitude`, `warehouseLatitude`, `warehouseLongitude`, `returnLatitude`, `returnLongitude` (number | null)**

3. `src/partner-registration/ecommerce/seller-address-details/dto/index.ts`
   - Barrel export for DTOs

### Service
4. `src/partner-registration/ecommerce/seller-address-details/services/address-details.service.ts`
   - `createAddressDetailsDisabled()` - Create during signup
   - `initializeAddressDetails()` - Activate when bank details submitted
   - `getAddressDetails()` - Retrieve with location names
   - `submitAddressDetails()` - Submit with auto-approval + registration completion
   - Validation methods for business, warehouse, return addresses
   - Location validation (country → province → district → city hierarchy)
   - **Coordinates stored per address; auto-copied from business when same-as-business**
   - **`mapToResponse()` casts Prisma `Decimal` → `Number` for clean JSON output**

### Controller
5. `src/partner-registration/ecommerce/seller-address-details/controllers/address-details.controller.ts`
   - POST `/initialize` - Optional, for testing
   - GET `/` - Get address details
   - POST `/submit` - Submit with auto-approval

### Module
6. `src/partner-registration/ecommerce/seller-address-details/address-details.module.ts`
   - Imports: PrismaModule, CommonModule
   - Exports: AddressDetailsService (for use in other modules)

### Coordinate Validation Decorator (NEW)
7. `src/common/decorators/is-valid-coordinates.decorator.ts`
   - `IsValidSriLankaCoordinates` — validates lat/lon within Sri Lanka bounds
   - Bounds match frontend Flutter `LatLngBounds`: SW(5.55, 79.35) NE(10.15, 82.25)

### Database
8. `prisma/migrations/20251218103334_add_seller_address_details/migration.sql`
   - Creates `SellerAddressDetails` table
   - Creates `AddressDetailsStatus` enum
   - Adds foreign key constraints

## Files Modified

### Integration with Seller Auth (Auto-Create)
8. `src/partners-auth/ecommerce/services/seller-auth.service.ts`
   - Added import for `AddressDetailsService`
   - Added service injection in constructor
   - Added `createAddressDetailsDisabled()` call during signup

9. `src/partners-auth/ecommerce/ecommerce-auth.module.ts`
   - Added `AddressDetailsModule` import

### Integration with Bank Details (Auto-Activate)
10. `src/partner-registration/ecommerce/bank-details/services/bank-details.service.ts`
    - Added import for `AddressDetailsService` (with forwardRef)
    - Added service injection in constructor
    - Added `initializeAddressDetails()` call when bank details submitted

11. `src/partner-registration/ecommerce/bank-details/bank-details.module.ts`
    - Added `AddressDetailsModule` import (with forwardRef)

### Registration Status API
12. `src/partner-registration/ecommerce/store-details/dto/store-response.dto.ts`
    - Added `addressDetailsStatus` field to `RegistrationStatusResponseDto`

13. `src/partner-registration/ecommerce/store-details/services/store-details.service.ts`
    - Added `addressDetails` to Prisma include
    - Updated next-step logic to include address details steps
    - Added address details status to response

### App Module
14. `src/app.module.ts`
    - Added `AddressDetailsModule` import

### Database Schema
15. `prisma/schema.prisma`
    - Added `SellerAddressDetails` model
    - Added `AddressDetailsStatus` enum
    - Added `addressDetails` relation to `SellerAccount`
    - Updated `Country`, `Province`, `District`, `City` with three address relation types each
    - **Added `businessLatitude`, `businessLongitude` — Decimal(10,7)**
    - **Added `warehouseLatitude`, `warehouseLongitude` — Decimal(10,7)**
    - **Added `returnLatitude`, `returnLongitude` — Decimal(10,7)**

### Account Address Edit (Separate Module)
16. `src/partner-account/ecommerce/seller-details/address-details/dto/update-address-details.dto.ts`
    - Same coordinate fields and validation as registration DTO

17. `src/partner-account/ecommerce/seller-details/address-details/dto/address-details-response.dto.ts`
    - **Includes all 6 coordinate fields in response**

18. `src/partner-account/ecommerce/seller-details/address-details/services/address-details.service.ts`
    - **Saves coordinates on update; auto-copies from business when same-as-business**
    - **`mapToResponse()` casts Prisma `Decimal` → `Number`**

### Koombiyo Integration
19. `src/logistics/koombiyo/pickup/koombiyo-pickup.service.ts`
    - **Reads `warehouseLatitude`/`warehouseLongitude` for pickup GPS location**
    - **Falls back to `businessLatitude`/`businessLongitude` if warehouse not set**
    - **Throws clear error if no coordinates found — prevents silent failure**

## Testing Guide

### 1. Complete Registration Flow

```http
### Step 1: Signup (creates address details in DISABLED status)
POST {{baseUrl}}/partners/ecommerce/auth/signup/initiate
Content-Type: application/json

{
  "mobile": "0771234567",
  "password": "MyPassword123!",
  "confirmPassword": "MyPassword123!",
  "termsAccepted": true
}

### Step 2: Verify mobile, add email, verify email (standard flow)
# ... (see existing documentation)

### Step 3: Submit store details
# ... (see existing documentation)

### Step 4: Submit business details (activates bank details)
# ... (see existing documentation)

### Step 5: Submit bank details (activates address details)
POST {{baseUrl}}/partners/ecommerce/registration/bank-details/submit
Authorization: Bearer {{sellerToken}}
Content-Type: multipart/form-data

# ... bank details form data

### Step 6: Check registration status (should show address details ACTIVE)
GET {{baseUrl}}/partners/ecommerce/registration/store/registration-status
Authorization: Bearer {{sellerToken}}

# Response should include:
# "nextStep": "SUBMIT_ADDRESS_DETAILS"

### Step 7: Get address details (should be ACTIVE with no data)
GET {{baseUrl}}/partner-registration/ecommerce/seller/address-details
Authorization: Bearer {{sellerToken}}

# Response:
# {
#   "status": "ACTIVE",
#   "businessContactName": null,
#   ...
# }

### Step 8: Submit address details (auto-approves and completes registration)
POST {{baseUrl}}/partner-registration/ecommerce/seller/address-details/submit
Authorization: Bearer {{sellerToken}}
Content-Type: application/json

{
  "businessContactName": "John Doe",
  "businessContactNumber": "771234567",
  "businessAddressLine1": "123 Main Street",
  "businessAddressLine2": "Floor 2",
  "businessLatitude": 6.927079,
  "businessLongitude": 80.778916,
  "businessCountryId": "{{countryId}}",
  "businessProvinceId": "{{provinceId}}",
  "businessDistrictId": "{{districtId}}",
  "businessCityId": "{{cityId}}",
  "isWarehouseSameAsBusiness": true,
  "isReturnSameAsBusiness": false,
  "returnContactName": "Jane Doe",
  "returnContactNumber": "777654321",
  "returnAddressLine1": "456 Return Street",
  "returnAddressLine2": null,
  "returnLatitude": 6.930000,
  "returnLongitude": 80.775000,
  "returnCountryId": "{{countryId}}",
  "returnProvinceId": "{{provinceId}}",
  "returnDistrictId": "{{districtId}}",
  "returnCityId": "{{cityId}}"
}

# Response:
# {
#   "status": "APPROVED",
#   "submittedAt": "2024-01-01T00:00:00.000Z",
#   "approvedAt": "2024-01-01T00:00:00.000Z",
#   ...
# }

### Step 9: Check registration status (should be REGISTRATION_COMPLETE)
GET {{baseUrl}}/partners/ecommerce/registration/store/registration-status
Authorization: Bearer {{sellerToken}}

# Response should include:
# "isRegistrationComplete": true
# "nextStep": "REGISTRATION_COMPLETE"
```

### 2. Test Initialize Endpoint (Optional)

```http
POST {{baseUrl}}/partner-registration/ecommerce/seller/address-details/initialize
Authorization: Bearer {{sellerToken}}

# Response:
# {
#   "message": "Address details initialized successfully"
# }
```

### 3. Test Same-as-Business Logic

#### Warehouse same as business:
```json
{
  "businessContactName": "John Doe",
  "businessContactNumber": "771234567",
  "businessAddressLine1": "123 Main Street",
  "businessLatitude": 6.927079,
  "businessLongitude": 80.778916,
  "businessCountryId": "{{countryId}}",
  "businessProvinceId": "{{provinceId}}",
  "businessDistrictId": "{{districtId}}",
  "businessCityId": "{{cityId}}",
  "isWarehouseSameAsBusiness": true,
  "isReturnSameAsBusiness": true
}
```
✅ Warehouse and return fields are **not required**  
✅ System automatically copies business address and coordinates to warehouse and return

#### Different warehouse and return:
```json
{
  "businessContactName": "John Doe",
  "businessContactNumber": "771234567",
  "businessAddressLine1": "123 Main Street",
  "businessLatitude": 6.927079,
  "businessLongitude": 80.778916,
  "businessCountryId": "{{countryId}}",
  "businessProvinceId": "{{provinceId}}",
  "businessDistrictId": "{{districtId}}",
  "businessCityId": "{{cityId}}",
  "isWarehouseSameAsBusiness": false,
  "warehouseContactName": "Warehouse Manager",
  "warehouseContactNumber": "772222222",
  "warehouseAddressLine1": "Warehouse Street 456",
  "warehouseLatitude": 6.925000,
  "warehouseLongitude": 80.770000,
  "warehouseCountryId": "{{countryId}}",
  "warehouseProvinceId": "{{provinceId}}",
  "warehouseDistrictId": "{{districtId}}",
  "warehouseCityId": "{{cityId}}",
  "isReturnSameAsBusiness": false,
  "returnContactName": "Returns Dept",
  "returnContactNumber": "773333333",
  "returnAddressLine1": "Returns Center 789",
  "returnLatitude": 6.930000,
  "returnLongitude": 80.775000,
  "returnCountryId": "{{countryId}}",
  "returnProvinceId": "{{provinceId}}",
  "returnDistrictId": "{{districtId}}",
  "returnCityId": "{{cityId}}"
}
```
✅ All warehouse and return fields are **required** including coordinates

## Validation Rules

### Business Address (Always Required)
- `businessContactName`: Required, max 200 chars, trimmed
- `businessContactNumber`: Required, must match `/^7[0-9]{8}$/`, trimmed
- `businessAddressLine1`: Required, max 500 chars, trimmed
- `businessAddressLine2`: Optional, max 500 chars, trimmed
- `businessLatitude`: Required, number, Sri Lanka bounds: `5.55 to 10.15`
- `businessLongitude`: Required, number, Sri Lanka bounds: `79.35 to 82.25`
- `businessCountryId`: Required, must exist in database
- `businessProvinceId`: Required, must exist and belong to country
- `businessDistrictId`: Required, must exist and belong to province
- `businessCityId`: Required, must exist and belong to district

### Warehouse Address (Conditional)
- If `isWarehouseSameAsBusiness = true`: No fields required — system auto-copies from business (including coordinates)
- If `isWarehouseSameAsBusiness = false`: All fields required including `warehouseLatitude` / `warehouseLongitude`

### Return Address (Conditional)
- If `isReturnSameAsBusiness = true`: No fields required — system auto-copies from business (including coordinates)
- If `isReturnSameAsBusiness = false`: All fields required including `returnLatitude` / `returnLongitude`

### Coordinate Bounds (Sri Lanka)
Matches the frontend Flutter map `LatLngBounds`:
```
southwest: LatLng(5.55, 79.35)
northeast: LatLng(10.15, 82.25)
```
Coordinates outside these bounds are rejected with `400 Bad Request`.

## Database Migration

```bash
# Migration created and applied:
npx prisma migrate dev --name add_seller_address_details

# Result:
Migration: 20251218103334_add_seller_address_details
Status: ✅ Applied
Prisma Client: ✅ Generated (v6.19.0)
```

## Key Business Logic

### 1. Auto-Creation (Signup)
When a seller completes email verification:
1. Create `SellerAccount`
2. Create `Store` (DISABLED)
3. Create `BusinessDetails` (DISABLED)
4. Create `BankDetails` (DISABLED)
5. ✅ **Create `AddressDetails` (DISABLED)**

### 2. Auto-Activation (Bank Details Submission)
When seller submits bank details:
1. Update bank details to PENDING
2. ✅ **Activate address details (DISABLED → ACTIVE)**

### 3. Auto-Approval (Address Details Submission)
When seller submits address details:
1. Validate all required fields
2. Validate location hierarchy (country → province → district → city)
3. Copy business address to warehouse if `isWarehouseSameAsBusiness = true`
4. Copy business address to return if `isReturnSameAsBusiness = true`
5. Update address details with all data
6. ✅ **Set status to APPROVED (automatic approval)**
7. ✅ **Set seller.isRegistrationComplete = true**

### 4. Registration Completion
When address details is approved:
- Seller registration is now **COMPLETE**
- Seller can now access all partner features
- No admin approval needed for address details

## Integration Points

### Seller Auth Service
- Creates address details in DISABLED status during signup
- Located: `SellerAuthService.verifyEmailAndComplete()`

### Bank Details Service
- Activates address details when bank details submitted
- Located: `BankDetailsService.submitBankDetails()`

### Store Details Service
- Returns address details status in registration status API
- Located: `StoreDetailsService.getRegistrationStatus()`

## Error Handling

### Validation Errors
- Missing required fields (business address)
- Invalid mobile number format
- Missing conditional fields (warehouse/return when not same as business)
- Invalid location IDs
- Location hierarchy mismatch (e.g., city doesn't belong to district)

### Status Errors
- Cannot submit if status is not ACTIVE or REJECTED
- Address details not found

### Success Messages
- Address details initialized successfully
- Address details retrieved successfully
- Address details submitted and approved successfully
- Registration complete!

## Next Steps (Future Enhancements)

1. ⏸️ **Admin Rejection Flow** (if needed)
   - Allow admin to reject address details
   - Seller can resubmit with corrections

2. ⏸️ **Address History**
   - Track changes to addresses
   - Audit trail for compliance

3. ⏸️ **Multiple Warehouses**
   - Support for multiple warehouse locations
   - Main warehouse + additional warehouses

4. ⏸️ **Return Centers**
   - Multiple return centers per seller
   - Regional return processing

## Status Summary

✅ **COMPLETED**:
- Database schema and migration
- DTOs with comprehensive validation
- Service layer with all business logic
- Controller with three endpoints
- Module setup and exports
- Integration with seller auth (auto-create)
- Integration with bank details (auto-activate)
- Registration status API updates
- Auto-approval logic
- Registration completion logic
- TypeScript compilation (no errors)
- **GPS coordinates (latitude/longitude) per address via map pinpoint**
- **Coordinate validation against Sri Lanka bounds (5.55–10.15, 79.35–82.25)**
- **Auto-copy coordinates when warehouse/return is same as business**
- **Koombiyo pickup uses warehouse coordinates for pickup GPS location**

✅ **READY FOR TESTING**: All endpoints are functional and ready to test!

## Implementation Date
December 18, 2024

## Migration ID
`20251218103334_add_seller_address_details`

## Database Tables Modified
- `SellerAddressDetails` (created)
- `SellerAccount` (added relation)
- `Country`, `Province`, `District`, `City` (added relations)

## Enums Created
- `AddressDetailsStatus`: ACTIVE | DISABLED | PENDING | APPROVED | REJECTED
