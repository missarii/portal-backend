# Seller/Partner API Documentation

Complete API reference for the ecommerce partner/seller authentication system.

---

## Table of Contents

1. [Overview](#overview)
2. [Base URL](#base-url)
3. [Authentication](#authentication)
4. [Signup Flow](#signup-flow)
5. [Login Methods](#login-methods)
6. [Forgot Password Flow](#forgot-password-flow)
7. [Store Registration](#store-registration)
8. [Business Details Registration](#business-details-registration)
9. [Bank Details Registration](#bank-details-registration)
10. [Address Details Registration](#address-details-registration)
11. [API Endpoints](#api-endpoints)
12. [Data Models](#data-models)
13. [Error Handling](#error-handling)
14. [Testing Examples](#testing-examples)

---

## Overview

The Seller Authentication API provides a secure 4-step signup process for ecommerce partners. Sellers must verify both their mobile number and email address before their account is created.

### Key Features

- ✅ **Mobile Verification** - SMS OTP verification for Sri Lankan mobile numbers
- ✅ **Email Verification** - Email OTP verification required
- ✅ **Strong Password** - Enforced password complexity requirements
- ✅ **Partner ID** - Unique format: `PP-LK-EC-XXXXXXXX`
- ✅ **JWT Authentication** - Secure token-based auth with 7-day expiration
- ✅ **Verification Tracking** - Logs all verification attempts for security monitoring
- ✅ **Cross-registration Prevention** - Sellers cannot use buyer mobile/email and vice versa

---

## Base URL

```
http://localhost:3000/partners/ecommerce/auth
```

---

## Authentication

After successful registration, the API returns a JWT token. Include this token in the `Authorization` header for protected endpoints:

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

## Signup Flow

The seller signup process consists of 4 steps:

```
┌─────────────────────────────────────────────────────────────────────┐
│                        SELLER SIGNUP FLOW                           │
├─────────────────────────────────────────────────────────────────────┤
│                                                                     │
│  Step 1: INITIATE SIGNUP                                            │
│  ├── Input: Mobile + Password + Confirm Password + Terms            │
│  ├── Validation: Mobile format, password strength, terms accepted   │
│  ├── Check: Mobile not registered (seller or buyer)                 │
│  └── Action: Send SMS OTP to mobile                                 │
│                          │                                          │
│                          ▼                                          │
│  Step 2: VERIFY MOBILE OTP                                          │
│  ├── Input: Mobile + 6-digit OTP code                               │
│  ├── Validation: OTP matches, not expired                           │
│  └── Action: Mark mobile as verified                                │
│                          │                                          │
│                          ▼                                          │
│  Step 3: ADD EMAIL                                                  │
│  ├── Input: Mobile + Email                                          │
│  ├── Validation: Email format, email unique (seller and buyer)      │
│  └── Action: Send Email OTP to email address                        │
│                          │                                          │
│                          ▼                                          │
│  Step 4: VERIFY EMAIL & COMPLETE                                    │
│  ├── Input: Mobile + Email + 6-digit OTP code                       │
│  ├── Validation: OTP matches, not expired                           │
│  ├── Action: Create seller account in database                      │
│  ├── Generate: Partner ID (PP-LK-EC-XXXXXXXX)                       │
│  └── Return: JWT token + seller profile                             │
│                          │                                          │
│                          ▼                                          │
│  ✅ REGISTRATION COMPLETE                                           │
│  └── Next: Complete business profile (isRegistrationComplete=false) │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
```

---

## API Endpoints

### Signup Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/signup/initiate` | Step 1: Initiate signup with mobile, password, and terms |
| POST | `/signup/verify-mobile-otp` | Step 2: Verify mobile OTP |
| POST | `/signup/add-email` | Step 3: Add email and send OTP |
| POST | `/signup/verify-email` | Step 4: Verify email OTP and complete registration |
| POST | `/signup/resend-mobile-otp` | Resend mobile OTP |
| POST | `/signup/resend-email-otp` | Resend email OTP |

### Login Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/login` | Login with password (mobile or email identifier) |
| POST | `/login/get-code` | Request OTP for passwordless login |
| POST | `/login/verify-code` | Verify OTP and complete login |

---

### Step 1: Initiate Signup

**POST** `/partners/ecommerce/auth/signup/initiate`

Initiates the signup process by validating the mobile number, password, and terms acceptance. Sends an OTP to the provided mobile number.

#### Request Body

```json
{
  "mobile": "771234567",
  "password": "MyP@ssw0rd123",
  "confirmPassword": "MyP@ssw0rd123",
  "termsAccepted": true
}
```

#### Validation Rules

| Field | Rules |
|-------|-------|
| `mobile` | Required, 9 digits, starts with 7, no leading 0 |
| `password` | Required, min 8 chars, 1 uppercase, 1 lowercase, 1 number, 1 special char |
| `confirmPassword` | Required, must match password |
| `termsAccepted` | Required, must be `true` |

#### Success Response (200 OK)

```json
{
  "message": "OTP sent successfully to your mobile number",
  "mobile": "771234567",
  "expiresAt": "2025-11-27T10:05:00.000Z",
  "resendCooldown": 60,
  "nextStep": "verify-mobile-otp"
}
```

#### Error Responses

| Status | Error | Description |
|--------|-------|-------------|
| 400 | Please agree to terms to sign up | Terms not accepted |
| 400 | Password does not match | Passwords don't match |
| 400 | Password must contain... | Password strength validation failed |
| 409 | Unable to register this number | Mobile already registered |

---

### Step 2: Verify Mobile OTP

**POST** `/partners/ecommerce/auth/signup/verify-mobile-otp`

Verifies the OTP code sent to the mobile number.

#### Request Body

```json
{
  "mobile": "771234567",
  "code": "123456"
}
```

#### Validation Rules

| Field | Rules |
|-------|-------|
| `mobile` | Required, 9 digits, starts with 7 |
| `code` | Required, exactly 6 digits, numeric only |

#### Success Response (200 OK)

```json
{
  "message": "Mobile verified successfully",
  "mobile": "771234567",
  "nextStep": "add-email"
}
```

#### Error Responses

| Status | Error | Description |
|--------|-------|-------------|
| 400 | Please start signup process first | No active signup session |
| 400 | The code you entered is incorrect | Invalid OTP code |
| 400 | The code you entered has expired | OTP expired (5 minutes) |

---

### Step 3: Add Email

**POST** `/partners/ecommerce/auth/signup/add-email`

Adds an email address and sends an OTP to verify it.

#### Request Body

```json
{
  "mobile": "771234567",
  "email": "seller@example.com"
}
```

#### Validation Rules

| Field | Rules |
|-------|-------|
| `mobile` | Required, 9 digits, starts with 7 |
| `email` | Required, valid email format, unique |

#### Success Response (200 OK)

```json
{
  "message": "OTP sent successfully to your email address",
  "email": "seller@example.com",
  "expiresAt": "2025-11-27T10:10:00.000Z",
  "resendCooldown": 60,
  "nextStep": "verify-email-otp"
}
```

#### Error Responses

| Status | Error | Description |
|--------|-------|-------------|
| 400 | Please verify your mobile number first | Mobile not verified |
| 400 | Please start signup process first | No active signup session |
| 409 | Unable to register this email | Email already registered |

---

### Step 4: Verify Email & Complete Registration

**POST** `/partners/ecommerce/auth/signup/verify-email`

Verifies the email OTP and creates the seller account.

#### Request Body

```json
{
  "mobile": "771234567",
  "email": "seller@example.com",
  "code": "654321"
}
```

#### Validation Rules

| Field | Rules |
|-------|-------|
| `mobile` | Required, 9 digits, starts with 7 |
| `email` | Required, valid email format |
| `code` | Required, exactly 6 digits, numeric only |

#### Success Response (201 Created)

```json
{
  "message": "Registration completed successfully",
  "seller": {
    "id": "PP-LK-EC-7G92KX34",
    "mobile": "771234567",
    "email": "seller@example.com",
    "mobileVerified": true,
    "emailVerified": true,
    "isRegistrationComplete": false,
    "createdAt": "2025-11-27T10:00:00.000Z"
  },
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "nextStep": "complete-business-profile"
}
```

#### Error Responses

| Status | Error | Description |
|--------|-------|-------------|
| 400 | Please verify your mobile number first | Mobile not verified |
| 400 | Please start signup process first | No active signup session |
| 400 | Email does not match the one provided | Email mismatch |
| 400 | The code you entered is incorrect | Invalid OTP code |
| 400 | The code you entered has expired | OTP expired (5 minutes) |

---

### Resend Mobile OTP

**POST** `/partners/ecommerce/auth/signup/resend-mobile-otp`

Resends the OTP to the mobile number.

#### Request Body

```json
{
  "mobile": "771234567"
}
```

#### Success Response (200 OK)

```json
{
  "message": "OTP resent successfully",
  "mobile": "771234567",
  "expiresAt": "2025-11-27T10:15:00.000Z",
  "resendCooldown": 60
}
```

#### Error Responses

| Status | Error | Description |
|--------|-------|-------------|
| 400 | Please start signup process first | No active signup session |
| 400 | Please wait X seconds... | Cooldown period (60 seconds) |

---

### Resend Email OTP

**POST** `/partners/ecommerce/auth/signup/resend-email-otp`

Resends the OTP to the email address.

#### Request Body

```json
{
  "mobile": "771234567",
  "email": "seller@example.com"
}
```

#### Success Response (200 OK)

```json
{
  "message": "OTP resent successfully to your email",
  "email": "seller@example.com",
  "expiresAt": "2025-11-27T10:20:00.000Z",
  "resendCooldown": 60
}
```

#### Error Responses

| Status | Error | Description |
|--------|-------|-------------|
| 400 | Please verify your mobile number first | Mobile not verified |
| 400 | Please start signup process first | No active signup session |
| 400 | Please wait X seconds... | Cooldown period (60 seconds) |

---

## Login Methods

The seller login supports multiple authentication methods:

```
┌─────────────────────────────────────────────────────────────────────┐
│                        SELLER LOGIN METHODS                         │
├─────────────────────────────────────────────────────────────────────┤
│                                                                     │
│  Method 1: PASSWORD LOGIN                                           │
│  ├── Input: Identifier (mobile/email) + Password                    │
│  ├── Validation: Check credentials, account status                  │
│  ├── Security: Track failed attempts, lock after 5 failures         │
│  └── Return: JWT token + seller profile                             │
│                                                                     │
│  Method 2: OTP LOGIN (Two-Step)                                     │
│  ├── Step A: Request OTP                                            │
│  │   ├── Input: Identifier (mobile/email)                           │
│  │   ├── Action: Send OTP via SMS (mobile) or Email                 │
│  │   └── Return: Confirmation message                               │
│  │                       │                                          │
│  │                       ▼                                          │
│  └── Step B: Verify OTP                                             │
│      ├── Input: Identifier + 6-digit OTP                            │
│      ├── Validation: OTP matches, not expired                       │
│      └── Return: JWT token + seller profile                         │
│                                                                     │
├─────────────────────────────────────────────────────────────────────┤
│                        SECURITY FEATURES                            │
├─────────────────────────────────────────────────────────────────────┤
│  • Failed Login Tracking: Counts consecutive failed attempts        │
│  • Account Locking: Locks account after 5 failed attempts           │
│  • Lock Duration: 30 minutes automatic unlock                       │
│  • IP & Device Logging: Records login metadata                      │
│  • Last Login Tracking: Updates timestamp on successful login       │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
```

---

### Login Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/login` | Login with password |
| POST | `/login/get-code` | Request OTP for passwordless login |
| POST | `/login/verify-code` | Verify OTP and complete login |
| POST | `/login/resend-code` | Resend login OTP |

### Forgot Password Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/forgot-password/request` | Request password reset OTP |
| POST | `/forgot-password/verify-otp` | Verify OTP code |
| POST | `/forgot-password/reset` | Reset password with new password |
| POST | `/forgot-password/resend-otp` | Resend password reset OTP |

---

### Password Login

**POST** `/partners/ecommerce/auth/login`

Authenticates a seller using their mobile/email and password.

#### Request Body

```json
{
  "identifier": "771234567",
  "password": "MyP@ssw0rd123"
}
```

Or using email:

```json
{
  "identifier": "seller@example.com",
  "password": "MyP@ssw0rd123"
}
```

#### Validation Rules

| Field | Rules |
|-------|-------|
| `identifier` | Required, valid mobile (9 digits starting with 7) OR valid email format |
| `password` | Required, must not be empty |

#### Success Response (200 OK)

```json
{
  "message": "Login successful",
  "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "seller": {
    "partnerId": "PP-LK-EC-7G92KX34",
    "mobile": "771234567",
    "email": "seller@example.com",
    "isRegistrationComplete": false
  }
}
```

#### Error Responses

| Status | Error | Description |
|--------|-------|-------------|
| 401 | Invalid mobile number or password | Credentials incorrect (mobile) |
| 401 | Invalid email or password | Credentials incorrect (email) |
| 401 | Account is locked. Please try again in X minutes | Account locked due to failed attempts |
| 401 | Account not found | Seller account doesn't exist |

---

### Request Login OTP

**POST** `/partners/ecommerce/auth/login/get-code`

Requests an OTP for passwordless login. Sends OTP via SMS (if mobile) or Email (if email identifier).

#### Request Body

```json
{
  "identifier": "771234567"
}
```

Or using email:

```json
{
  "identifier": "seller@example.com"
}
```

#### Success Response (200 OK)

For mobile:

```json
{
  "message": "OTP sent successfully to your mobile number",
  "identifier": "771234567",
  "expiresAt": "2025-11-27T10:05:00.000Z",
  "resendCooldown": 60
}
```

For email:

```json
{
  "message": "OTP sent successfully to your email",
  "identifier": "seller@example.com",
  "expiresAt": "2025-11-27T10:05:00.000Z",
  "resendCooldown": 60
}
```

#### Error Responses

| Status | Error | Description |
|--------|-------|-------------|
| 401 | Account not found | Seller account doesn't exist |
| 401 | Account is locked. Please try again in X minutes | Account locked |
| 400 | Invalid identifier format | Not a valid mobile or email |

---

### Verify Login OTP

**POST** `/partners/ecommerce/auth/login/verify-code`

Verifies the OTP and completes the login process.

#### Request Body

```json
{
  "identifier": "771234567",
  "code": "123456"
}
```

Or using email:

```json
{
  "identifier": "seller@example.com",
  "code": "123456"
}
```

#### Validation Rules

| Field | Rules |
|-------|-------|
| `identifier` | Required, valid mobile OR valid email format |
| `code` | Required, exactly 6 digits |

#### Success Response (200 OK)

```json
{
  "message": "Login successful",
  "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "seller": {
    "partnerId": "PP-LK-EC-7G92KX34",
    "mobile": "771234567",
    "email": "seller@example.com",
    "isRegistrationComplete": false
  }
}
```

#### Error Responses

| Status | Error | Description |
|--------|-------|-------------|
| 401 | Invalid or expired OTP | OTP incorrect or expired |
| 401 | Account not found | Seller account doesn't exist |
| 401 | Account is locked. Please try again in X minutes | Account locked |

---

### Resend Login OTP

**POST** `/partners/ecommerce/auth/login/resend-code`

Resends the login OTP to the email or mobile. Subject to 60-second cooldown.

#### Request Body

```json
{
  "identifier": "771234567"
}
```

Or using email:

```json
{
  "identifier": "seller@example.com"
}
```

#### Validation Rules

| Field | Rules |
|-------|-------|
| `identifier` | Required, valid mobile OR valid email format |

#### Success Response (200 OK)

For mobile:

```json
{
  "message": "OTP resent to your mobile number",
  "identifier": "771234567",
  "expiresAt": "2025-12-01T10:05:00.000Z",
  "resendCooldown": 60
}
```

For email:

```json
{
  "message": "OTP resent to your email address",
  "identifier": "seller@example.com",
  "expiresAt": "2025-12-01T10:05:00.000Z",
  "resendCooldown": 60
}
```

#### Error Responses

| Status | Error | Description |
|--------|-------|-------------|
| 400 | Please wait X seconds before requesting a new code | Cooldown period active |
| 404 | Please enter a valid email or phone | Seller account doesn't exist |
| 401 | Your account is not active. Please contact support | Account not active |
| 401 | Account is temporarily locked. Try again in X minute(s) | Account locked |

---

## Forgot Password Flow

The forgot password process allows sellers to reset their password via OTP verification:

```
┌─────────────────────────────────────────────────────────────────────┐
│                    SELLER FORGOT PASSWORD FLOW                      │
├─────────────────────────────────────────────────────────────────────┤
│                                                                     │
│  Step 1: REQUEST PASSWORD RESET                                     │
│  ├── Input: Identifier (mobile or email)                            │
│  ├── Validation: Account exists, account is active                  │
│  └── Action: Send OTP via SMS (mobile) or Email                     │
│                          │                                          │
│                          ▼                                          │
│  Step 2: VERIFY OTP                                                 │
│  ├── Input: Identifier + 6-digit OTP code                           │
│  ├── Validation: OTP matches, not expired                           │
│  └── Action: Mark OTP as verified (allow password reset)            │
│                          │                                          │
│                          ▼                                          │
│  Step 3: RESET PASSWORD                                             │
│  ├── Input: Identifier + New Password + Confirm Password            │
│  ├── Validation: OTP verified, passwords match, strength check      │
│  ├── Check: New password != Old password                            │
│  ├── Action: Update password, clear failed attempts, unlock account │
│  └── Return: Success confirmation                                   │
│                          │                                          │
│                          ▼                                          │
│  ✅ PASSWORD RESET COMPLETE                                         │
│  └── Next: Login with new password                                  │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
```

---

### Forgot Password Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/forgot-password/request` | Request password reset OTP |
| POST | `/forgot-password/verify-otp` | Verify OTP code |
| POST | `/forgot-password/reset` | Reset password with new password |
| POST | `/forgot-password/resend-otp` | Resend password reset OTP |

---

### Request Password Reset

**POST** `/partners/ecommerce/auth/forgot-password/request`

Sends an OTP to the seller's registered email or mobile for password reset.

#### Request Body

```json
{
  "identifier": "771234567"
}
```

Or using email:

```json
{
  "identifier": "seller@example.com"
}
```

#### Validation Rules

| Field | Rules |
|-------|-------|
| `identifier` | Required, valid mobile (9 digits starting with 7) OR valid email format |

#### Success Response (200 OK)

For mobile:

```json
{
  "message": "OTP sent to your mobile number",
  "identifier": "771234567",
  "expiresAt": "2025-12-01T10:05:00.000Z",
  "resendCooldown": 60
}
```

For email:

```json
{
  "message": "OTP sent to your email address",
  "identifier": "seller@example.com",
  "expiresAt": "2025-12-01T10:05:00.000Z",
  "resendCooldown": 60
}
```

#### Error Responses

| Status | Error | Description |
|--------|-------|-------------|
| 404 | Incorrect email or phone | Seller account doesn't exist |
| 401 | Your account is not active. Please contact support | Account not active |

---

### Verify Password Reset OTP

**POST** `/partners/ecommerce/auth/forgot-password/verify-otp`

Verifies the OTP code sent for password reset.

#### Request Body

```json
{
  "identifier": "771234567",
  "code": "123456"
}
```

Or using email:

```json
{
  "identifier": "seller@example.com",
  "code": "123456"
}
```

#### Validation Rules

| Field | Rules |
|-------|-------|
| `identifier` | Required, valid mobile OR valid email format |
| `code` | Required, exactly 6 digits |

#### Success Response (200 OK)

```json
{
  "message": "OTP verified successfully. You may now reset your password.",
  "identifier": "771234567"
}
```

#### Error Responses

| Status | Error | Description |
|--------|-------|-------------|
| 400 | The code you entered is incorrect | Invalid OTP code |
| 400 | The code has expired. Please request a new one. | OTP expired |
| 404 | Incorrect email or phone | Seller account doesn't exist |

---

### Reset Password

**POST** `/partners/ecommerce/auth/forgot-password/reset`

Resets the password after OTP verification.

#### Request Body

```json
{
  "identifier": "771234567",
  "newPassword": "MyNewP@ssw0rd456",
  "confirmPassword": "MyNewP@ssw0rd456"
}
```

#### Validation Rules

| Field | Rules |
|-------|-------|
| `identifier` | Required, valid mobile OR valid email format |
| `newPassword` | Required, min 8 chars, 1 uppercase, 1 lowercase, 1 number, 1 special char |
| `confirmPassword` | Required, must match newPassword |

#### Success Response (200 OK)

```json
{
  "message": "Password reset successfully",
  "seller": {
    "id": "PP-LK-EC-7G92KX34",
    "mobile": "771234567",
    "email": "seller@example.com"
  }
}
```

#### Error Responses

| Status | Error | Description |
|--------|-------|-------------|
| 400 | Password does not match | Passwords don't match |
| 400 | Password must contain... | Password strength validation failed |
| 400 | Please verify OTP first | OTP not verified |
| 409 | Use a different new password | New password same as old password |
| 404 | Incorrect email or phone | Seller account doesn't exist |

---

### Resend Password Reset OTP

**POST** `/partners/ecommerce/auth/forgot-password/resend-otp`

Resends the password reset OTP. Subject to 60-second cooldown.

#### Request Body

```json
{
  "identifier": "771234567"
}
```

Or using email:

```json
{
  "identifier": "seller@example.com"
}
```

#### Validation Rules

| Field | Rules |
|-------|-------|
| `identifier` | Required, valid mobile OR valid email format |

#### Success Response (200 OK)

For mobile:

```json
{
  "message": "OTP resent to your mobile number",
  "identifier": "771234567",
  "expiresAt": "2025-12-01T10:05:00.000Z",
  "resendCooldown": 60
}
```

For email:

```json
{
  "message": "OTP resent to your email address",
  "identifier": "seller@example.com",
  "expiresAt": "2025-12-01T10:05:00.000Z",
  "resendCooldown": 60
}
```

#### Error Responses

| Status | Error | Description |
|--------|-------|-------------|
| 400 | Please wait X seconds before requesting a new code | Cooldown period active |
| 404 | Incorrect email or phone | Seller account doesn't exist |
| 401 | Your account is not active. Please contact support | Account not active |

---

## Store Registration

After completing authentication (signup), sellers must complete their store registration. **The store is automatically initialized** when the seller completes email verification - no manual initialization is needed.

### Store Registration Flow

```
┌─────────────────────────────────────────────────────────────────────┐
│                    STORE REGISTRATION FLOW                          │
├─────────────────────────────────────────────────────────────────────┤
│                                                                     │
│  After Authentication Complete (Email Verified)                     │
│                          │                                          │
│                          ▼                                          │
│  ✅ STORE AUTO-INITIALIZED                                          │
│  ├── Triggered: Automatically after email verification              │
│  ├── Auto-generates: Store ID (PTS-LK-EC-XXXXXXXX)                  │
│  ├── Store ID derived from: Partner ID (PP-LK-EC-XXXXXXXX)          │
│  └── Status: ACTIVE (empty store with no details)                   │
│                          │                                          │
│                          ▼                                          │
│  ✅ BUSINESS DETAILS AUTO-CREATED                                   │
│  ├── Triggered: Automatically after store initialization            │
│  ├── Linked to: Store ID and Partner ID                             │
│  └── Status: DISABLED (not yet accessible)                          │
│                          │                                          │
│                          ▼                                          │
│  Step 1: SUBMIT STORE DETAILS                                       │
│  ├── Required: Store Name (max 50 chars, unique)                    │
│  ├── Required: Category IDs (Level 1 categories, min 1)             │
│  ├── Status: Changes to PENDING (awaiting admin approval)           │
│  └── Triggers: Business Details status DISABLED → ACTIVE            │
│                          │                                          │
│                          ▼                                          │
│  Step 2: ADMIN REVIEW                                               │
│  ├── Status: APPROVED → Can proceed to next registration step       │
│  └── Status: REJECTED → Must resubmit with corrections              │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
```

### Store Status Workflow

| Status | Description |
|--------|-------------|
| `ACTIVE` | Initial state - store created, details not yet submitted |
| `PENDING` | Store details submitted, awaiting admin review |
| `APPROVED` | Admin approved - can proceed to next registration step |
| `REJECTED` | Admin rejected - seller must resubmit with corrections |
| `DISABLED` | Store disabled by admin or seller |

### Store ID Format

Store IDs are automatically generated from Partner IDs:

- **Partner ID**: `PP-LK-EC-XXXXXXXX` (Partner Prefix)
- **Store ID**: `PTS-LK-EC-XXXXXXXX` (Partner to Store Prefix)

Components:
- `PTS` - Partner to Store namespace
- `LK` - Country code (Sri Lanka)
- `EC` - Service code (Ecommerce)
- `XXXXXXXX` - Same 8-character alphanumeric as Partner ID

---

### Store Registration Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/partners/ecommerce/registration/store/initialize` | Initialize store (optional - auto-created on signup) |
| POST | `/partners/ecommerce/registration/store/submit` | Submit store details (name + categories) |
| GET | `/partners/ecommerce/registration/store` | Get store details |
| PUT | `/partners/ecommerce/registration/store` | Update store details |
| GET | `/partners/ecommerce/registration/store/status` | Get registration status (all steps) |

**Note:** 
- All endpoints require JWT authentication with the seller's token.
- Store is **automatically initialized** when seller completes email verification during signup.
- The `/initialize` endpoint is optional but available for manual initialization or testing.

---

### Initialize Store (Optional)

**POST** `/partners/ecommerce/registration/store/initialize`

Manually initializes a store with auto-generated Store ID. This is **optional** since stores are automatically created during signup.

**Use Cases:**
- Verify store was created successfully
- Manually create store if auto-initialization failed
- Testing/debugging purposes

#### Headers

```
Authorization: Bearer <JWT_TOKEN>
```

#### Success Response (201 Created)

```json
{
  "success": true,
  "message": "Store initialized successfully",
  "data": {
    "id": "cm4hj2k3l0001abcdef123456",
    "storeId": "PTS-LK-EC-7G92KX34",
    "storeName": null,
    "description": null,
    "categories": [],
    "logo": null,
    "banner": null,
    "url": null,
    "isHolidayMode": false,
    "holidayModeStartDate": null,
    "holidayModeEndDate": null,
    "status": "ACTIVE",
    "createdAt": "2025-12-10T08:00:00.000Z",
    "updatedAt": "2025-12-10T08:00:00.000Z",
    "submittedAt": null,
    "approvedAt": null,
    "rejectedAt": null
  }
}
```

#### Notes

- **Idempotent**: If store already exists, returns existing store details
- Store ID is derived from Partner ID (PP → PTS prefix)
- Initial status is `ACTIVE` (not yet submitted)
- Safe to call multiple times

---

### Submit Store Details

**POST** `/partners/ecommerce/registration/store/submit`

Submits store name and categories for admin review. Changes status to `PENDING`.

#### Headers

```
Authorization: Bearer <JWT_TOKEN>
```

#### Request Body

```json
{
  "storeName": "My Electronics Store",
  "categoryIds": [
    "cm4abc123def456ghi789jk01",
    "cm4abc123def456ghi789jk02"
  ]
}
```

#### Validation Rules

| Field | Rules |
|-------|-------|
| `storeName` | Required, max 50 characters, must be unique |
| `categoryIds` | Required, array of Level 1 category IDs, minimum 1 |

#### Success Response (200 OK)

```json
{
  "success": true,
  "message": "Store details submitted successfully. Awaiting admin approval.",
  "data": {
    "id": "cm4hj2k3l0001abcdef123456",
    "storeId": "PTS-LK-EC-7G92KX34",
    "storeName": "My Electronics Store",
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
      }
    ],
    "logo": null,
    "banner": null,
    "url": null,
    "isHolidayMode": false,
    "holidayModeStartDate": null,
    "holidayModeEndDate": null,
    "status": "PENDING",
    "createdAt": "2025-12-10T08:00:00.000Z",
    "updatedAt": "2025-12-10T08:05:00.000Z",
    "submittedAt": "2025-12-10T08:05:00.000Z",
    "approvedAt": null,
    "rejectedAt": null
  }
}
```

#### Error Responses

| Status | Error | Description |
|--------|-------|-------------|
| 400 | Store name is required | Store name missing |
| 400 | Store name must not exceed 50 characters | Name too long |
| 400 | At least one category is required | No categories provided |
| 400 | Invalid category IDs: ... | Category IDs not found or not Level 1 |
| 400 | Store details are already submitted and pending review | Already in PENDING status |
| 400 | Store is already approved. Use update endpoint instead | Already approved |
| 404 | Store not found. Please complete authentication first | Store not initialized |
| 409 | Store name already exists | Name taken by another store |

---

### Get Store Details

**GET** `/partners/ecommerce/registration/store`

Retrieves store details for the authenticated seller.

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
    "storeName": "My Electronics Store",
    "description": "Best electronics in Sri Lanka",
    "categories": [
      {
        "id": "cm4abc123def456ghi789jk01",
        "name": "Electronic Devices",
        "slug": "electronic-devices",
        "iconUrl": null
      }
    ],
    "logo": "https://example.com/logo.png",
    "banner": "https://example.com/banner.png",
    "url": null,
    "isHolidayMode": false,
    "holidayModeStartDate": null,
    "holidayModeEndDate": null,
    "status": "APPROVED",
    "createdAt": "2025-12-10T08:00:00.000Z",
    "updatedAt": "2025-12-10T09:00:00.000Z",
    "submittedAt": "2025-12-10T08:05:00.000Z",
    "approvedAt": "2025-12-10T08:30:00.000Z",
    "rejectedAt": null
  }
}
```

#### Response When Store Not Initialized

```json
{
  "success": true,
  "message": "Store not initialized",
  "data": null
}
```

---

### Update Store Details

**PUT** `/partners/ecommerce/registration/store`

Updates store details. Only allowed when status is `ACTIVE` (not yet submitted) or after modifications when `REJECTED`.

#### Headers

```
Authorization: Bearer <JWT_TOKEN>
```

#### Request Body

All fields are optional:

```json
{
  "storeName": "Updated Store Name",
  "categoryIds": ["cm4abc123def456ghi789jk03"],
  "description": "Updated description",
  "logo": "https://example.com/new-logo.png",
  "banner": "https://example.com/new-banner.png"
}
```

#### Validation Rules

| Field | Rules |
|-------|-------|
| `storeName` | Optional, max 50 characters, must be unique |
| `categoryIds` | Optional, array of Level 1 category IDs, min 1 if provided |
| `description` | Optional, max 500 characters |
| `logo` | Optional, must be valid URL |
| `banner` | Optional, must be valid URL |

#### Success Response (200 OK)

```json
{
  "success": true,
  "message": "Store details updated successfully",
  "data": {
    "id": "cm4hj2k3l0001abcdef123456",
    "storeId": "PTS-LK-EC-7G92KX34",
    "storeName": "Updated Store Name",
    "description": "Updated description",
    "categories": [
      {
        "id": "cm4abc123def456ghi789jk03",
        "name": "Home & Living",
        "slug": "home-living",
        "iconUrl": null
      }
    ],
    "logo": "https://example.com/new-logo.png",
    "banner": "https://example.com/new-banner.png",
    "url": null,
    "isHolidayMode": false,
    "holidayModeStartDate": null,
    "holidayModeEndDate": null,
    "status": "ACTIVE",
    "createdAt": "2025-12-10T08:00:00.000Z",
    "updatedAt": "2025-12-10T10:00:00.000Z",
    "submittedAt": null,
    "approvedAt": null,
    "rejectedAt": null
  }
}
```

#### Error Responses

| Status | Error | Description |
|--------|-------|-------------|
| 400 | Cannot update store while review is pending | Store in PENDING status |
| 400 | Invalid category IDs: ... | Category IDs not found or not Level 1 |
| 404 | Store not found | Store not initialized |
| 409 | Store name already exists | Name taken by another store |

---

### Get Registration Status

**GET** `/partners/ecommerce/registration/store/status`

Retrieves the status of all registration steps for the authenticated seller.

#### Headers

```
Authorization: Bearer <JWT_TOKEN>
```

#### Success Response (200 OK)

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
      "storeName": "My Electronics Store",
      "status": "PENDING",
      "submittedAt": "2025-12-10T08:05:00.000Z",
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
    "bankDetailsStatus": {
      "isInitialized": true,
      "accountNumber": null,
      "status": "DISABLED",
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

#### Possible `nextStep` Values

| Value | Description |
|-------|-------------|
| `VERIFY_MOBILE` | Mobile verification pending |
| `VERIFY_EMAIL` | Email verification pending |
| `INITIALIZE_STORE` | Store needs to be initialized |
| `SUBMIT_STORE_DETAILS` | Store details need to be submitted |
| `RESUBMIT_STORE_DETAILS` | Store was rejected, need to resubmit |
| `WAITING_FOR_BUSINESS_DETAILS_ACTIVATION` | Store submitted, waiting for business details to activate |
| `SUBMIT_BUSINESS_DETAILS` | Business details need to be submitted |
| `RESUBMIT_BUSINESS_DETAILS` | Business details rejected, need to resubmit |
| `WAITING_FOR_BANK_DETAILS_ACTIVATION` | Business details submitted, waiting for bank details to activate |
| `SUBMIT_BANK_DETAILS` | Bank details need to be submitted |
| `RESUBMIT_BANK_DETAILS` | Bank details rejected, need to resubmit |
| `WAITING_FOR_ADDRESS_DETAILS_ACTIVATION` | Bank details submitted, waiting for address details to activate |
| `SUBMIT_ADDRESS_DETAILS` | Address details need to be submitted |
| `RESUBMIT_ADDRESS_DETAILS` | Address details rejected, need to resubmit |
| `REGISTRATION_COMPLETE` | All steps completed, seller can start selling |
| `WAITING_FOR_ADMIN_APPROVAL` | Waiting for admin to approve one or more steps |

---

## Business Details Registration

After completing seller signup, business details are **automatically created with DISABLED status**. When store details are submitted and the store status changes to PENDING, the business details are **automatically activated**. This is **Step 2** of the 4-step seller registration process.

### Business Details Registration Flow

```
┌─────────────────────────────────────────────────────────────────────┐
│                  BUSINESS DETAILS REGISTRATION FLOW                 │
├─────────────────────────────────────────────────────────────────────┤
│                                                                     │
│  After Seller Signup (Email Verified)                               │
│                          │                                          │
│                          ▼                                          │
│  ✅ BUSINESS DETAILS AUTO-CREATED                                   │
│  ├── Triggered: Automatically after store initialization            │
│  ├── Status: DISABLED (not yet accessible)                          │
│  └── Data: Minimal (sellerId, partnerId, storeId)                   │
│                          │                                          │
│                          ▼                                          │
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

### Business Types

#### LOCAL_SELLER (Individual Seller)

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

#### COMPANY (Registered Business)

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

### Business Details Status Workflow

| Status | Description | Can Edit? | Next Actions |
|--------|-------------|-----------|------------|
| `DISABLED` | Initial state, not yet accessible | ❌ No | Activated when store becomes PENDING |
| `ACTIVE` | Ready for seller to fill in details | ✅ Yes | Fill details and submit |
| `PENDING` | Submitted, awaiting admin review | ❌ No | Admin approves or rejects |
| `APPROVED` | Admin approved | ❌ No | Proceed to next registration step |
| `REJECTED` | Admin rejected | ✅ Yes | Resubmit with corrections |

**Trigger Rules:**
1. **DISABLED → ACTIVE**: When Store status changes from ACTIVE to PENDING
2. **ACTIVE → PENDING**: When seller submits business details
3. **PENDING → APPROVED**: When admin approves
4. **PENDING → REJECTED**: When admin rejects

---

### File Upload Guidelines

**Allowed File Types:**
- **Images**: JPEG, JPG, PNG, WEBP
- **Documents**: PDF

**File Size Limit:**
- **Maximum**: 10MB per file

**S3 Bucket Structure:**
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

**File Naming Convention:**
- **Format**: `{timestamp}-{randomString}.{extension}`
- **Timestamp**: Unix timestamp in milliseconds
- **Random String**: 16 character hexadecimal
- **Example**: `1702387200000-a1b2c3d4e5f67890.jpg`

**Security:**
- All files stored with **ACL: private**
- Files only accessible via **signed URLs**
- Only authenticated sellers can upload files
- File size and type validated server-side

---

### Business Details Endpoints

**Base URL:** `/partners/ecommerce/registration/business-details`

All endpoints require seller JWT authentication.

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/initialize` | Initialize business details (optional - auto-created on signup) |
| GET | `/` | Get business details |
| POST | `/submit` | Submit business details with documents |
| POST | `/whatsapp/send-otp` | Send OTP to WhatsApp number |
| POST | `/whatsapp/verify-otp` | Verify WhatsApp OTP |
| POST | `/whatsapp/resend-otp` | Resend WhatsApp OTP |

**Note:** 
- Business details are **automatically created** when seller completes email verification during signup.
- The `/initialize` endpoint is optional but available for manual initialization or testing.

---

### Initialize Business Details (Optional)

**POST** `/partners/ecommerce/registration/business-details/initialize`

Manually initializes business details with DISABLED status. This is **optional** since business details are automatically created during signup.

**Use Cases:**
- Verify business details were created successfully
- Manually create business details if auto-initialization failed
- Testing/debugging purposes

#### Headers

```
Authorization: Bearer <JWT_TOKEN>
```

#### Success Response (201 Created)

```json
{
  "success": true,
  "message": "Business details initialized successfully",
  "data": {
    "id": "cm4xyz...",
    "partnerId": "PP-LK-EC-7G92KX34",
    "storeId": "PTS-LK-EC-7G92KX34",
    "businessType": null,
    "status": "DISABLED",
    "createdAt": "2025-12-16T08:47:44.000Z",
    "updatedAt": "2025-12-16T08:47:44.000Z"
  }
}
```

#### Notes

- **Idempotent**: If business details already exist, returns existing data
- Initial status is `DISABLED` (not yet accessible)
- Safe to call multiple times

---

### Get Business Details

**GET** `/partners/ecommerce/registration/business-details`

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

**POST** `/partners/ecommerce/registration/business-details/submit`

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

**POST** `/partners/ecommerce/registration/business-details/whatsapp/send-otp`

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

**POST** `/partners/ecommerce/registration/business-details/whatsapp/verify-otp`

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

**POST** `/partners/ecommerce/registration/business-details/whatsapp/resend-otp`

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

### SellerAccount

```typescript
{
  id: string;                    // Internal cuid
  partnerId: string;             // PP-LK-EC-XXXXXXXX (unique)
  email: string;                 // Unique email
  mobile: string;                // Unique mobile (9 digits)
  mobileVerified: boolean;       // SMS verified
  emailVerified: boolean;        // Email verified
  passwordHash: string;          // bcrypt hashed password
  salt: string;                  // bcrypt salt
  isRegistrationComplete: boolean; // False until business profile completed
  createdAt: DateTime;           // Account creation timestamp
  status: SellerStatus;          // ACTIVE, SUSPENDED, DELETED, PENDING_VERIFICATION
  authMethod: SellerAuthMethod;  // PASSWORD, GOOGLE, FACEBOOK
  socialLoginId: string?;        // Social login ID if applicable
  termsAccepted: boolean;        // Terms acceptance
  termsAcceptedAt: DateTime?;    // When terms were accepted
  timezone: string;              // Default: Asia/Colombo
  
  // Security fields
  failedLoginAttempts: number;   // Failed login attempt counter
  lockedUntil: DateTime?;        // Account lock expiry time
  lastLoginAt: DateTime?;        // Last successful login timestamp
  lastPasswordChangeAt: DateTime?; // Last password change
  passwordResetRequired: boolean; // Force password reset flag
}
```

### SellerOtp

```typescript
{
  id: string;                    // Internal cuid
  identifier: string;            // Mobile or email
  code: string;                  // 6-digit OTP
  expiresAt: DateTime;           // OTP expiry time
  verified: boolean;             // Whether OTP was verified
  purpose: SellerOtpPurpose;     // SIGNUP, LOGIN, PASSWORD_RESET, etc.
  createdAt: DateTime;           // OTP creation time
  sellerId: string?;             // Associated seller (optional)
}
```

### SellerVerification

```typescript
{
  id: string;                    // Internal cuid
  sellerId: string;              // Associated seller
  verificationType: VerificationType; // EMAIL_OTP, SMS_OTP, PASSWORD, etc.
  verificationStatus: VerificationStatus; // SUCCESS, FAILED, PENDING, EXPIRED
  ipAddress: string?;            // Client IP address
  deviceInfo: JSON?;             // Browser/OS/Device info
  attemptedAt: DateTime;         // When attempt was made
  completedAt: DateTime?;        // When completed (if successful)
  failureReason: string?;        // Reason for failure
  isSuspiciousIp: boolean;       // Flagged for suspicious activity
  geoLocation: JSON?;            // City, region, country, ISP
}
```

### Store

```typescript
{
  id: string;                    // Internal cuid
  storeId: string;               // PTS-LK-EC-XXXXXXXX (unique, derived from partnerId)
  storeName: string?;            // Store name (max 50 chars, unique when set)
  storeNameLower: string?;       // Lowercase for uniqueness check
  description: string?;          // Store description
  categoryIds: string[];         // Array of Level 1 category IDs (denormalized for quick access)
  logo: string?;                 // Logo URL
  banner: string?;               // Banner URL
  url: string?;                  // Store URL/slug
  isHolidayMode: boolean;        // Holiday mode flag
  holidayModeStartDate: DateTime?; // Holiday start date
  holidayModeEndDate: DateTime?; // Holiday end date
  status: StoreStatus;           // ACTIVE, PENDING, APPROVED, REJECTED, DISABLED
  adminCommands: JSON?;          // Admin commands {command, reason, commandedAt, commandedBy}
  sellerId: string;              // Associated seller (unique, one-to-one)
  storeCategories: StoreCategory[]; // Many-to-many relation with Category (for referential integrity)
  createdAt: DateTime;           // Store creation timestamp
  updatedAt: DateTime;           // Last update timestamp
  submittedAt: DateTime?;        // When store details were submitted
  approvedAt: DateTime?;         // When admin approved
  rejectedAt: DateTime?;         // When admin rejected
}
```

### StoreCategory (Junction Table)

```typescript
{
  id: string;                    // Internal cuid
  storeId: string;               // Foreign key to Store
  categoryId: string;            // Foreign key to Category
  store: Store;                  // Relation to Store (onDelete: Cascade)
  category: Category;            // Relation to Category (onDelete: Restrict)
  createdAt: DateTime;           // When category was assigned to store
}
```

**Note:** The Store model uses a **hybrid approach** for categories:
- **`categoryIds` String[]**: Denormalized array for fast queries without joins
- **`storeCategories` relation**: Junction table for database-level referential integrity

Both are kept in sync automatically via transactions. This provides:
- ✅ **Performance**: Fast queries using the array field
- ✅ **Data Integrity**: Database enforced foreign key constraints
- ✅ **Cascade Delete**: Store categories auto-delete when store is deleted
- ✅ **Restrict Delete**: Categories cannot be deleted if stores are using them

### BusinessDetails

```typescript
{
  id: string;                          // Internal CUID
  partnerId: string;                   // PP-LK-EC-XXXXXXXX (unique)
  storeId: string;                     // PTS-LK-EC-XXXXXXXX (unique)
  businessType: BusinessType | null;   // LOCAL_SELLER or COMPANY
  
  // Local Seller Fields
  sellerFullName: string | null;       // Max 100 characters
  sellerIdType: IdType | null;         // NIC or PASSPORT
  sellerNicNumber: string | null;      // Unique, 9 digits + V/X or 12 digits
  sellerPassportNumber: string | null; // Unique, max 20 characters
  sellerNicFrontUrl: string | null;    // S3 URL
  sellerNicBackUrl: string | null;     // S3 URL
  sellerPassportUrl: string | null;    // S3 URL
  sellerWhatsappNumber: string | null; // Unique, 9 digits starting with 7
  sellerWhatsappVerified: boolean;     // OTP verified
  
  // Company Fields
  legalName: string | null;                     // Unique, max 200 characters
  legalForm: string | null;                     // Max 100 characters
  businessRegistrationNumber: string | null;    // Unique, max 50 characters
  businessRegistrationCertUrl: string | null;   // S3 URL
  picFullName: string | null;                   // Person in Charge, max 100 characters
  picIdType: IdType | null;                     // NIC or PASSPORT
  picNicNumber: string | null;                  // 9 digits + V/X or 12 digits
  picPassportNumber: string | null;             // Max 20 characters
  picNicFrontUrl: string | null;                // S3 URL
  picNicBackUrl: string | null;                 // S3 URL
  picPassportUrl: string | null;                // S3 URL
  businessWhatsappNumber: string | null;        // Unique, 9 digits starting with 7
  businessWhatsappVerified: boolean;            // OTP verified
  
  // Status
  status: BusinessDetailsStatus;        // DISABLED, ACTIVE, PENDING, APPROVED, REJECTED
  adminCommands: JSON | null;           // Admin commands/notes
  
  // Timestamps
  createdAt: DateTime;                  // Record creation
  updatedAt: DateTime;                  // Last update
  submittedAt: DateTime | null;         // When submitted for review
  approvedAt: DateTime | null;          // When admin approved
  rejectedAt: DateTime | null;          // When admin rejected
  
  // Relations
  sellerId: string;                     // One-to-one with SellerAccount
}

### BankDetails

```typescript
{
  id: string;                          // Internal CUID
  partnerId: string;                   // Unique Partner ID
  storeId: string;                     // Unique Store ID
  
  // Account Information
  accountHolderName: string?;          // Account holder name (max 200 chars)
  accountNumber: string?;              // Account number (max 50 chars, unique)
  
  // Bank and Branch (Master Data References)
  bankId: string?;                     // Foreign key to Bank
  bank: Bank?;                         // Bank details (populated)
  branchId: string?;                   // Foreign key to Branch
  branch: Branch?;                     // Branch details (populated)
  
  // Bank Statement Document
  bankStatementUrl: string?;           // S3 URL to bank statement
  
  // Status and Admin Actions
  status: BankDetailsStatus;           // Current status (default: DISABLED)
  adminCommands: JSON?;                // Admin review commands/notes
  
  // Timestamps
  createdAt: DateTime;                 // When bank details were created
  updatedAt: DateTime;                 // Last update timestamp
  submittedAt: DateTime?;              // When submitted for review
  approvedAt: DateTime?;               // When admin approved
  rejectedAt: DateTime?;               // When admin rejected
  
  // Relations
  sellerId: string;                    // One-to-one with SellerAccount
}
```

### AddressDetails

```typescript
{
  id: string;                          // Internal CUID
  partnerId: string;                   // Unique Partner ID
  storeId: string;                     // Unique Store ID
  
  // Business Address (Always Required)
  businessContactName: string?;        // Contact name (max 200 chars)
  businessContactNumber: string?;      // Contact number (9 digits, starts with 7)
  businessAddressLine1: string?;       // Address line 1 (max 500 chars)
  businessAddressLine2: string?;       // Address line 2 (optional, max 500 chars)
  businessCountryId: string?;          // Foreign key to Country
  businessCountry: Country?;           // Country details (populated)
  businessProvinceId: string?;         // Foreign key to Province
  businessProvince: Province?;         // Province details (populated)
  businessDistrictId: string?;         // Foreign key to District
  businessDistrict: District?;         // District details (populated)
  businessCityId: string?;             // Foreign key to City
  businessCity: City?;                 // City details (populated)
  
  // Warehouse Address (Optional - can be same as business)
  isWarehouseSameAsBusiness: boolean;  // Flag to use business address
  warehouseContactName: string?;       // Contact name (max 200 chars)
  warehouseContactNumber: string?;     // Contact number (9 digits, starts with 7)
  warehouseAddressLine1: string?;      // Address line 1 (max 500 chars)
  warehouseAddressLine2: string?;      // Address line 2 (optional, max 500 chars)
  warehouseCountryId: string?;         // Foreign key to Country
  warehouseCountry: Country?;          // Country details (populated)
  warehouseProvinceId: string?;        // Foreign key to Province
  warehouseProvince: Province?;        // Province details (populated)
  warehouseDistrictId: string?;        // Foreign key to District
  warehouseDistrict: District?;        // District details (populated)
  warehouseCityId: string?;            // Foreign key to City
  warehouseCity: City?;                // City details (populated)
  
  // Return Address (Optional - can be same as business)
  isReturnSameAsBusiness: boolean;     // Flag to use business address
  returnContactName: string?;          // Contact name (max 200 chars)
  returnContactNumber: string?;        // Contact number (9 digits, starts with 7)
  returnAddressLine1: string?;         // Address line 1 (max 500 chars)
  returnAddressLine2: string?;         // Address line 2 (optional, max 500 chars)
  returnCountryId: string?;            // Foreign key to Country
  returnCountry: Country?;             // Country details (populated)
  returnProvinceId: string?;           // Foreign key to Province
  returnProvince: Province?;           // Province details (populated)
  returnDistrictId: string?;           // Foreign key to District
  returnDistrict: District?;           // District details (populated)
  returnCityId: string?;               // Foreign key to City
  returnCity: City?;                   // City details (populated)
  
  // Status and Admin Actions
  status: AddressDetailsStatus;        // Current status (default: DISABLED)
  adminCommands: JSON?;                // Admin review commands/notes
  
  // Timestamps
  createdAt: DateTime;                 // When address details were created
  updatedAt: DateTime;                 // Last update timestamp
  submittedAt: DateTime?;              // When submitted for review
  approvedAt: DateTime?;               // When auto-approved (same as submittedAt)
  rejectedAt: DateTime?;               // When admin rejected (future feature)
  
  // Relations
  sellerId: string;                    // One-to-one with SellerAccount
}
```

### Enums

```typescript
enum SellerStatus {
  ACTIVE
  SUSPENDED
  DELETED
  PENDING_VERIFICATION
}

enum SellerAuthMethod {
  PASSWORD
  GOOGLE
  FACEBOOK
}

enum SellerOtpPurpose {
  SIGNUP
  LOGIN
  PASSWORD_RESET
  EMAIL_CHANGE
  MOBILE_CHANGE
  TWO_FACTOR
  WHATSAPP_VERIFY         // For business details WhatsApp verification
}

enum VerificationType {
  EMAIL_OTP
  SMS_OTP
  PASSWORD
  BIOMETRIC
  TWO_FACTOR
  GOOGLE_AUTH
  FACEBOOK_AUTH
}

enum VerificationStatus {
  SUCCESS
  FAILED
  PENDING
  EXPIRED
}

enum StoreStatus {
  ACTIVE              // Initial state when store is created
  PENDING             // Submitted for review
  APPROVED            // Admin approved
  REJECTED            // Admin rejected
  DISABLED            // Store disabled by admin or seller
}

enum BusinessType {
  LOCAL_SELLER        // Individual/Freelancer
  COMPANY             // Registered company
}

enum IdType {
  NIC                 // National Identity Card
  PASSPORT            // Passport
}

enum BusinessDetailsStatus {
  DISABLED            // Not yet accessible
  ACTIVE              // Editable by seller
  PENDING             // Awaiting admin review
  APPROVED            // Admin approved
  REJECTED            // Admin rejected
}

enum BankDetailsStatus {
  DISABLED            // Not yet accessible
  ACTIVE              // Ready for submission (after business details PENDING)
  PENDING             // Awaiting admin review
  APPROVED            // Admin approved
  REJECTED            // Admin rejected
}

enum AddressDetailsStatus {
  DISABLED            // Not yet accessible
  ACTIVE              // Ready for submission (after bank details PENDING)
  PENDING             // Submitted (not used - auto-approved)
  APPROVED            // Auto-approved upon submission
  REJECTED            // Admin rejected (future feature)
}
```

### Database Relationships

#### Store ↔ Category Relationship

The Store-Category relationship implements a **hybrid architecture**:

**1. Denormalized Array (`categoryIds`):**
- Fast read queries without joins
- Used in API responses
- Stored as `String[]` in database

**2. Junction Table (`store_categories`):**
- Database-level referential integrity
- Foreign key constraints
- Cascade/Restrict delete rules
- Unique constraint on `(storeId, categoryId)`

**How it works:**
- When submitting or updating store categories, both the array and junction table are updated in a **transaction**
- Delete existing junction entries → Create new junction entries → Update categoryIds array
- If transaction fails, all changes are rolled back (atomic operation)
- This ensures both representations are always in sync

**Delete Behavior:**
- **Store deleted**: Junction entries auto-delete (`onDelete: Cascade`)
- **Category deleted**: Prevented if stores are using it (`onDelete: Restrict`)

```

---

## Error Handling

### Error Response Format

```json
{
  "statusCode": 400,
  "message": "Error message here",
  "error": "Bad Request"
}
```

### Common HTTP Status Codes

| Status | Description |
|--------|-------------|
| 200 | Success |
| 201 | Created (registration complete) |
| 400 | Bad Request (validation error) |
| 401 | Unauthorized (invalid/expired token) |
| 409 | Conflict (duplicate registration) |
| 500 | Internal Server Error |

---

## Testing Examples

### Complete Signup Flow (HTTP)

```http
### Step 1: Initiate Signup
POST http://localhost:3000/partners/ecommerce/auth/signup/initiate
Content-Type: application/json

{
  "mobile": "771234567",
  "password": "MyP@ssw0rd123",
  "confirmPassword": "MyP@ssw0rd123",
  "termsAccepted": true
}

### Step 2: Verify Mobile OTP (check console for code)
POST http://localhost:3000/partners/ecommerce/auth/signup/verify-mobile-otp
Content-Type: application/json

{
  "mobile": "771234567",
  "code": "123456"
}

### Step 3: Add Email
POST http://localhost:3000/partners/ecommerce/auth/signup/add-email
Content-Type: application/json

{
  "mobile": "771234567",
  "email": "seller@example.com"
}

### Step 4: Verify Email & Complete (check console for code)
POST http://localhost:3000/partners/ecommerce/auth/signup/verify-email
Content-Type: application/json

{
  "mobile": "771234567",
  "email": "seller@example.com",
  "code": "654321"
}

### Resend Mobile OTP
POST http://localhost:3000/partners/ecommerce/auth/signup/resend-mobile-otp
Content-Type: application/json

{
  "mobile": "771234567"
}

### Resend Email OTP
POST http://localhost:3000/partners/ecommerce/auth/signup/resend-email-otp
Content-Type: application/json

{
  "mobile": "771234567",
  "email": "seller@example.com"
}
```

### cURL Examples

```bash
# Step 1: Initiate Signup
curl -X POST http://localhost:3000/partners/ecommerce/auth/signup/initiate \
  -H "Content-Type: application/json" \
  -d '{
    "mobile": "771234567",
    "password": "MyP@ssw0rd123",
    "confirmPassword": "MyP@ssw0rd123",
    "termsAccepted": true
  }'

# Step 2: Verify Mobile OTP
curl -X POST http://localhost:3000/partners/ecommerce/auth/signup/verify-mobile-otp \
  -H "Content-Type: application/json" \
  -d '{
    "mobile": "771234567",
    "code": "123456"
  }'

# Step 3: Add Email
curl -X POST http://localhost:3000/partners/ecommerce/auth/signup/add-email \
  -H "Content-Type: application/json" \
  -d '{
    "mobile": "771234567",
    "email": "seller@example.com"
  }'

# Step 4: Verify Email & Complete
curl -X POST http://localhost:3000/partners/ecommerce/auth/signup/verify-email \
  -H "Content-Type: application/json" \
  -d '{
    "mobile": "771234567",
    "email": "seller@example.com",
    "code": "654321"
  }'
```

### Login Flow (HTTP)

```http
### Login with Password (using mobile)
POST http://localhost:3000/partners/ecommerce/auth/login
Content-Type: application/json

{
  "identifier": "771234567",
  "password": "MyP@ssw0rd123"
}

### Login with Password (using email)
POST http://localhost:3000/partners/ecommerce/auth/login
Content-Type: application/json

{
  "identifier": "seller@example.com",
  "password": "MyP@ssw0rd123"
}

### Request OTP for Passwordless Login (mobile)
POST http://localhost:3000/partners/ecommerce/auth/login/get-code
Content-Type: application/json

{
  "identifier": "771234567"
}

### Request OTP for Passwordless Login (email)
POST http://localhost:3000/partners/ecommerce/auth/login/get-code
Content-Type: application/json

{
  "identifier": "seller@example.com"
}

### Verify Login OTP (mobile)
POST http://localhost:3000/partners/ecommerce/auth/login/verify-code
Content-Type: application/json

{
  "identifier": "771234567",
  "code": "123456"
}

### Verify Login OTP (email)
POST http://localhost:3000/partners/ecommerce/auth/login/verify-code
Content-Type: application/json

{
  "identifier": "seller@example.com",
  "code": "654321"
}

### Resend Login OTP (mobile)
POST http://localhost:3000/partners/ecommerce/auth/login/resend-code
Content-Type: application/json

{
  "identifier": "771234567"
}

### Resend Login OTP (email)
POST http://localhost:3000/partners/ecommerce/auth/login/resend-code
Content-Type: application/json

{
  "identifier": "seller@example.com"
}
```

### Login cURL Examples

```bash
# Login with Password (mobile)
curl -X POST http://localhost:3000/partners/ecommerce/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "identifier": "771234567",
    "password": "MyP@ssw0rd123"
  }'

# Login with Password (email)
curl -X POST http://localhost:3000/partners/ecommerce/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "identifier": "seller@example.com",
    "password": "MyP@ssw0rd123"
  }'

# Request OTP for Login
curl -X POST http://localhost:3000/partners/ecommerce/auth/login/get-code \
  -H "Content-Type: application/json" \
  -d '{
    "identifier": "771234567"
  }'

# Verify Login OTP
curl -X POST http://localhost:3000/partners/ecommerce/auth/login/verify-code \
  -H "Content-Type: application/json" \
  -d '{
    "identifier": "771234567",
    "code": "123456"
  }'

# Resend Login OTP
curl -X POST http://localhost:3000/partners/ecommerce/auth/login/resend-code \
  -H "Content-Type: application/json" \
  -d '{
    "identifier": "771234567"
  }'
```

### Forgot Password Flow (HTTP)

```http
### Step 1: Request Password Reset OTP (mobile)
POST http://localhost:3000/partners/ecommerce/auth/forgot-password/request
Content-Type: application/json

{
  "identifier": "771234567"
}

### Step 1: Request Password Reset OTP (email)
POST http://localhost:3000/partners/ecommerce/auth/forgot-password/request
Content-Type: application/json

{
  "identifier": "seller@example.com"
}

### Step 2: Verify Password Reset OTP
POST http://localhost:3000/partners/ecommerce/auth/forgot-password/verify-otp
Content-Type: application/json

{
  "identifier": "771234567",
  "code": "123456"
}

### Step 3: Reset Password
POST http://localhost:3000/partners/ecommerce/auth/forgot-password/reset
Content-Type: application/json

{
  "identifier": "771234567",
  "newPassword": "MyNewP@ssw0rd456",
  "confirmPassword": "MyNewP@ssw0rd456"
}

### Resend Password Reset OTP
POST http://localhost:3000/partners/ecommerce/auth/forgot-password/resend-otp
Content-Type: application/json

{
  "identifier": "771234567"
}
```

### Forgot Password cURL Examples

```bash
# Step 1: Request Password Reset OTP
curl -X POST http://localhost:3000/partners/ecommerce/auth/forgot-password/request \
  -H "Content-Type: application/json" \
  -d '{
    "identifier": "771234567"
  }'

# Step 2: Verify Password Reset OTP
curl -X POST http://localhost:3000/partners/ecommerce/auth/forgot-password/verify-otp \
  -H "Content-Type: application/json" \
  -d '{
    "identifier": "771234567",
    "code": "123456"
  }'

# Step 3: Reset Password
curl -X POST http://localhost:3000/partners/ecommerce/auth/forgot-password/reset \
  -H "Content-Type: application/json" \
  -d '{
    "identifier": "771234567",
    "newPassword": "MyNewP@ssw0rd456",
    "confirmPassword": "MyNewP@ssw0rd456"
  }'

# Resend Password Reset OTP
curl -X POST http://localhost:3000/partners/ecommerce/auth/forgot-password/resend-otp \
  -H "Content-Type: application/json" \
  -d '{
    "identifier": "771234567"
  }'
```

### Business Details Flow (HTTP)

```http
### Step 0: Initialize Business Details (Optional - for testing)
POST http://localhost:3000/partners/ecommerce/registration/business-details/initialize
Authorization: Bearer YOUR_JWT_TOKEN

### Step 1: Get Business Details (after store submission)
GET http://localhost:3000/partners/ecommerce/registration/business-details
Authorization: Bearer YOUR_JWT_TOKEN

### Step 2: Send WhatsApp OTP (for LOCAL_SELLER)
POST http://localhost:3000/partners/ecommerce/registration/business-details/whatsapp/send-otp
Authorization: Bearer YOUR_JWT_TOKEN
Content-Type: application/json

{
  "whatsappNumber": "771234567"
}

### Step 3: Verify WhatsApp OTP
POST http://localhost:3000/partners/ecommerce/registration/business-details/whatsapp/verify-otp
Authorization: Bearer YOUR_JWT_TOKEN
Content-Type: application/json

{
  "whatsappNumber": "771234567",
  "code": "123456"
}

### Step 4: Submit Business Details (LOCAL_SELLER with NIC)
# Note: This requires multipart/form-data - use cURL or Postman for file uploads
# See cURL example below

### Step 5: Resend WhatsApp OTP (if needed)
POST http://localhost:3000/partners/ecommerce/registration/business-details/whatsapp/resend-otp
Authorization: Bearer YOUR_JWT_TOKEN
Content-Type: application/json

{
  "whatsappNumber": "771234567"
}
```

### Business Details cURL Examples

```bash
# Initialize Business Details (Optional - for testing)
curl -X POST http://localhost:3000/partners/ecommerce/registration/business-details/initialize \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"

# Get Business Details
curl -X GET http://localhost:3000/partners/ecommerce/registration/business-details \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"

# LOCAL_SELLER: Send WhatsApp OTP
curl -X POST http://localhost:3000/partners/ecommerce/registration/business-details/whatsapp/send-otp \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "whatsappNumber": "771234567"
  }'

# LOCAL_SELLER: Verify WhatsApp OTP
curl -X POST http://localhost:3000/partners/ecommerce/registration/business-details/whatsapp/verify-otp \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "whatsappNumber": "771234567",
    "code": "123456"
  }'

# LOCAL_SELLER: Submit Business Details with NIC
curl -X POST http://localhost:3000/partners/ecommerce/registration/business-details/submit \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -F "businessType=LOCAL_SELLER" \
  -F "sellerFullName=John Doe" \
  -F "sellerWhatsappNumber=771234567" \
  -F "sellerIdType=NIC" \
  -F "sellerNicNumber=199512345678" \
  -F "sellerNicFront=@/path/to/nic_front.jpg" \
  -F "sellerNicBack=@/path/to/nic_back.jpg"

# LOCAL_SELLER: Submit Business Details with Passport
curl -X POST http://localhost:3000/partners/ecommerce/registration/business-details/submit \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -F "businessType=LOCAL_SELLER" \
  -F "sellerFullName=Jane Smith" \
  -F "sellerWhatsappNumber=772345678" \
  -F "sellerIdType=PASSPORT" \
  -F "sellerPassportNumber=N1234567" \
  -F "sellerPassport=@/path/to/passport.jpg"

# COMPANY: Send Business WhatsApp OTP
curl -X POST http://localhost:3000/partners/ecommerce/registration/business-details/whatsapp/send-otp \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "whatsappNumber": "773456789"
  }'

# COMPANY: Verify Business WhatsApp OTP
curl -X POST http://localhost:3000/partners/ecommerce/registration/business-details/whatsapp/verify-otp \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "whatsappNumber": "773456789",
    "code": "654321"
  }'

# COMPANY: Submit Business Details with PIC NIC
curl -X POST http://localhost:3000/partners/ecommerce/registration/business-details/submit \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -F "businessType=COMPANY" \
  -F "legalName=ABC (Pvt) Ltd" \
  -F "legalForm=Private Company" \
  -F "businessRegistrationNumber=PV12345" \
  -F "picFullName=Jane Smith" \
  -F "businessWhatsappNumber=773456789" \
  -F "picIdType=NIC" \
  -F "picNicNumber=198812345678" \
  -F "businessRegistrationCert=@/path/to/certificate.pdf" \
  -F "picNicFront=@/path/to/pic_nic_front.jpg" \
  -F "picNicBack=@/path/to/pic_nic_back.jpg"

# COMPANY: Submit Business Details with PIC Passport
curl -X POST http://localhost:3000/partners/ecommerce/registration/business-details/submit \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -F "businessType=COMPANY" \
  -F "legalName=XYZ Corporation" \
  -F "legalForm=Corporation" \
  -F "businessRegistrationNumber=CR67890" \
  -F "picFullName=Robert Johnson" \
  -F "businessWhatsappNumber=774567890" \
  -F "picIdType=PASSPORT" \
  -F "picPassportNumber=P9876543" \
  -F "businessRegistrationCert=@/path/to/certificate.pdf" \
  -F "picPassport=@/path/to/pic_passport.jpg"

# Get Business Details
curl -X GET http://localhost:3000/partners/ecommerce/registration/business-details \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

---

## Bank Details Registration

After completing seller signup, bank details are **automatically created with DISABLED status**. When business details are submitted and approved, the bank details are **automatically activated**. This is **Step 3** of the 4-step seller registration process.

### Bank Details Registration Flow

```
┌─────────────────────────────────────────────────────────────────────┐
│                  BANK DETAILS REGISTRATION FLOW                     │
├─────────────────────────────────────────────────────────────────────┤
│                                                                     │
│  After Seller Signup (Email Verified)                               │
│                          │                                          │
│                          ▼                                          │
│  ✅ BANK DETAILS AUTO-CREATED                                       │
│  ├── Triggered: Automatically after store initialization            │
│  ├── Status: DISABLED (not yet accessible)                          │
│  └── Data: Minimal (sellerId, partnerId, storeId)                   │
│                          │                                          │
│                          ▼                                          │
│  After Business Details Submitted (Business Status → PENDING)       │
│                          │                                          │
│                          ▼                                          │
│  ✅ BANK DETAILS AUTO-ACTIVATED                                     │
│  ├── Triggered: When Business Details status changes to PENDING     │
│  ├── Status: DISABLED → ACTIVE                                      │
│  └── Access: Seller can now access bank details endpoints           │
│                          │                                          │
│                          ▼                                          │
│  Step 1: SELECT BANK & BRANCH                                       │
│  ├── Bank: Select from master data (banks table)                    │
│  ├── Branch: Select from master data (branches table)               │
│  └── Validation: Branch must belong to selected bank                │
│                          │                                          │
│                          ▼                                          │
│  Step 2: ENTER ACCOUNT DETAILS                                      │
│  ├── Account Holder Name (max 200 chars)                            │
│  ├── Account Number (max 50 chars, must be unique)                  │
│  └── Validation: Account number uniqueness checked                  │
│                          │                                          │
│                          ▼                                          │
│  Step 3: UPLOAD BANK STATEMENT                                      │
│  ├── File Size: Max 10MB                                            │
│  ├── Formats: JPEG, PNG, WEBP, PDF                                  │
│  ├── Storage: AWS S3 (private bucket)                               │
│  └── Validation: File type and size checked                         │
│                          │                                          │
│                          ▼                                          │
│  Step 4: SUBMIT FOR REVIEW                                          │
│  ├── Validation: All required fields filled                         │
│  ├── Validation: File uploaded                                      │
│  ├── Action: Save to database                                       │
│  └── Status: ACTIVE → PENDING                                       │
│                          │                                          │
│                          ▼                                          │
│  Step 5: ADMIN REVIEW                                               │
│  ├── Admin verifies bank details                                    │
│  ├── Admin verifies bank statement                                  │
│  └── Status: PENDING → APPROVED or REJECTED                         │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
```

---

### Bank Details Status Workflow

| Status | Description | Can Edit? | Next Actions |
|--------|-------------|-----------|-------------|
| `DISABLED` | Initial state, not yet accessible | ❌ No | Activated when business details become PENDING |
| `ACTIVE` | Ready for seller to fill in details | ✅ Yes | Fill details and submit |
| `PENDING` | Submitted, awaiting admin review | ❌ No | Admin approves or rejects |
| `APPROVED` | Admin approved | ❌ No | Proceed to next registration step |
| `REJECTED` | Admin rejected | ✅ Yes | Resubmit with corrections |

**Trigger Rules:**
1. **DISABLED → ACTIVE**: When Business Details status changes to PENDING
2. **ACTIVE → PENDING**: When seller submits bank details
3. **PENDING → APPROVED**: When admin approves
4. **PENDING → REJECTED**: When admin rejects

---

### Required Fields

| Field | Type | Validation Rules |
|-------|------|------------------|
| `accountHolderName` | string | Required, max 200 characters |
| `accountNumber` | string | Required, max 50 characters, **must be unique** |
| `bankId` | string | Required, must exist in banks table |
| `branchId` | string | Required, must exist in branches table, **must belong to selected bank** |
| `bankStatement` | file | Required, JPEG/PNG/WEBP/PDF, max 10MB |

---

### File Upload Guidelines

**Allowed File Types:**
- **Images**: JPEG, JPG, PNG, WEBP
- **Documents**: PDF

**File Size Limit:**
- **Maximum**: 10MB per file

**S3 Bucket Structure:**
```
portal-lk-bucket/
└── Ecommerce/
    └── Private/
        └── Seller/
            └── Account/
                └── Bank Statement/
                    └── {partnerId}/
                        └── {timestamp}-{randomString}.{extension}
```

**Example Path:**
```
portal-lk-bucket/Ecommerce/Private/Seller/Account/Bank Statement/PP-LK-EC-00000001/1734342600000-a1b2c3d4e5f6g7h8.pdf
```

**Security:**
- All files stored with **ACL: private**
- Files only accessible via **signed URLs**
- Only authenticated sellers can upload files
- File size and type validated server-side

---

### Bank Details Endpoints

**Base URL:** `/partners/ecommerce/registration/bank-details`

All endpoints require seller JWT authentication.

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/initialize` | Initialize bank details (optional - auto-created on signup) |
| GET | `/` | Get bank details |
| POST | `/submit` | Submit bank details with bank statement |

**Note:** 
- Bank details are **automatically created** when seller completes email verification during signup.
- The `/initialize` endpoint is optional but available for manual initialization or testing.

---

### Initialize Bank Details (Optional)

**POST** `/partners/ecommerce/registration/bank-details/initialize`

Manually initializes bank details with DISABLED status. This is **optional** since bank details are automatically created during signup.

**Use Cases:**
- Verify bank details were created successfully
- Manually create bank details if auto-initialization failed
- Testing/debugging purposes

#### Headers

```
Authorization: Bearer <JWT_TOKEN>
```

#### Success Response (201 Created)

```json
{
  "success": true,
  "message": "Bank details initialized successfully",
  "data": {
    "id": "cm4xyz...",
    "partnerId": "PP-LK-EC-7G92KX34",
    "storeId": "PTS-LK-EC-7G92KX34",
    "accountHolderName": null,
    "accountNumber": null,
    "bankId": null,
    "bankName": null,
    "bankCode": null,
    "branchId": null,
    "branchName": null,
    "branchCode": null,
    "bankStatementUrl": null,
    "status": "DISABLED",
    "adminCommands": null,
    "createdAt": "2025-12-16T08:47:44.000Z",
    "updatedAt": "2025-12-16T08:47:44.000Z",
    "submittedAt": null,
    "approvedAt": null,
    "rejectedAt": null
  }
}
```

#### Notes

- **Idempotent**: If bank details already exist, returns existing data
- Initial status is `DISABLED` (not yet accessible)
- Safe to call multiple times

---

### Get Bank Details

**GET** `/partners/ecommerce/registration/bank-details`

Retrieves bank details for the authenticated seller.

#### Headers

```
Authorization: Bearer <JWT_TOKEN>
```

#### Success Response (200 OK)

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

#### Response When Not Initialized

```json
{
  "id": "clxxx",
  "partnerId": "PP-LK-EC-00000001",
  "storeId": "PTS-LK-EC-00000001",
  "status": "DISABLED",
  "accountHolderName": null,
  "accountNumber": null,
  "bankId": null,
  "branchId": null,
  "bankStatementUrl": null,
  "createdAt": "2025-12-16T08:47:44.000Z",
  "updatedAt": "2025-12-16T08:47:44.000Z"
}
```

#### Error Responses

| Status | Error | Description |
|--------|-------|-------------|
| 401 | Unauthorized | Invalid or missing JWT token |
| 404 | Bank details not found | Bank details not found for seller |

---

### Submit Bank Details

**POST** `/partners/ecommerce/registration/bank-details/submit`

Submits bank details with bank statement upload. Uses `multipart/form-data` for file upload.

#### Headers

```
Authorization: Bearer <JWT_TOKEN>
Content-Type: multipart/form-data
```

#### Request Body (Form Data)

| Field Name | Type | Required | Description |
|------------|------|----------|-------------|
| `accountHolderName` | string | ✅ Yes | Account holder name (max 200 chars) |
| `accountNumber` | string | ✅ Yes | Account number (max 50 chars, unique) |
| `bankId` | string | ✅ Yes | Bank ID from master data |
| `branchId` | string | ✅ Yes | Branch ID from master data |
| `bankStatement` | file | ✅ Yes | Bank statement (JPEG/PNG/WEBP/PDF, max 10MB) |

#### Success Response (200 OK)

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

#### Error Responses

| Status | Error | Description |
|--------|-------|-------------|
| 400 | Account holder name is required | Missing account holder name |
| 400 | Account number is required | Missing account number |
| 400 | Bank statement is required | Missing bank statement file |
| 400 | File size must be under 10MB | File too large |
| 400 | Invalid file type. Only JPEG, PNG, WEBP, and PDF files are allowed | Invalid file type |
| 400 | Invalid bank selected | Bank ID not found |
| 400 | Invalid branch selected for the chosen bank | Branch doesn't belong to bank |
| 400 | Cannot submit bank details. Current status: PENDING | Already submitted |
| 404 | Bank details not found | Not initialized yet |
| 404 | Seller account not found | Seller doesn't exist |
| 409 | Unable to register this account number | Duplicate account number |

---

### Bank Details Testing Examples

#### HTTP Examples

```http
### Step 0: Initialize Bank Details (Optional - for testing)
POST http://localhost:3000/partners/ecommerce/registration/bank-details/initialize
Authorization: Bearer YOUR_JWT_TOKEN

### Step 1: Get Bank Details (after business details submission)
GET http://localhost:3000/partners/ecommerce/registration/bank-details
Authorization: Bearer YOUR_JWT_TOKEN

### Step 2: Get list of banks
GET http://localhost:3000/banks

### Step 3: Get branches for selected bank
GET http://localhost:3000/banks/{bankId}/branches

### Step 4: Submit Bank Details
# Note: This requires multipart/form-data - use cURL or Postman for file uploads
# See cURL example below
```

#### cURL Examples

```bash
# Initialize Bank Details (Optional - for testing)
curl -X POST http://localhost:3000/partners/ecommerce/registration/bank-details/initialize \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"

# Get Bank Details
curl -X GET http://localhost:3000/partners/ecommerce/registration/bank-details \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"

# Get Banks List
curl -X GET http://localhost:3000/banks

# Get Branches for Bank
curl -X GET http://localhost:3000/banks/{bankId}/branches

# Submit Bank Details with Bank Statement
curl -X POST http://localhost:3000/partners/ecommerce/registration/bank-details/submit \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -F "accountHolderName=John Doe" \
  -F "accountNumber=123456789012" \
  -F "bankId=clxxx" \
  -F "branchId=clxxx" \
  -F "bankStatement=@/path/to/bank_statement.pdf"

# Alternative: Submit with image file
curl -X POST http://localhost:3000/partners/ecommerce/registration/bank-details/submit \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -F "accountHolderName=John Doe" \
  -F "accountNumber=123456789012" \
  -F "bankId=clxxx" \
  -F "branchId=clxxx" \
  -F "bankStatement=@/path/to/bank_statement.jpg"
```

---

## Address Details Registration

After completing seller signup, address details are **automatically created with DISABLED status**. When bank details are submitted and become PENDING, the address details are **automatically activated**. This is **Step 4 (FINAL)** of the 4-step seller registration process.

### Address Details Registration Flow

```
┌─────────────────────────────────────────────────────────────────────┐
│                ADDRESS DETAILS REGISTRATION FLOW (FINAL STEP)       │
├─────────────────────────────────────────────────────────────────────┤
│                                                                     │
│  After Seller Signup (Email Verified)                               │
│                          │                                          │
│                          ▼                                          │
│  ✅ ADDRESS DETAILS AUTO-CREATED                                    │
│  ├── Triggered: Automatically after store initialization            │
│  ├── Status: DISABLED (not yet accessible)                          │
│  └── Data: Minimal (sellerId, partnerId, storeId)                   │
│                          │                                          │
│                          ▼                                          │
│  After Bank Details Submitted (Bank Status → PENDING)               │
│                          │                                          │
│                          ▼                                          │
│  ✅ ADDRESS DETAILS AUTO-ACTIVATED                                  │
│  ├── Triggered: When Bank Details status changes to PENDING         │
│  ├── Status: DISABLED → ACTIVE                                      │
│  └── Access: Seller can now access address details endpoints        │
│                          │                                          │
│                          ▼                                          │
│  Step 1: BUSINESS ADDRESS (Always Required)                         │
│  ├── Contact Name (max 200 chars)                                   │
│  ├── Contact Number (9 digits, starts with 7)                       │
│  ├── Address Line 1 (max 500 chars)                                 │
│  ├── Address Line 2 (optional, max 500 chars)                       │
│  ├── Country (select from master data)                              │
│  ├── Province (select from master data)                             │
│  ├── District (select from master data)                             │
│  └── City (select from master data)                                 │
│                          │                                          │
│                          ▼                                          │
│  Step 2: WAREHOUSE ADDRESS (Optional)                               │
│  ├── Option A: Same as Business Address                             │
│  │   └── isWarehouseSameAsBusiness = true                           │
│  │       (All fields auto-copied)                                   │
│  │                                                                  │
│  └── Option B: Different Address                                    │
│      └── isWarehouseSameAsBusiness = false                          │
│          (All fields required - same as business)                   │
│                          │                                          │
│                          ▼                                          │
│  Step 3: RETURN ADDRESS (Optional)                                  │
│  ├── Option A: Same as Business Address                             │
│  │   └── isReturnSameAsBusiness = true                              │
│  │       (All fields auto-copied)                                   │
│  │                                                                  │
│  └── Option B: Different Address                                    │
│      └── isReturnSameAsBusiness = false                             │
│          (All fields required - same as business)                   │
│                          │                                          │
│                          ▼                                          │
│  Step 4: VALIDATION & SUBMISSION                                    │
│  ├── Validate: All business address fields filled                   │
│  ├── Validate: Conditional warehouse/return fields                  │
│  ├── Validate: Location hierarchy (Country→Province→District→City)  │
│  ├── Action: Save to database                                       │
│  └── Status: ACTIVE → APPROVED (automatic approval)                 │
│                          │                                          │
│                          ▼                                          │
│  Step 5: WAIT FOR ALL APPROVALS                                     │
│  ├── Store: PENDING → APPROVED (admin)                              │
│  ├── Business Details: PENDING → APPROVED (admin)                   │
│  ├── Bank Details: PENDING → APPROVED (admin)                       │
│  ├── Address Details: ✅ APPROVED (already done)                    │
│  └── System checks if all 4 are APPROVED                            │
│                          │                                          │
│                          ▼                                          │
│  ✅ REGISTRATION COMPLETE!                                          │
│  ├── All statuses: APPROVED                                         │
│  ├── isRegistrationComplete: true (auto-updated)                    │
│  └── Seller can now start selling!                                  │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
```

---

### Three Address Types

#### 1. Business Address (Always Required)

The primary business address where the seller operates.

**Required Fields:**
- Contact Name (max 200 characters)
- Contact Number (9 digits, starts with 7)
- Address Line 1 (max 500 characters)
- Address Line 2 (optional, max 500 characters)
- Country (from master data)
- Province (from master data, must belong to country)
- District (from master data, must belong to province)
- City (from master data, must belong to district)

**Validation Rules:**
- All fields required except Address Line 2
- Contact number must match `/^7[0-9]{8}$/`
- Location hierarchy must be valid (Country → Province → District → City)

---

#### 2. Warehouse Address (Optional)

The warehouse/storage location for inventory.

**Two Options:**

**Option A - Same as Business:**
```json
{
  "isWarehouseSameAsBusiness": true
}
```
- No additional fields required
- System automatically copies all business address fields
- Recommended for small sellers operating from one location

**Option B - Different Address:**
```json
{
  "isWarehouseSameAsBusiness": false,
  "warehouseContactName": "Warehouse Manager",
  "warehouseContactNumber": "772222222",
  "warehouseAddressLine1": "456 Warehouse Street",
  "warehouseAddressLine2": "Zone B",
  "warehouseCountryId": "...",
  "warehouseProvinceId": "...",
  "warehouseDistrictId": "...",
  "warehouseCityId": "..."
}
```
- All fields required (same as business address)
- Used when warehouse is at a different location

---

#### 3. Return Address (Optional)

The address where customers can return products.

**Two Options:**

**Option A - Same as Business:**
```json
{
  "isReturnSameAsBusiness": true
}
```
- No additional fields required
- System automatically copies all business address fields
- Recommended when returns are handled at business location

**Option B - Different Address:**
```json
{
  "isReturnSameAsBusiness": false,
  "returnContactName": "Returns Department",
  "returnContactNumber": "773333333",
  "returnAddressLine1": "789 Returns Center",
  "returnAddressLine2": null,
  "returnCountryId": "...",
  "returnProvinceId": "...",
  "returnDistrictId": "...",
  "returnCityId": "..."
}
```
- All fields required (same as business address)
- Used when returns are handled at a dedicated center

---

### Address Details Status Workflow

| Status | Description | Can Edit? | Next Actions |
|--------|-------------|-----------|-------------|
| `DISABLED` | Initial state, not yet accessible | ❌ No | Activated when bank details become PENDING |
| `ACTIVE` | Ready for seller to fill in details | ✅ Yes | Fill details and submit |
| `APPROVED` | **Auto-approved** upon submission | ❌ No | **Registration Complete!** |
| `REJECTED` | Admin rejected (future feature) | ✅ Yes | Resubmit with corrections |

**Trigger Rules:**
1. **DISABLED → ACTIVE**: When Bank Details status changes to PENDING
2. **ACTIVE → APPROVED**: When seller submits address details (automatic approval)
3. **APPROVED + All Others APPROVED → Registration Complete**: `seller.isRegistrationComplete = true` (system checks all 4 statuses)

**Important:** 
- Address details are **automatically approved** upon submission
- **Registration completion** requires ALL 4 steps to be APPROVED:
  - Store: APPROVED (admin)
  - Business Details: APPROVED (admin)  
  - Bank Details: APPROVED (admin)
  - Address Details: APPROVED (automatic)
- System automatically sets `isRegistrationComplete = true` when all are approved

---

### Required Fields Summary

#### Business Address (Always Required)
| Field | Type | Validation |
|-------|------|------------|
| `businessContactName` | string | Required, max 200 chars, trimmed |
| `businessContactNumber` | string | Required, `/^7[0-9]{8}$/`, trimmed |
| `businessAddressLine1` | string | Required, max 500 chars, trimmed |
| `businessAddressLine2` | string | Optional, max 500 chars, trimmed |
| `businessCountryId` | string | Required, must exist |
| `businessProvinceId` | string | Required, must exist and belong to country |
| `businessDistrictId` | string | Required, must exist and belong to province |
| `businessCityId` | string | Required, must exist and belong to district |

#### Warehouse Address (Conditional)
| Scenario | Required Fields |
|----------|----------------|
| `isWarehouseSameAsBusiness = true` | ✅ None (auto-copied from business) |
| `isWarehouseSameAsBusiness = false` | ✅ All fields (same as business address) |

#### Return Address (Conditional)
| Scenario | Required Fields |
|----------|----------------|
| `isReturnSameAsBusiness = true` | ✅ None (auto-copied from business) |
| `isReturnSameAsBusiness = false` | ✅ All fields (same as business address) |

---

### Location Hierarchy Validation

The system validates the complete location hierarchy:

```
Country (LK - Sri Lanka)
  └── Province (e.g., Western)
      └── District (e.g., Colombo)
          └── City (e.g., Colombo 01)
```

**Validation Checks:**
- Province must belong to selected Country
- District must belong to selected Province
- City must belong to selected District

**Error Examples:**
- ❌ "Invalid business province selected for the chosen country"
- ❌ "Invalid warehouse district selected for the chosen province"
- ❌ "Invalid return city selected for the chosen district"

---

### Address Details Endpoints

**Base URL:** `/partners/ecommerce/registration/address-details`

All endpoints require seller JWT authentication.

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/initialize` | Initialize address details (optional - auto-created on signup) |
| GET | `/` | Get address details with location names |
| POST | `/submit` | Submit address details (auto-approves and completes registration) |

**Note:** 
- Address details are **automatically created** when seller completes email verification during signup.
- Address details are **automatically activated** when bank details status becomes PENDING.
- Address details are **automatically approved** when submitted (no admin review).
- The `/initialize` endpoint is optional but available for manual initialization or testing.

---

### Initialize Address Details (Optional)

**POST** `/partners/ecommerce/registration/address-details/initialize`

Manually initializes (activates) address details from DISABLED to ACTIVE. This is **optional** since address details are automatically activated when bank details are submitted.

**Use Cases:**
- Verify address details were created successfully
- Manually activate address details for testing
- Debugging purposes

#### Headers

```
Authorization: Bearer <JWT_TOKEN>
```

#### Success Response (200 OK)

```json
{
  "message": "Address details initialized successfully"
}
```

#### Error Responses

| Status | Error | Description |
|--------|-------|-------------|
| 401 | Unauthorized | Invalid or missing JWT token |
| 404 | Address details not found | Address details not found for seller |

#### Notes

- **Idempotent**: Safe to call multiple times
- Changes status from DISABLED to ACTIVE
- Only works if current status is DISABLED

---

### Get Address Details

**GET** `/partners/ecommerce/registration/address-details`

Retrieves address details for the authenticated seller with location names.

#### Headers

```
Authorization: Bearer <JWT_TOKEN>
```

#### Success Response (200 OK)

```json
{
  "id": "clxxx",
  "partnerId": "PP-LK-EC-00000001",
  "storeId": "PTS-LK-EC-00000001",
  
  "businessContactName": "John Doe",
  "businessContactNumber": "771234567",
  "businessAddressLine1": "123 Main Street",
  "businessAddressLine2": "Floor 2",
  "businessLatitude": 6.927079,
  "businessLongitude": 80.778916,
  "businessCountryId": "clxxx",
  "businessCountryName": "Sri Lanka",
  "businessProvinceId": "clxxx",
  "businessProvinceName": "Western",
  "businessDistrictId": "clxxx",
  "businessDistrictName": "Colombo",
  "businessCityId": "clxxx",
  "businessCityName": "Colombo 01",
  
  "isWarehouseSameAsBusiness": true,
  "warehouseContactName": "John Doe",
  "warehouseContactNumber": "771234567",
  "warehouseAddressLine1": "123 Main Street",
  "warehouseAddressLine2": "Floor 2",
  "warehouseLatitude": 6.927079,
  "warehouseLongitude": 80.778916,
  "warehouseCountryId": "clxxx",
  "warehouseCountryName": "Sri Lanka",
  "warehouseProvinceId": "clxxx",
  "warehouseProvinceName": "Western",
  "warehouseDistrictId": "clxxx",
  "warehouseDistrictName": "Colombo",
  "warehouseCityId": "clxxx",
  "warehouseCityName": "Colombo 01",
  
  "isReturnSameAsBusiness": false,
  "returnContactName": "Returns Department",
  "returnContactNumber": "772222222",
  "returnAddressLine1": "456 Return Center",
  "returnAddressLine2": null,
  "returnLatitude": 7.208608,
  "returnLongitude": 79.864975,
  "returnCountryId": "clxxx",
  "returnCountryName": "Sri Lanka",
  "returnProvinceId": "clxxx",
  "returnProvinceName": "Western",
  "returnDistrictId": "clxxx",
  "returnDistrictName": "Gampaha",
  "returnCityId": "clxxx",
  "returnCityName": "Negombo",
  
  "status": "APPROVED",
  "adminCommands": null,
  "createdAt": "2025-12-18T10:00:00.000Z",
  "updatedAt": "2025-12-18T10:30:00.000Z",
  "submittedAt": "2025-12-18T10:30:00.000Z",
  "approvedAt": "2025-12-18T10:30:00.000Z",
  "rejectedAt": null
}
```

#### Response When Not Yet Filled

```json
{
  "id": "clxxx",
  "partnerId": "PP-LK-EC-00000001",
  "storeId": "PTS-LK-EC-00000001",
  
  "businessContactName": null,
  "businessContactNumber": null,
  "businessAddressLine1": null,
  "businessAddressLine2": null,
  "businessLatitude": null,
  "businessLongitude": null,
  "businessCountryId": null,
  "businessCountryName": null,
  "businessProvinceId": null,
  "businessProvinceName": null,
  "businessDistrictId": null,
  "businessDistrictName": null,
  "businessCityId": null,
  "businessCityName": null,
  
  "isWarehouseSameAsBusiness": false,
  "warehouseContactName": null,
  "warehouseContactNumber": null,
  "warehouseAddressLine1": null,
  "warehouseAddressLine2": null,
  "warehouseLatitude": null,
  "warehouseLongitude": null,
  "warehouseCountryId": null,
  "warehouseCountryName": null,
  "warehouseProvinceId": null,
  "warehouseProvinceName": null,
  "warehouseDistrictId": null,
  "warehouseDistrictName": null,
  "warehouseCityId": null,
  "warehouseCityName": null,
  
  "isReturnSameAsBusiness": false,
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
  
  "status": "ACTIVE",
  "adminCommands": null,
  "createdAt": "2025-12-18T10:00:00.000Z",
  "updatedAt": "2025-12-18T10:00:00.000Z",
  "submittedAt": null,
  "approvedAt": null,
  "rejectedAt": null
}
```

#### Error Responses

| Status | Error | Description |
|--------|-------|-------------|
| 401 | Unauthorized | Invalid or missing JWT token |
| 404 | Address details not found | Address details not found for seller |

---

### Submit Address Details

**POST** `/partners/ecommerce/registration/address-details/submit`

Submits address details. **Automatically approves** and marks registration as complete.

#### Headers

```
Authorization: Bearer <JWT_TOKEN>
Content-Type: application/json
```

#### Request Body - Example 1 (All Same Address)

All addresses are the same (simplest case):

```json
{
  "businessContactName": "John Doe",
  "businessContactNumber": "771234567",
  "businessAddressLine1": "123 Main Street",
  "businessAddressLine2": "Floor 2",
  "businessLatitude": 6.927079,
  "businessLongitude": 80.778916,
  "businessCountryId": "clxxx",
  "businessProvinceId": "clxxx",
  "businessDistrictId": "clxxx",
  "businessCityId": "clxxx",
  
  "isWarehouseSameAsBusiness": true,
  "isReturnSameAsBusiness": true
}
```

#### Request Body - Example 2 (Different Warehouse)

Warehouse at different location, return same as business:

```json
{
  "businessContactName": "John Doe",
  "businessContactNumber": "771234567",
  "businessAddressLine1": "123 Main Street",
  "businessAddressLine2": null,
  "businessLatitude": 6.927079,
  "businessLongitude": 80.778916,
  "businessCountryId": "clxxx",
  "businessProvinceId": "clxxx",
  "businessDistrictId": "clxxx",
  "businessCityId": "clxxx",
  
  "isWarehouseSameAsBusiness": false,
  "warehouseContactName": "Warehouse Manager",
  "warehouseContactNumber": "772222222",
  "warehouseAddressLine1": "456 Warehouse Street",
  "warehouseAddressLine2": "Zone B",
  "warehouseLatitude": 7.290572,
  "warehouseLongitude": 80.633728,
  "warehouseCountryId": "clxxx",
  "warehouseProvinceId": "clxxx",
  "warehouseDistrictId": "clxxx",
  "warehouseCityId": "clxxx",
  
  "isReturnSameAsBusiness": true
}
```

#### Request Body - Example 3 (All Different)

All three addresses are different:

```json
{
  "businessContactName": "John Doe",
  "businessContactNumber": "771234567",
  "businessAddressLine1": "123 Main Street",
  "businessAddressLine2": "Office 5A",
  "businessLatitude": 6.927079,
  "businessLongitude": 80.778916,
  "businessCountryId": "clxxx",
  "businessProvinceId": "clxxx",
  "businessDistrictId": "clxxx",
  "businessCityId": "clxxx",
  
  "isWarehouseSameAsBusiness": false,
  "warehouseContactName": "Warehouse Manager",
  "warehouseContactNumber": "772222222",
  "warehouseAddressLine1": "456 Warehouse Street",
  "warehouseAddressLine2": "Building C",
  "warehouseLatitude": 7.290572,
  "warehouseLongitude": 80.633728,
  "warehouseCountryId": "clxxx",
  "warehouseProvinceId": "clxxx",
  "warehouseDistrictId": "clxxx",
  "warehouseCityId": "clxxx",
  
  "isReturnSameAsBusiness": false,
  "returnContactName": "Returns Department",
  "returnContactNumber": "773333333",
  "returnAddressLine1": "789 Returns Center",
  "returnAddressLine2": null,
  "returnLatitude": 7.208608,
  "returnLongitude": 79.864975,
  "returnCountryId": "clxxx",
  "returnProvinceId": "clxxx",
  "returnDistrictId": "clxxx",
  "returnCityId": "clxxx"
}
```

#### Success Response (200 OK)

```json
{
  "id": "clxxx",
  "partnerId": "PP-LK-EC-00000001",
  "storeId": "PTS-LK-EC-00000001",
  
  "businessContactName": "John Doe",
  "businessContactNumber": "771234567",
  "businessAddressLine1": "123 Main Street",
  "businessAddressLine2": "Floor 2",
  "businessLatitude": 6.927079,
  "businessLongitude": 80.778916,
  "businessCountryId": "clxxx",
  "businessCountryName": "Sri Lanka",
  "businessProvinceId": "clxxx",
  "businessProvinceName": "Western",
  "businessDistrictId": "clxxx",
  "businessDistrictName": "Colombo",
  "businessCityId": "clxxx",
  "businessCityName": "Colombo 01",
  
  "isWarehouseSameAsBusiness": true,
  "warehouseContactName": "John Doe",
  "warehouseContactNumber": "771234567",
  "warehouseAddressLine1": "123 Main Street",
  "warehouseAddressLine2": "Floor 2",
  "warehouseLatitude": 6.927079,
  "warehouseLongitude": 80.778916,
  "warehouseCountryId": "clxxx",
  "warehouseCountryName": "Sri Lanka",
  "warehouseProvinceId": "clxxx",
  "warehouseProvinceName": "Western",
  "warehouseDistrictId": "clxxx",
  "warehouseDistrictName": "Colombo",
  "warehouseCityId": "clxxx",
  "warehouseCityName": "Colombo 01",
  
  "isReturnSameAsBusiness": true,
  "returnContactName": "John Doe",
  "returnContactNumber": "771234567",
  "returnAddressLine1": "123 Main Street",
  "returnAddressLine2": "Floor 2",
  "returnLatitude": 6.927079,
  "returnLongitude": 80.778916,
  "returnCountryId": "clxxx",
  "returnCountryName": "Sri Lanka",
  "returnProvinceId": "clxxx",
  "returnProvinceName": "Western",
  "returnDistrictId": "clxxx",
  "returnDistrictName": "Colombo",
  "returnCityId": "clxxx",
  "returnCityName": "Colombo 01",
  
  "status": "APPROVED",
  "adminCommands": null,
  "createdAt": "2025-12-18T10:00:00.000Z",
  "updatedAt": "2025-12-18T10:30:00.000Z",
  "submittedAt": "2025-12-18T10:30:00.000Z",
  "approvedAt": "2025-12-18T10:30:00.000Z",
  "rejectedAt": null
}
```

#### Important Notes

- ✅ **Auto-Approved**: Status changes to APPROVED immediately
- ⏳ **Registration NOT Complete Yet**: Must wait for admin to approve Store, Business, and Bank details
- ✅ **Same Timestamps**: `submittedAt` and `approvedAt` are the same
- ✅ **Auto-Copy**: Warehouse/Return addresses and coordinates auto-copy from business if flags are true
- ✅ **Registration Completes When**: All 4 statuses (Store, Business, Bank, Address) = APPROVED
- ✅ **Coordinates**: Collected from map pinpoint in frontend; used by Koombiyo pickup for GPS location

#### Error Responses

| Status | Error | Description |
|--------|-------|-------------|
| 400 | Business contact name is required | Missing business contact name |
| 400 | Business contact number is required | Missing business contact number |
| 400 | Business address line 1 is required | Missing business address |
| 400 | Business location (map pinpoint) latitude is required | Missing businessLatitude |
| 400 | Business latitude must be >= 5.55 | Latitude out of Sri Lanka bounds |
| 400 | Business longitude must be <= 82.25 | Longitude out of Sri Lanka bounds |
| 400 | Business country is required | Missing business country |
| 400 | Business province is required | Missing business province |
| 400 | Business district is required | Missing business district |
| 400 | Business city is required | Missing business city |
| 400 | Warehouse contact name is required when... | Missing warehouse field when not same as business |
| 400 | Return contact name is required when... | Missing return field when not same as business |
| 400 | Invalid business country selected | Country ID not found |
| 400 | Invalid business province selected for the chosen country | Province doesn't belong to country |
| 400 | Invalid business district selected for the chosen province | District doesn't belong to province |
| 400 | Invalid business city selected for the chosen district | City doesn't belong to district |
| 400 | Cannot submit address details. Current status: APPROVED | Already submitted and approved |
| 404 | Address details not found | Not initialized yet |

---

### Address Details Testing Examples

#### HTTP Examples

```http
### Step 0: Initialize Address Details (Optional - for testing)
POST http://localhost:3000/partners/ecommerce/registration/address-details/initialize
Authorization: Bearer YOUR_JWT_TOKEN

### Step 1: Get Address Details (after bank details submission)
GET http://localhost:3000/partners/ecommerce/registration/address-details
Authorization: Bearer YOUR_JWT_TOKEN

### Step 2: Get Location Master Data

# Get Countries
GET http://localhost:3000/locations/countries

# Get Provinces for Country
GET http://localhost:3000/locations/countries/{countryId}/provinces

# Get Districts for Province
GET http://localhost:3000/locations/provinces/{provinceId}/districts

# Get Cities for District
GET http://localhost:3000/locations/districts/{districtId}/cities

### Step 3: Submit Address Details (All Same)
POST http://localhost:3000/partners/ecommerce/registration/address-details/submit
Authorization: Bearer YOUR_JWT_TOKEN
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
  "isReturnSameAsBusiness": true
}

### Step 4: Submit Address Details (Different Warehouse)
POST http://localhost:3000/partners/ecommerce/registration/address-details/submit
Authorization: Bearer YOUR_JWT_TOKEN
Content-Type: application/json

{
  "businessContactName": "John Doe",
  "businessContactNumber": "771234567",
  "businessAddressLine1": "123 Main Street",
  "businessAddressLine2": null,
  "businessLatitude": 6.927079,
  "businessLongitude": 80.778916,
  "businessCountryId": "{{countryId}}",
  "businessProvinceId": "{{provinceId}}",
  "businessDistrictId": "{{districtId}}",
  "businessCityId": "{{cityId}}",
  "isWarehouseSameAsBusiness": false,
  "warehouseContactName": "Warehouse Manager",
  "warehouseContactNumber": "772222222",
  "warehouseAddressLine1": "456 Warehouse Street",
  "warehouseAddressLine2": "Zone B",
  "warehouseLatitude": 7.290572,
  "warehouseLongitude": 80.633728,
  "warehouseCountryId": "{{countryId}}",
  "warehouseProvinceId": "{{provinceId}}",
  "warehouseDistrictId": "{{districtId}}",
  "warehouseCityId": "{{cityId}}",
  "isReturnSameAsBusiness": true
}

### Step 5: Submit Address Details (All Different)
POST http://localhost:3000/partners/ecommerce/registration/address-details/submit
Authorization: Bearer YOUR_JWT_TOKEN
Content-Type: application/json

{
  "businessContactName": "John Doe",
  "businessContactNumber": "771234567",
  "businessAddressLine1": "123 Main Street",
  "businessAddressLine2": "Office 5A",
  "businessLatitude": 6.927079,
  "businessLongitude": 80.778916,
  "businessCountryId": "{{countryId}}",
  "businessProvinceId": "{{provinceId}}",
  "businessDistrictId": "{{districtId}}",
  "businessCityId": "{{cityId}}",
  "isWarehouseSameAsBusiness": false,
  "warehouseContactName": "Warehouse Manager",
  "warehouseContactNumber": "772222222",
  "warehouseAddressLine1": "456 Warehouse Street",
  "warehouseAddressLine2": "Building C",
  "warehouseLatitude": 7.290572,
  "warehouseLongitude": 80.633728,
  "warehouseCountryId": "{{warehouseCountryId}}",
  "warehouseProvinceId": "{{warehouseProvinceId}}",
  "warehouseDistrictId": "{{warehouseDistrictId}}",
  "warehouseCityId": "{{warehouseCityId}}",
  "isReturnSameAsBusiness": false,
  "returnContactName": "Returns Department",
  "returnContactNumber": "773333333",
  "returnAddressLine1": "789 Returns Center",
  "returnAddressLine2": null,
  "returnLatitude": 7.208608,
  "returnLongitude": 79.864975,
  "returnCountryId": "{{returnCountryId}}",
  "returnProvinceId": "{{returnProvinceId}}",
  "returnDistrictId": "{{returnDistrictId}}",
  "returnCityId": "{{returnCityId}}"
}

### Step 6: Check Registration Status (Should be COMPLETE)
GET http://localhost:3000/partners/ecommerce/registration/store/registration-status
Authorization: Bearer YOUR_JWT_TOKEN
```

#### cURL Examples

```bash
# Initialize Address Details (Optional - for testing)
curl -X POST http://localhost:3000/partners/ecommerce/registration/address-details/initialize \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"

# Get Address Details
curl -X GET http://localhost:3000/partners/ecommerce/registration/address-details \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"

# Get Countries
curl -X GET http://localhost:3000/locations/countries

# Get Provinces
curl -X GET http://localhost:3000/locations/countries/{countryId}/provinces

# Get Districts
curl -X GET http://localhost:3000/locations/provinces/{provinceId}/districts

# Get Cities
curl -X GET http://localhost:3000/locations/districts/{districtId}/cities

# Submit Address Details (All Same Address)
curl -X POST http://localhost:3000/partners/ecommerce/registration/address-details/submit \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "businessContactName": "John Doe",
    "businessContactNumber": "771234567",
    "businessAddressLine1": "123 Main Street",
    "businessAddressLine2": "Floor 2",
    "businessCountryId": "clxxx",
    "businessProvinceId": "clxxx",
    "businessDistrictId": "clxxx",
    "businessCityId": "clxxx",
    "isWarehouseSameAsBusiness": true,
    "isReturnSameAsBusiness": true
  }'

# Submit Address Details (Different Warehouse and Return)
curl -X POST http://localhost:3000/partners/ecommerce/registration/address-details/submit \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "businessContactName": "John Doe",
    "businessContactNumber": "771234567",
    "businessAddressLine1": "123 Main Street",
    "businessAddressLine2": "Office 5A",
    "businessCountryId": "clxxx",
    "businessProvinceId": "clxxx",
    "businessDistrictId": "clxxx",
    "businessCityId": "clxxx",
    "isWarehouseSameAsBusiness": false,
    "warehouseContactName": "Warehouse Manager",
    "warehouseContactNumber": "772222222",
    "warehouseAddressLine1": "456 Warehouse Street",
    "warehouseAddressLine2": "Building C",
    "warehouseCountryId": "clxxx",
    "warehouseProvinceId": "clxxx",
    "warehouseDistrictId": "clxxx",
    "warehouseCityId": "clxxx",
    "isReturnSameAsBusiness": false,
    "returnContactName": "Returns Department",
    "returnContactNumber": "773333333",
    "returnAddressLine1": "789 Returns Center",
    "returnAddressLine2": null,
    "returnCountryId": "clxxx",
    "returnProvinceId": "clxxx",
    "returnDistrictId": "clxxx",
    "returnCityId": "clxxx"
  }'

# Check Registration Status
curl -X GET http://localhost:3000/partners/ecommerce/registration/store/registration-status \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

---

## Partner ID Format

**Format:** `PP-<Country Code>-<Service Code>-<8-char Alphanumeric>`

| Component | Description | Example |
|-----------|-------------|---------|
| PP | Partner namespace | PP |
| Country Code | ISO 2-letter code | LK (Sri Lanka) |
| Service Code | 2-letter category | EC (Ecommerce) |
| Alphanumeric | 8 random chars (A-Z, 0-9) | 7G92KX34 |

**Full Example:** `PP-LK-EC-7G92KX34`

### Service Codes

| Code | Service |
|------|---------|
| EC | Ecommerce |
| RD | Ride (future) |
| GR | Grocery (future) |
| FD | Food Delivery (future) |

---

## Security Features

### Password Requirements

- Minimum 8 characters
- At least 1 uppercase letter (A-Z)
- At least 1 lowercase letter (a-z)
- At least 1 number (0-9)
- At least 1 special character (@, #, &, *, !, %, ^, etc.)

### OTP Security

- 6-digit numeric code
- 5-minute expiration
- 60-second resend cooldown
- One-time use only

### Login Security

- **Failed Login Tracking:** Consecutive failed attempts are counted
- **Account Locking:** Account locks after 5 failed login attempts
- **Lock Duration:** 30 minutes automatic unlock
- **Last Login Tracking:** Timestamp updated on each successful login
- **Multiple Login Methods:** Password and OTP-based login supported

### Mobile Number Validation (Sri Lanka)

- Must be exactly 9 digits
- Must start with 7
- Cannot start with 0
- Format: `7XXXXXXXX`

### Cross-Registration Prevention

- Sellers cannot use a mobile number registered by a buyer
- Sellers cannot use an email address registered by a buyer
- This ensures unique identity across the platform

### Verification Tracking

All verification attempts are logged with:
- IP address
- Device information (browser, OS)
- Timestamp
- Success/failure status
- Suspicious IP flagging for fraud detection

---

## Complete Registration Flow

The complete seller registration consists of **4 major steps**:

### Step 1: Account Creation ✅
1. Initiate signup (mobile + password)
2. Verify mobile OTP
3. Add email
4. Verify email OTP
5. Account created with Partner ID
6. Store auto-initialized with Store ID (status: ACTIVE)
7. Business Details auto-created (status: DISABLED)
8. Bank Details auto-created (status: DISABLED)
9. Address Details auto-created (status: DISABLED)

### Step 2: Store Details ✅
1. Submit store name
2. Select business categories (Level 1)
3. Store status changes to PENDING
4. Triggers Business Details status change (DISABLED → ACTIVE)
5. Wait for admin approval

### Step 3: Business Details ✅
1. Select business type (LOCAL_SELLER or COMPANY)
2. Verify WhatsApp number via OTP
3. Fill in required information based on type
4. Upload identity documents (NIC/Passport)
5. Upload business documents (if COMPANY)
6. Submit for admin review
7. Status changes to PENDING
8. Triggers Bank Details status change (DISABLED → ACTIVE)
9. Wait for admin approval

### Step 4: Bank Details ✅
1. Select bank and branch from master data
2. Enter account holder name
3. Enter account number (must be unique)
4. Upload bank statement (PDF/Image, max 10MB)
5. Submit for admin review
6. Status changes to PENDING
7. Triggers Address Details status change (DISABLED → ACTIVE)
8. Wait for admin approval

### Step 5: Address Details ✅ (FINAL STEP)
1. Fill business address (always required)
2. Choose warehouse address (same as business or different)
3. Choose return address (same as business or different)
4. Validate location hierarchy (Country → Province → District → City)
5. Submit address details
6. **Auto-approved** immediately (no admin review)
7. **Wait for admin approval** of Store, Business, and Bank details
8. When all 4 are APPROVED → `seller.isRegistrationComplete = true` (automatic)
9. **Registration complete - can start selling!**

---

## Registration Status Tracking

Use the registration status endpoint to track progress:

**GET** `/partners/ecommerce/registration/store/registration-status`

This returns:
- Account creation status
- Verification status (mobile, email)
- Store details status
- Business details status
- Bank details status
- Address details status
- Overall registration progress
- Next action required

---

## Security & Validation Summary

### Account Security
- ✅ Strong password requirements (8+ chars, uppercase, lowercase, number, special char)
- ✅ SMS OTP verification (6 digits, 5-min expiry, 60s cooldown)
- ✅ Email OTP verification (6 digits, 5-min expiry, 60s cooldown)
- ✅ Failed login tracking (locks after 5 attempts for 30 minutes)
- ✅ JWT authentication (7-day token expiration)
- ✅ Cross-registration prevention (unique mobile/email across sellers and users)

### Business Details Security
- ✅ WhatsApp OTP verification required
- ✅ File upload validation (10MB max, allowed types only)
- ✅ S3 private bucket storage
- ✅ Uniqueness validation (NIC, passport, company name, registration number)
- ✅ Conditional validation based on business type
- ✅ Server-side file type and size checks

### Data Integrity
- ✅ Unique Partner IDs (PP-LK-EC-XXXXXXXX)
- ✅ Unique Store IDs (PTS-LK-EC-XXXXXXXX)
- ✅ Database-level uniqueness constraints
- ✅ Transaction-based updates (atomic operations)
- ✅ Foreign key constraints with cascade/restrict rules

---

**API Version:** 1.0.0

**Last Updated:** December 18, 2025
