# Business Details Validation Update

## Overview
Updated the business details validation to return all validation errors at once instead of throwing errors one by one. This provides a better user experience by showing all issues that need to be fixed in a single response.

## Changes Made

### Modified File
- `src/partner-registration/ecommerce/business-details/services/business-details.service.ts`

### What Changed
The `validateBusinessDetails` method now:
1. Collects all validation errors in an `errors` object
2. Returns all errors together in a structured format
3. Clearly identifies which field has which error

## Error Response Format

### Example Response (Company Seller)
```json
{
  "message": "Validation failed",
  "statusCode": 400,
  "error": "Bad Request",
  "errors": {
    "legalName": "Unable to register this legal name",
    "brNumber": "Unable to register this registration number",
    "picPassportNumber": "Unable to register this passport number",
    "businessWhatsappNumber": "Business WhatsApp number must be verified before submitting",
    "picNicFront": "Person in charge NIC front side image is required"
  }
}
```

### Example Response (Local Seller)
```json
{
  "message": "Validation failed",
  "statusCode": 400,
  "error": "Bad Request",
  "errors": {
    "sellerNicNumber": "This NIC number is already registered",
    "sellerWhatsappNumber": "WhatsApp number must be verified before submitting",
    "sellerNicBack": "NIC back side image is required"
  }
}
```

## Field Names in Error Response

### For Company Sellers
- `legalName` - Legal company name
- `brNumber` - Business registration number
- `picNicNumber` - Person in charge NIC number
- `picPassportNumber` - Person in charge passport number
- `businessWhatsappNumber` - Business WhatsApp number
- `businessRegistrationCert` - Business registration certificate file
- `picNicFront` - PIC NIC front image
- `picNicBack` - PIC NIC back image
- `picPassport` - PIC passport image

### For Local Sellers
- `sellerNicNumber` - Seller NIC number
- `sellerPassportNumber` - Seller passport number
- `sellerWhatsappNumber` - Seller WhatsApp number
- `sellerNicFront` - Seller NIC front image
- `sellerNicBack` - Seller NIC back image
- `sellerPassport` - Seller passport image

## Benefits

1. **Better UX**: Users see all validation errors at once and can fix them all before resubmitting
2. **Clear Field Identification**: Each error is mapped to its specific field
3. **Reduced API Calls**: No need to submit multiple times to discover all errors
4. **Consistent Format**: All validation errors follow the same structure

## Testing

Test the validation by submitting business details with:
- Duplicate legal name
- Duplicate business registration number
- Duplicate passport/NIC numbers
- Missing required files
- Unverified WhatsApp numbers

All errors should be returned together in a single response.
