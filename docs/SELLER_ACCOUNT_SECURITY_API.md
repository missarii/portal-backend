# Seller Account Settings API

Base URL: `http://localhost:3000`  
All endpoints require: `Authorization: Bearer <seller_jwt_token>`

---

## Table of Contents
- [Get Account Settings](#get-account-settings)
- [Change Password](#change-password)
- [Change Mobile Number](#change-mobile-number)
- [Change Email Address](#change-email-address)

---

## Get Account Settings

### GET `/partners/ecommerce/account/settings`
Returns the seller's account credentials and security info.

**Request:** No body.

**Response `200`:**
```json
{
  "partnerId": "PP-LK-EC-12345678",
  "email": "john@example.com",
  "emailVerified": true,
  "mobile": "771234567",
  "mobileVerified": true,
  "lastPasswordChangeAt": "2024-01-01T00:00:00.000Z",
  "lastLoginAt": "2024-06-01T10:30:00.000Z",
  "createdAt": "2023-01-01T00:00:00.000Z"
}
```

> `lastPasswordChangeAt` is `null` if the seller has never changed their password since registration.

---

## Change Password

### Flow
```
Step 1: Send OTP  →  Step 2: Verify OTP  →  Step 3: Change Password
```

---

### POST `/partners/ecommerce/account/settings/change-password/send-email-otp`
Send OTP to the seller's registered email.

**Request:** No body.

**Response `200`:**
```json
{
  "message": "OTP sent to your registered email address",
  "email": "j***n@example.com",
  "expiresAt": "2024-01-01T00:05:00.000Z",
  "resendCooldown": 60
}
```

**Response `200` (already sent):**
```json
{
  "message": "OTP has already been sent recently",
  "email": "j***n@example.com",
  "expiresAt": "2024-01-01T00:05:00.000Z",
  "resendCooldown": 45
}
```

---

### POST `/partners/ecommerce/account/settings/change-password/send-mobile-otp`
Send OTP to the seller's registered mobile.

**Request:** No body.

**Response `200`:**
```json
{
  "message": "OTP sent to your registered mobile number",
  "mobile": "77****567",
  "expiresAt": "2024-01-01T00:05:00.000Z",
  "resendCooldown": 60
}
```

---

### POST `/partners/ecommerce/account/settings/change-password/verify-email-otp`
Verify the OTP sent to email.

**Request:**
```json
{ "code": "123456" }
```

**Response `200`:**
```json
{ "message": "OTP verified successfully. You may now change your password." }
```

**Errors:**
| Status | Message |
|--------|---------|
| `400` | The code you entered is incorrect |
| `400` | The code you entered has expired |

---

### POST `/partners/ecommerce/account/settings/change-password/verify-mobile-otp`
Verify the OTP sent to mobile.

**Request:**
```json
{ "code": "123456" }
```

**Response `200`:**
```json
{ "message": "OTP verified successfully. You may now change your password." }
```

---

### POST `/partners/ecommerce/account/settings/change-password`
Change password after OTP verification.

**Request:**
```json
{
  "newPassword": "NewPass@123",
  "confirmPassword": "NewPass@123"
}
```

**Password requirements:** min 8 chars, 1 uppercase, 1 lowercase, 1 number, 1 special character.

**Response `200`:**
```json
{ "message": "Password changed successfully" }
```

**Errors:**
| Status | Message |
|--------|---------|
| `400` | Passwords do not match |
| `400` | Password strength error (details in message) |
| `400` | Please verify OTP first |
| `409` | Use a different new password |

> On success: email and SMS notifications are sent to the seller.

---

## Change Mobile Number

### Flow
```
Step 1: Send OTP (one method)  →  Step 2: Verify identity (opens 10-min window)
  →  Step 3: Send OTP to new number  →  Step 4: Verify new number
```

---

### POST `/partners/ecommerce/account/settings/mobile/change/send-old-otp`
Send OTP to the seller's **current** mobile number.

**Request:** No body.

**Response `200`:**
```json
{
  "message": "OTP sent to your registered mobile number",
  "mobile": "77****567",
  "expiresAt": "2024-01-01T00:05:00.000Z",
  "resendCooldown": 60
}
```

---

### POST `/partners/ecommerce/account/settings/mobile/change/send-email-otp`
Alternative: Send OTP to the seller's registered email.

**Request:** No body.

**Response `200`:**
```json
{
  "message": "OTP sent to your registered email address",
  "email": "j***n@example.com",
  "expiresAt": "2024-01-01T00:05:00.000Z",
  "resendCooldown": 60
}
```

---

### POST `/partners/ecommerce/account/settings/mobile/change/verify-old`
Verify OTP sent to current mobile. Opens the 10-minute authorization window.

**Request:**
```json
{ "code": "123456" }
```

**Response `200`:**
```json
{
  "message": "Identity verified. You may now submit your new mobile number.",
  "expiresAt": "2024-01-01T00:10:00.000Z"
}
```

---

### POST `/partners/ecommerce/account/settings/mobile/change/verify-email`
Verify OTP sent to email. Opens the 10-minute authorization window.

**Request:**
```json
{ "code": "123456" }
```

**Response `200`:**
```json
{
  "message": "Identity verified. You may now submit your new mobile number.",
  "expiresAt": "2024-01-01T00:10:00.000Z"
}
```

---

### POST `/partners/ecommerce/account/settings/mobile/change/verify-password`
Alternative: Verify current password. Opens the 10-minute authorization window.

**Request:**
```json
{ "password": "CurrentPass@123" }
```

**Response `200`:**
```json
{
  "message": "Identity verified. You may now submit your new mobile number.",
  "expiresAt": "2024-01-01T00:10:00.000Z"
}
```

**Errors:**
| Status | Message |
|--------|---------|
| `400` | Incorrect password |

---

### POST `/partners/ecommerce/account/settings/mobile/change/send-new-otp`
Submit new mobile number and send OTP to it. Must be within the 10-minute window.

**Request:**
```json
{ "newMobile": "761234567" }
```

- `newMobile`: 9-digit Sri Lankan number starting with `7`

**Response `200`:**
```json
{
  "message": "OTP sent to your new mobile number",
  "mobile": "76****567",
  "expiresAt": "2024-01-01T00:05:00.000Z",
  "resendCooldown": 60
}
```

**Errors:**
| Status | Message |
|--------|---------|
| `400` | Identity verification required or expired. Please start over. |
| `409` | This is already your registered mobile number |
| `409` | Unable to register this mobile number |

---

### POST `/partners/ecommerce/account/settings/mobile/change/verify-new`
Verify OTP sent to new mobile. Finalizes the change.

**Request:**
```json
{ "code": "123456" }
```

**Response `200`:**
```json
{ "message": "Mobile number updated successfully" }
```

**Errors:**
| Status | Message |
|--------|---------|
| `400` | No pending mobile change request found |
| `400` | The code you entered is incorrect |
| `400` | The code you entered has expired |

---

## Change Email Address

### Flow
```
Step 1: Send OTP (one method)  →  Step 2: Verify identity (opens 10-min window)
  →  Step 3: Send OTP to new email  →  Step 4: Verify new email
```

---

### POST `/partners/ecommerce/account/settings/email/change/send-old-otp`
Send OTP to the seller's **current** email address.

**Request:** No body.

**Response `200`:**
```json
{
  "message": "OTP sent to your registered email address",
  "email": "j***n@example.com",
  "expiresAt": "2024-01-01T00:05:00.000Z",
  "resendCooldown": 60
}
```

---

### POST `/partners/ecommerce/account/settings/email/change/send-mobile-otp`
Alternative: Send OTP to the seller's registered mobile.

**Request:** No body.

**Response `200`:**
```json
{
  "message": "OTP sent to your registered mobile number",
  "mobile": "77****567",
  "expiresAt": "2024-01-01T00:05:00.000Z",
  "resendCooldown": 60
}
```

---

### POST `/partners/ecommerce/account/settings/email/change/verify-old`
Verify OTP sent to current email. Opens the 10-minute authorization window.

**Request:**
```json
{ "code": "123456" }
```

**Response `200`:**
```json
{
  "message": "Identity verified. You may now submit your new email address.",
  "expiresAt": "2024-01-01T00:10:00.000Z"
}
```

---

### POST `/partners/ecommerce/account/settings/email/change/verify-mobile`
Verify OTP sent to mobile. Opens the 10-minute authorization window.

**Request:**
```json
{ "code": "123456" }
```

**Response `200`:**
```json
{
  "message": "Identity verified. You may now submit your new email address.",
  "expiresAt": "2024-01-01T00:10:00.000Z"
}
```

---

### POST `/partners/ecommerce/account/settings/email/change/verify-password`
Alternative: Verify current password. Opens the 10-minute authorization window.

**Request:**
```json
{ "password": "CurrentPass@123" }
```

**Response `200`:**
```json
{
  "message": "Identity verified. You may now submit your new email address.",
  "expiresAt": "2024-01-01T00:10:00.000Z"
}
```

**Errors:**
| Status | Message |
|--------|---------|
| `400` | Incorrect password |

---

### POST `/partners/ecommerce/account/settings/email/change/send-new-otp`
Submit new email address and send OTP to it. Must be within the 10-minute window.

**Request:**
```json
{ "newEmail": "newemail@example.com" }
```

**Response `200`:**
```json
{
  "message": "OTP sent to your new email address",
  "email": "n***l@example.com",
  "expiresAt": "2024-01-01T00:05:00.000Z",
  "resendCooldown": 60
}
```

**Errors:**
| Status | Message |
|--------|---------|
| `400` | Identity verification required or expired. Please start over. |
| `409` | This is already your registered email address |
| `409` | Unable to register this email address |

---

### POST `/partners/ecommerce/account/settings/email/change/verify-new`
Verify OTP sent to new email. Finalizes the change.

**Request:**
```json
{ "code": "123456" }
```

**Response `200`:**
```json
{ "message": "Email address updated successfully" }
```

**Errors:**
| Status | Message |
|--------|---------|
| `400` | No pending email change request found |
| `400` | The code you entered is incorrect |
| `400` | The code you entered has expired |

---

## Common Error Responses

| Status | Scenario |
|--------|---------|
| `401` | Missing or invalid JWT token |
| `401` | Seller account is not active |
| `401` | Account is temporarily locked |
| `404` | Seller account not found |

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `OTP_EXPIRES_IN_SECONDS` | `300` | OTP validity period (5 minutes) |
| `OTP_RESEND_COOLDOWN` | `60` | Seconds before OTP can be resent |
| `MOBILE_CHANGE_WINDOW_MS` | `600000` | Authorization window duration (10 minutes) |
