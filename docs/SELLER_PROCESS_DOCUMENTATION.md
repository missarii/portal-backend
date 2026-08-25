# Seller/Partner Signup Process Documentation

This document describes the complete signup process for ecommerce partners/sellers on the Portal platform.

---

## Table of Contents

1. [Overview](#overview)
2. [Prerequisites](#prerequisites)
3. [Signup Flow Diagram](#signup-flow-diagram)
4. [Step-by-Step Process](#step-by-step-process)
5. [Validation Rules](#validation-rules)
6. [Database Schema](#database-schema)
7. [Security Considerations](#security-considerations)
8. [Error Handling](#error-handling)
9. [Post-Registration](#post-registration)

---

## Overview

The seller signup process is a secure 4-step verification flow that ensures:

1. **Mobile Verification** - Confirms the seller owns the mobile number
2. **Email Verification** - Confirms the seller owns the email address
3. **Strong Password** - Ensures account security
4. **Terms Acceptance** - Legal compliance

### Why 4 Steps?

Unlike buyer signup (3 steps), seller signup requires **both mobile AND email verification** because:

- Sellers handle financial transactions
- Sellers receive payments and need verified contact methods
- Higher security requirements for business accounts
- Legal and compliance requirements

---

## Prerequisites

Before starting the signup process, sellers must:

1. Have a valid Sri Lankan mobile number (format: 7XXXXXXXX)
2. Have access to a valid email address
3. Agree to the Terms and Conditions

---

## Signup Flow Diagram

```
┌─────────────────────────────────────────────────────────────────────────┐
│                                                                         │
│    ┌─────────────┐                                                      │
│    │   START     │                                                      │
│    └──────┬──────┘                                                      │
│           │                                                             │
│           ▼                                                             │
│    ┌─────────────────────────────────────────────────┐                  │
│    │           STEP 1: INITIATE SIGNUP               │                  │
│    │  ─────────────────────────────────────────────  │                  │
│    │  • Enter mobile number (7XXXXXXXX)              │                  │
│    │  • Enter password                               │                  │
│    │  • Confirm password                             │                  │
│    │  • Accept Terms & Conditions                    │                  │
│    │                                                 │                  │
│    │  ✓ Validate mobile format                       │                  │
│    │  ✓ Validate password strength                   │                  │
│    │  ✓ Check mobile not already registered          │                  │
│    │  ✓ Send SMS OTP to mobile                       │                  │
│    └──────────────────────┬──────────────────────────┘                  │
│                           │                                             │
│                           ▼                                             │
│    ┌─────────────────────────────────────────────────┐                  │
│    │           STEP 2: VERIFY MOBILE OTP             │                  │
│    │  ─────────────────────────────────────────────  │                  │
│    │  • Enter 6-digit OTP code from SMS              │                  │
│    │                                                 │                  │
│    │  ✓ Validate OTP code matches                    │                  │
│    │  ✓ Check OTP not expired (5 min)                │                  │
│    │  ✓ Mark mobile as verified                      │                  │
│    └──────────────────────┬──────────────────────────┘                  │
│                           │                                             │
│                           ▼                                             │
│    ┌─────────────────────────────────────────────────┐                  │
│    │           STEP 3: ADD EMAIL ADDRESS             │                  │
│    │  ─────────────────────────────────────────────  │                  │
│    │  • Enter email address                          │                  │
│    │                                                 │                  │
│    │  ✓ Validate email format                        │                  │
│    │  ✓ Check email not already registered           │                  │
│    │  ✓ Send Email OTP to email                      │                  │
│    └──────────────────────┬──────────────────────────┘                  │
│                           │                                             │
│                           ▼                                             │
│    ┌─────────────────────────────────────────────────┐                  │
│    │       STEP 4: VERIFY EMAIL & COMPLETE           │                  │
│    │  ─────────────────────────────────────────────  │                  │
│    │  • Enter 6-digit OTP code from email            │                  │
│    │                                                 │                  │
│    │  ✓ Validate OTP code matches                    │                  │
│    │  ✓ Check OTP not expired (5 min)                │                  │
│    │  ✓ Create seller account in database            │                  │
│    │  ✓ Generate Partner ID (PP-LK-EC-XXXXXXXX)      │                  │
│    │  ✓ Generate JWT token                           │                  │
│    │  ✓ Log verification attempts                    │                  │
│    └──────────────────────┬──────────────────────────┘                  │
│                           │                                             │
│                           ▼                                             │
│    ┌─────────────────────────────────────────────────┐                  │
│    │         REGISTRATION COMPLETE ✅                 │                  │
│    │  ─────────────────────────────────────────────  │                  │
│    │  • Account created with isRegistrationComplete  │                  │
│    │    = false                                      │                  │
│    │  • JWT token returned for authentication        │                  │
│    │  • Next: Complete business profile              │                  │
│    └─────────────────────────────────────────────────┘                  │
│                                                                         │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## Step-by-Step Process

### Step 1: Initiate Signup

**Endpoint:** `POST /partners/ecommerce/auth/signup/initiate`

The seller provides:
- Mobile number (Sri Lankan format)
- Password (strong password required)
- Confirm password
- Terms acceptance

**What happens:**
1. System validates mobile number format (9 digits, starts with 7)
2. System validates password strength
3. System checks passwords match
4. System checks terms are accepted
5. System checks mobile not registered (as seller OR buyer)
6. System stores password hash temporarily (30-minute session)
7. System generates 6-digit OTP
8. System sends OTP via SMS
9. Returns success with OTP expiry time

**Session Management:**
- A temporary signup session is created
- Session stores: password hash, salt, terms acceptance
- Session expires after 30 minutes
- If session expires, seller must restart from Step 1

---

### Step 2: Verify Mobile OTP

**Endpoint:** `POST /partners/ecommerce/auth/signup/verify-mobile-otp`

The seller provides:
- Mobile number
- 6-digit OTP code

**What happens:**
1. System verifies signup session exists
2. System finds OTP for the mobile number
3. System validates OTP matches
4. System checks OTP not expired (5 minutes)
5. System marks OTP as verified
6. Returns success with next step

**OTP Rules:**
- 6 digits, numeric only
- Expires after 5 minutes
- Can only be used once
- Must wait 60 seconds before requesting new OTP

---

### Step 3: Add Email Address

**Endpoint:** `POST /partners/ecommerce/auth/signup/add-email`

The seller provides:
- Mobile number (for session lookup)
- Email address

**What happens:**
1. System verifies mobile was verified (Step 2 completed)
2. System verifies signup session exists
3. System validates email format
4. System checks email not registered (as seller OR buyer)
5. System generates 6-digit OTP
6. System sends OTP via email
7. System updates session with email
8. Returns success with OTP expiry time

---

### Step 4: Verify Email & Complete Registration

**Endpoint:** `POST /partners/ecommerce/auth/signup/verify-email`

The seller provides:
- Mobile number
- Email address
- 6-digit OTP code

**What happens:**
1. System verifies mobile was verified
2. System verifies signup session exists
3. System verifies email matches session email
4. System finds OTP for the email
5. System validates OTP matches
6. System checks OTP not expired
7. System generates unique Partner ID (PP-LK-EC-XXXXXXXX)
8. System creates seller account in database
9. System logs verification attempts (SMS and Email)
10. System cleans up OTPs and session
11. System generates JWT token
12. Returns seller profile, token, and next step

---

## Validation Rules

### Mobile Number

| Rule | Description |
|------|-------------|
| Required | Cannot be empty |
| Length | Exactly 9 digits |
| Format | Must start with 7 |
| No leading zero | Cannot start with 0 |
| Unique | Not registered as seller or buyer |

**Valid examples:** `771234567`, `765432109`, `712345678`

**Invalid examples:** `0771234567` (has 0), `671234567` (starts with 6), `77123456` (8 digits)

---

### Password

| Rule | Description |
|------|-------------|
| Required | Cannot be empty |
| Min length | At least 8 characters |
| Uppercase | At least 1 uppercase letter (A-Z) |
| Lowercase | At least 1 lowercase letter (a-z) |
| Number | At least 1 digit (0-9) |
| Special char | At least 1 special character |

**Valid special characters:** `@ # & * ! % ^ ( ) _ + = - { } [ ] : ; " ' < > , . ? / \ | \` ~`

**Valid examples:** `MyP@ssw0rd123`, `Str0ng#Pass!`, `Test@1234`

**Invalid examples:** `password` (no uppercase/number/special), `PASSWORD123` (no lowercase/special)

---

### Email

| Rule | Description |
|------|-------------|
| Required | Cannot be empty |
| Format | Valid email format (user@domain.com) |
| Unique | Not registered as seller or buyer |

---

### OTP Code

| Rule | Description |
|------|-------------|
| Required | Cannot be empty |
| Length | Exactly 6 digits |
| Format | Numeric only (0-9) |
| Expiry | Valid for 5 minutes |
| One-time | Can only be used once |

---

### Terms Acceptance

| Rule | Description |
|------|-------------|
| Required | Must be explicitly accepted |
| Value | Must be `true` |

---

## Database Schema

### SellerAccount Table

```sql
CREATE TABLE seller_accounts (
  id                          TEXT PRIMARY KEY,
  partner_id                  TEXT UNIQUE NOT NULL,
  email                       TEXT UNIQUE NOT NULL,
  mobile                      TEXT UNIQUE NOT NULL,
  mobile_verified             BOOLEAN DEFAULT false,
  email_verified              BOOLEAN DEFAULT false,
  password_hash               TEXT NOT NULL,
  salt                        TEXT NOT NULL,
  is_registration_complete    BOOLEAN DEFAULT false,
  created_at                  TIMESTAMP DEFAULT NOW(),
  last_login_at               TIMESTAMP,
  status                      TEXT DEFAULT 'ACTIVE',
  auth_method                 TEXT DEFAULT 'PASSWORD',
  social_login_id             TEXT,
  terms_accepted              BOOLEAN DEFAULT false,
  terms_accepted_at           TIMESTAMP,
  timezone                    TEXT DEFAULT 'Asia/Colombo',
  failed_login_attempts       INTEGER DEFAULT 0,
  locked_until                TIMESTAMP,
  last_password_change_at     TIMESTAMP,
  password_reset_required     BOOLEAN DEFAULT false,
  pending_email               TEXT,
  pending_email_change_expires_at TIMESTAMP,
  pending_mobile              TEXT,
  pending_mobile_change_expires_at TIMESTAMP
);
```

### SellerOtp Table

```sql
CREATE TABLE seller_otps (
  id          TEXT PRIMARY KEY,
  identifier  TEXT NOT NULL,
  code        TEXT NOT NULL,
  expires_at  TIMESTAMP NOT NULL,
  verified    BOOLEAN DEFAULT false,
  purpose     TEXT DEFAULT 'SIGNUP',
  created_at  TIMESTAMP DEFAULT NOW(),
  seller_id   TEXT REFERENCES seller_accounts(id) ON DELETE CASCADE
);

CREATE INDEX idx_seller_otps_identifier_verified ON seller_otps(identifier, verified);
```

### SellerVerification Table

```sql
CREATE TABLE seller_verifications (
  id                    TEXT PRIMARY KEY,
  seller_id             TEXT NOT NULL REFERENCES seller_accounts(id) ON DELETE CASCADE,
  verification_type     TEXT NOT NULL,
  verification_status   TEXT DEFAULT 'PENDING',
  ip_address            TEXT,
  device_info           JSONB,
  attempted_at          TIMESTAMP DEFAULT NOW(),
  completed_at          TIMESTAMP,
  failure_reason        TEXT,
  is_suspicious_ip      BOOLEAN DEFAULT false,
  geo_location          JSONB
);

CREATE INDEX idx_seller_verifications_seller_type ON seller_verifications(seller_id, verification_type);
```

---

## Security Considerations

### Password Security

- Passwords are hashed using bcrypt with salt (10 rounds)
- Salt is stored separately for additional security
- Plain text passwords are never stored
- Password hash is stored temporarily during signup (30-minute session)

### OTP Security

- OTPs are 6-digit random numbers
- OTPs expire after 5 minutes
- OTPs can only be used once
- 60-second cooldown between OTP requests
- OTPs are deleted after successful verification

### Session Security

- Signup sessions expire after 30 minutes
- Sessions are stored in memory (use Redis in production)
- Sessions are deleted after successful registration
- Sessions are keyed by mobile number

### Cross-Registration Prevention

- Mobile numbers cannot be used by both buyers and sellers
- Email addresses cannot be used by both buyers and sellers
- This ensures unique identity across the platform

### Verification Tracking

All verification attempts are logged with:
- IP address of the request
- Device information (browser, OS)
- Timestamp of the attempt
- Success or failure status
- Suspicious IP flagging

### IP Monitoring

- System can flag suspicious IPs
- Colombo IP range monitoring for fraud detection (Sri Lanka specific)
- In production, integrate with IP intelligence services

---

## Error Handling

### Common Errors

| Error | Cause | Solution |
|-------|-------|----------|
| Unable to register this number | Mobile already registered | Use a different mobile number |
| Unable to register this email | Email already registered | Use a different email |
| Password does not match | Passwords don't match | Enter matching passwords |
| Please agree to terms to sign up | Terms not accepted | Accept terms and conditions |
| Please start signup process first | No active session | Restart from Step 1 |
| Please verify your mobile number first | Mobile not verified | Complete Step 2 first |
| The code you entered is incorrect | Invalid OTP | Check OTP and try again |
| The code you entered has expired | OTP expired | Request new OTP |
| Please wait X seconds... | Cooldown active | Wait for cooldown |

### Session Expiry

If the signup session expires (after 30 minutes):
1. All entered data is lost
2. Seller must restart from Step 1
3. Previous OTPs are invalidated

---

## Post-Registration

After completing the 4-step signup:

### What's Created

1. **Seller Account** with `isRegistrationComplete: false`
2. **Partner ID** in format `PP-LK-EC-XXXXXXXX`
3. **JWT Token** for authentication (7-day expiry)
4. **Verification Logs** for both SMS and Email OTPs

### What's Next

The seller must complete their business profile before they can start selling:

1. **Business Details**
   - Business name
   - Business type
   - Business registration number
   - Business address

2. **Business Documents**
   - Business registration certificate
   - NIC/Passport copy
   - Address proof

3. **Bank Details**
   - Bank name
   - Account number
   - Account holder name
   - Branch

4. **Verification Review**
   - Documents reviewed by admin
   - Account approved or rejected
   - `isRegistrationComplete` set to `true` on approval

---

## Comparison: Buyer vs Seller Signup

| Feature | Buyer | Seller |
|---------|-------|--------|
| Steps | 3 | 4 |
| Mobile verification | Required | Required |
| Email verification | Optional (add later) | Required (Step 3-4) |
| Password | Step 3 | Step 1 |
| Business profile | Not applicable | Required after signup |
| ID format | PL-USER-LK-XXXXXXXX | PP-LK-EC-XXXXXXXX |
| Cross-check | Against sellers | Against buyers |

---

## Technical Implementation

### File Structure

```
src/partners-auth/ecommerce/
├── controllers/
│   ├── seller-auth.controller.ts    # API endpoints
│   └── index.ts
├── dto/
│   ├── seller-signup-initiate.dto.ts    # Step 1 DTO
│   ├── seller-verify-mobile-otp.dto.ts  # Step 2 DTO
│   ├── seller-email.dto.ts              # Steps 3-4 DTOs
│   ├── seller-resend-otp.dto.ts         # Resend OTP DTOs
│   └── index.ts
├── services/
│   ├── seller-auth.service.ts           # Main auth service
│   ├── seller-otp.service.ts            # SMS OTP service
│   ├── seller-email.service.ts          # Email OTP service
│   ├── seller-verification.service.ts   # Verification logging
│   ├── partner-id-generator.service.ts  # ID generation
│   └── index.ts
├── ecommerce-auth.module.ts             # Module definition
└── index.ts
```

### Dependencies

- `@nestjs/jwt` - JWT token generation
- `@nestjs/passport` - Authentication strategy
- `bcrypt` - Password hashing
- `class-validator` - DTO validation
- `prisma` - Database ORM

---

**Document Version:** 1.0.0

**Last Updated:** November 27, 2025
