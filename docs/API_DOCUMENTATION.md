# E-Commerce Authentication API Documentation

## Overview
This is a complete authentication system for an e-commerce platform built with NestJS, PostgreSQL, and Prisma ORM. It implements a secure 3-step signup process with mobile verification.

## Tech Stack
- **Backend**: NestJS
- **Database**: PostgreSQL
- **ORM**: Prisma
- **Authentication**: Passport + JWT
- **Validation**: class-validator, class-transformer
- **Password Hashing**: bcrypt

## Database Schema

### User Model
```prisma
model User {
  id                  String           @id @default(cuid())
  userId              String           @unique // PL-USER-LK-XXXXXXX
  fullName            String?
  username            String?          @unique
  email               String?          @unique
  mobile              String           @unique
  mobileVerified      Boolean          @default(false)
  whatsappNumber      String?          @unique
  whatsappVerified    Boolean          @default(false)
  emailVerified       Boolean          @default(false)
  passwordHash        String?
  salt                String?
  birthday            DateTime?
  gender              Gender?
  nationalityId       String?          // Reference to Country
  nationality         Country?         @relation(fields: [nationalityId], references: [id])
  profilePictureUrl   String?
  createdAt           DateTime         @default(now())
  lastLoginAt         DateTime?
  status              UserStatus       @default(ACTIVE)
  authMethod          AuthMethod       @default(PASSWORD)
  socialLoginId       String?
  preferences         Json?
  timezone            String           @default("Asia/Colombo")
  termsAccepted       Boolean          @default(false)
  termsAcceptedAt     DateTime?
  otps                Otp[]
}
```

### OTP Model
```prisma
model Otp {
  id                  String           @id @default(cuid())
  mobile              String
  code                String
  expiresAt           DateTime
  verified            Boolean          @default(false)
  purpose             OtpPurpose       @default(SIGNUP)
  createdAt           DateTime         @default(now())
  userId              String?
  user                User?            @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([mobile, verified])
  @@index([mobile, purpose, verified])
}

enum OtpPurpose {
  SIGNUP              // Initial user registration
  LOGIN               // OTP-based login (magic code)
  PASSWORD_RESET      // Forgot password flow
  EMAIL_VERIFY        // Email verification
  EMAIL_CHANGE        // Email change authorization
  MOBILE_CHANGE       // Mobile number change authorization
  WHATSAPP_CHANGE     // WhatsApp number change authorization
  PASSWORD_CHANGE     // Password change authorization (authenticated users)
}
```

## API Endpoints

### 1. Initiate Signup (Send OTP)
**Endpoint**: `POST /auth/signup/mobile`

**Description**: Validates mobile number, checks if it's already registered, and sends a 6-digit OTP via SMS.

**Request Body**:
```json
{
  "mobile": "771234567",
  "termsAccepted": true
}
```

**Validation Rules**:
- Mobile number must start with 7
- Mobile number must have exactly 9 digits
- Mobile number must not start with 0
- Terms and Conditions must be accepted
- Mobile number must not be already registered

**Success Response** (200 OK):
```json
{
  "message": "OTP sent successfully to your mobile number",
  "mobile": "771234567",
  "expiresAt": "2025-11-19T13:05:00.000Z",
  "resendCooldown": 60
}
```

**Error Responses**:
- `400 Bad Request`: Invalid mobile format or terms not accepted
- `409 Conflict`: Mobile number already registered

---

### 2. Verify OTP
**Endpoint**: `POST /auth/signup/verify-otp`

**Description**: Verifies the 6-digit OTP code sent to the mobile number.

**Request Body**:
```json
{
  "mobile": "771234567",
  "code": "123456"
}
```

**Validation Rules**:
- OTP code must be exactly 6 digits
- OTP code must contain only numbers
- OTP must not be expired (5 minutes validity)
- OTP must match the sent code

**Success Response** (200 OK):
```json
{
  "message": "OTP verified successfully",
  "mobile": "771234567",
  "nextStep": "set-password"
}
```

**Error Responses**:
- `400 Bad Request`: Invalid OTP code or expired OTP

---

### 3. Set Password (Complete Registration)
**Endpoint**: `POST /auth/signup/set-password`

**Description**: Sets the user password and completes the registration process.

**Request Body**:
```json
{
  "mobile": "771234567",
  "password": "MyP@ssw0rd123",
  "confirmPassword": "MyP@ssw0rd123"
}
```

**Password Requirements**:
- Minimum 8 characters
- At least 1 uppercase letter (A-Z)
- At least 1 lowercase letter (a-z)
- At least 1 number (0-9)
- At least 1 special character (@, #, &, *, etc.)
- Password does not match

**Success Response** (201 Created):
```json
{
  "message": "Registration completed successfully",
  "user": {
    "id": "PL-USER-LK-7G92KX34",
    "mobile": "771234567",
    "mobileVerified": true,
    "createdAt": "2025-11-19T12:00:00.000Z"
  },
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
}
```

**Error Responses**:
- `400 Bad Request`: Password validation failed, passwords don't match, or OTP not verified

---

### 4. Resend OTP
**Endpoint**: `POST /auth/signup/resend-otp`

**Description**: Resends OTP to the mobile number. Has a 60-second cooldown period.

**Request Body**:
```json
{
  "mobile": "771234567"
}
```

**Success Response** (200 OK):
```json
{
  "message": "OTP resent successfully",
  "mobile": "771234567",
  "expiresAt": "2025-11-19T13:05:00.000Z",
  "resendCooldown": 60
}
```

**Error Responses**:
- `400 Bad Request`: Must wait X seconds before requesting new OTP
- `409 Conflict`: Mobile number already registered

---

### 5. Get Profile (Protected Route Example)
**Endpoint**: `GET /auth/profile`

**Description**: Returns the current authenticated user's profile.

**Headers**:
```
Authorization: Bearer <JWT_TOKEN>
```

**Success Response** (200 OK):
```json
{
  "user": {
    "id": "clxxxxx",
    "userId": "PL-USER-LK-7G92KX34",
    "mobile": "771234567",
    "email": null
  }
}
```

**Error Responses**:
- `401 Unauthorized`: Invalid or missing token

---

## Login — Password and OTP (Magic Code)

This API supports two login flows:

- Standard password login using registered `email` OR `mobile` + `password`.
- OTP (get-code) login: request a one-time code to a registered `email` or `mobile`, then verify the code to receive a JWT.

All login endpoints are under the `/auth` namespace and do not require authentication.

### Login (Password)
**Endpoint**: `POST /auth/login`

**Description**: Authenticate using either the user's registered email or Sri Lankan mobile (9 digits, starts with `7`) and a password. Returns a JWT on success.

**Request Body**:
```json
{
  "identifier": "john@example.com", // or "771234567"
  "password": "MyP@ssw0rd123"
}
```

**Validation Rules**:
- `identifier`: required — must be a valid email or a 9-digit mobile starting with `7`.
- `password`: required — non-empty string.

**Success Response** (200 OK):
```json
{
  "message": "Login successful",
  "user": {
    "id": "PL-USER-LK-7G92KX34",
    "mobile": "771234567",
    "email": "john@example.com",
    "mobileVerified": true,
    "emailVerified": false
  },
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
}
```

**Error Responses**:
- `400 Bad Request`: Validation failed (bad identifier format)
- `401 Unauthorized`: Incorrect email, phone or password (wrong password or no account found)

Curl example:
```bash
curl -X POST http://localhost:3000/auth/login \
  -H "Content-Type: application/json" \
  -d '{"identifier":"771234567","password":"MyP@ssw0rd123"}'
```

### Login (Get Code / Verify Code)
1) Request a login code

**Endpoint**: `POST /auth/login/get-code`

**Description**: Request a one-time 6-digit code be sent to the registered email or mobile. The server verifies the identifier belongs to an existing user and enforces the same OTP cooldown rules as signup.

**Request Body**:
```json
{
  "identifier": "john@example.com" // or "771234567"
}
```

**Success Response** (200 OK):
```json
{
  "message": "OTP sent to email",
  "identifier": "john@example.com",
  "expiresAt": "2025-11-25T12:34:00.000Z"
}
```

**Errors**:
- `404 Not Found`: No user registered for the provided identifier
- `400 Bad Request`: Cooldown active — must wait before requesting another code

Curl example:
```bash
curl -X POST http://localhost:3000/auth/login/get-code \
  -H "Content-Type: application/json" \
  -d '{"identifier":"john@example.com"}'
```

2) Verify the code and login

**Endpoint**: `POST /auth/login/verify-code`

**Description**: Verify a 6-digit code previously sent to the identifier. On success a JWT is returned.

**Request Body**:
```json
{
  "identifier": "john@example.com",
  "code": "123456"
}
```

**Success Response** (200 OK):
```json
{
  "message": "Login successful",
  "token": "eyJhbGciOiJI...",
  "user": { "id": "PL-USER-LK-7G92KX34", "mobile": "771234567", "email": "john@example.com" }
}
```

**Error Responses**:
- `400 Bad Request`: Invalid or expired OTP code
- `404 Not Found`: Please enter a valid email or phone (shouldn't happen if code exists)

Curl example:
```bash
curl -X POST http://localhost:3000/auth/login/verify-code \
  -H "Content-Type: application/json" \
  -d '{"identifier":"771234567","code":"123456"}'
```

Implementation notes:
- Mobile OTPs reuse the `OtpService` (SMS delivery).
- Email OTPs are generated, stored in the same `otp` table (using the `mobile` column), and delivered via `EmailService`.
- OTP expiration and cooldown respect `OTP_EXPIRES_IN_SECONDS` and `OTP_RESEND_COOLDOWN` environment variables.

---

### 3. Resend Login OTP

**Endpoint**: `POST /auth/login/resend-code`

**Description**: Resend the login OTP to the user's email or mobile. Subject to 60-second cooldown.

**Request Body**:
```json
{
  "identifier": "john@example.com"
}
```

Or using mobile:
```json
{
  "identifier": "771234567"
}
```

**Validation Rules**:
- `identifier`: required — must be a valid email or 9-digit mobile starting with `7`.

**Success Response** (200 OK):
```json
{
  "message": "OTP resent to email",
  "identifier": "john@example.com",
  "expiresAt": "2025-12-01T10:05:00.000Z",
  "resendCooldown": 60
}
```

**Error Responses**:
- `400 Bad Request`: Please wait X seconds before requesting a new code
- `404 Not Found`: Please enter a valid email or phone

Curl example:
```bash
curl -X POST http://localhost:3000/auth/login/resend-code \
  -H "Content-Type: application/json" \
  -d '{"identifier":"771234567"}'
```

---

## Forgot Password Flow

This API provides a secure 3-step password reset flow for users who have forgotten their password. The flow supports both email and mobile number recovery.

All forgot password endpoints are public (no authentication required).

### Step 1: Request Password Reset OTP
**Endpoint**: `POST /auth/forgot-password/request`

**Description**: Request a password reset OTP to be sent to a registered email address or mobile number. The server validates that the identifier belongs to an existing user before sending the OTP.

**Request Body**:
```json
{
  "identifier": "john@example.com" // or "771234567"
}
```

**Validation Rules**:
- `identifier`: required — must be a valid email or a 9-digit mobile starting with `7`.
- The identifier must be registered in the system.

**Success Response** (200 OK):
```json
{
  "message": "OTP sent to your email address",
  "identifier": "john@example.com",
  "expiresAt": "2025-11-25T12:34:00.000Z"
}
```

**Error Responses**:
- `400 Bad Request`: Invalid identifier format
- `404 Not Found`: No user found for the provided identifier
- `400 Bad Request`: Cooldown active — must wait before requesting another OTP

Curl example:
```bash
curl -X POST http://localhost:3000/auth/forgot-password/request \
  -H "Content-Type: application/json" \
  -d '{"identifier":"john@example.com"}'
```

---

### Step 2: Verify Password Reset OTP
**Endpoint**: `POST /auth/forgot-password/verify-otp`

**Description**: Verify the OTP code sent to the user's email or mobile. This step must be completed before the password can be reset.

**Request Body**:
```json
{
  "identifier": "john@example.com",
  "code": "123456"
}
```

**Validation Rules**:
- `identifier`: required — must match the identifier used in Step 1.
- `code`: required — 6-digit numeric code.
- OTP must not be expired (5 minutes validity).

**Success Response** (200 OK):
```json
{
  "message": "OTP verified successfully. You may now reset your password.",
  "identifier": "john@example.com"
}
```

**Error Responses**:
- `400 Bad Request`: Invalid or expired OTP code
- `400 Bad Request`: Invalid identifier format

Curl example:
```bash
curl -X POST http://localhost:3000/auth/forgot-password/verify-otp \
  -H "Content-Type: application/json" \
  -d '{"identifier":"john@example.com","code":"123456"}'
```

---

### Step 3: Reset Password
**Endpoint**: `POST /auth/forgot-password/reset`

**Description**: Reset the user's password with a new password. Requires a verified OTP from Step 2. Validates that the new password is different from the old password.

**Request Body**:
```json
{
  "identifier": "john@example.com",
  "newPassword": "MyNewP@ssw0rd456",
  "confirmPassword": "MyNewP@ssw0rd456"
}
```

**Validation Rules**:
- `identifier`: required — must match the identifier from previous steps.
- `newPassword`: required — must meet all password requirements:
  - Minimum 8 characters
  - At least 1 uppercase letter (A-Z)
  - At least 1 lowercase letter (a-z)
  - At least 1 number (0-9)
  - At least 1 special character (@, #, &, *, etc.)
- `confirmPassword`: required — must match `newPassword`.
- New password must be different from the current password.
- OTP must have been verified in Step 2.

**Success Response** (200 OK):
```json
{
  "message": "Password reset successfully",
  "user": {
    "id": "PL-USER-LK-7G92KX34",
    "mobile": "771234567",
    "email": "john@example.com"
  }
}
```

**Error Responses**:
- `400 Bad Request`: Validation failed (invalid password format, passwords don't match)
- `400 Bad Request`: `Password does not match` — new password and confirm password don't match
- `400 Bad Request`: `Use a different new password` — new password is the same as the old password
- `400 Bad Request`: `Please verify OTP first` — OTP has not been verified in Step 2
- `404 Not Found`: Please enter a valid email or phone

Curl example:
```bash
curl -X POST http://localhost:3000/auth/forgot-password/reset \
  -H "Content-Type: application/json" \
  -d '{
    "identifier":"771234567",
    "newPassword":"MyNewP@ssw0rd456",
    "confirmPassword":"MyNewP@ssw0rd456"
  }'
```

**Security Features**:
- ✅ OTP verification required before password reset
- ✅ New password cannot be the same as old password
- ✅ Strong password validation enforced
- ✅ OTP expiration (5 minutes)
- ✅ Cooldown period for OTP requests (60 seconds)
- ✅ All OTPs cleaned up after successful password reset
- ✅ OTP purpose tracking (PASSWORD_RESET) prevents OTP reuse from other flows

**Complete Forgot Password Flow Example**:
```bash
# Step 1: Request OTP
curl -X POST http://localhost:3000/auth/forgot-password/request \
  -H "Content-Type: application/json" \
  -d '{"identifier":"771234567"}'

# Step 2: Verify OTP (check mobile/email for code)
curl -X POST http://localhost:3000/auth/forgot-password/verify-otp \
  -H "Content-Type: application/json" \
  -d '{"identifier":"771234567","code":"123456"}'

# Step 3: Reset password (no code needed - already verified in step 2)
curl -X POST http://localhost:3000/auth/forgot-password/reset \
  -H "Content-Type: application/json" \
  -d '{
    "identifier":"771234567",
    "newPassword":"MyNewP@ssw0rd456",
    "confirmPassword":"MyNewP@ssw0rd456"
  }'
```

---

### Resend Password Reset OTP
**Endpoint**: `POST /auth/forgot-password/resend-otp`

**Description**: Resend the password reset OTP to the user's email or mobile. Subject to cooldown period (60 seconds by default).

**Request Body**:
```json
{
  "identifier": "771234567"
}
```

Or for email:
```json
{
  "identifier": "john@example.com"
}
```

**Validation Rules**:
- `identifier`: required — must be a valid mobile number (7XXXXXXXX) or email address.
- User must exist in the system.
- Must wait for cooldown period (60 seconds) before resending.

**Success Response** (200 OK):
```json
{
  "message": "OTP resent to your mobile number",
  "identifier": "771234567",
  "expiresAt": "2024-01-15T10:15:00.000Z",
  "resendCooldown": 60
}
```

**Error Responses**:
- `400 Bad Request`: `Please wait X seconds before requesting a new OTP`
- `404 Not Found`: `Incorrect email or phone`

Curl example:
```bash
curl -X POST http://localhost:3000/auth/forgot-password/resend-otp \
  -H "Content-Type: application/json" \
  -d '{"identifier":"771234567"}'
```

---

## Change Password Flow (Authenticated Users)

This API provides a secure password change flow for authenticated users. Users can verify their identity via email OTP or mobile OTP before changing their password.

All change password endpoints are protected and require a valid JWT token.

### Step 1A: Request OTP via Email
**Endpoint**: `POST /user-account-security/change-password/send-email-otp`

**Description**: Send an OTP to the user's registered email address for identity verification before password change.

**Headers**:
```
Authorization: Bearer <JWT_TOKEN>
```

**Request Body**: None required

**Success Response** (200 OK):
```json
{
  "message": "OTP sent to your registered email address",
  "email": "j***n@example.com",
  "expiresAt": "2025-11-25T12:34:00.000Z",
  "resendCooldown": 60
}
```

**Error Responses**:
- `400 Bad Request`: No email registered, or cooldown active
- `401 Unauthorized`: Invalid or missing JWT token

Curl example:
```bash
curl -X POST http://localhost:3000/user-account-security/change-password/send-email-otp \
  -H "Authorization: Bearer $JWT"
```

---

### Step 1B: Request OTP via Mobile
**Endpoint**: `POST /user-account-security/change-password/send-mobile-otp`

**Description**: Send an OTP to the user's registered mobile number for identity verification before password change.

**Headers**:
```
Authorization: Bearer <JWT_TOKEN>
```

**Request Body**: None required

**Success Response** (200 OK):
```json
{
  "message": "OTP sent to your registered mobile number",
  "mobile": "77****567",
  "expiresAt": "2025-11-25T12:34:00.000Z",
  "resendCooldown": 60
}
```

**Error Responses**:
- `400 Bad Request`: No mobile registered, or cooldown active
- `401 Unauthorized`: Invalid or missing JWT token

Curl example:
```bash
curl -X POST http://localhost:3000/user-account-security/change-password/send-mobile-otp \
  -H "Authorization: Bearer $JWT"
```

---

### Step 2A: Verify Email OTP
**Endpoint**: `POST /user-account-security/change-password/verify-email-otp`

**Description**: Verify the OTP code sent to the user's email.

**Headers**:
```
Authorization: Bearer <JWT_TOKEN>
```

**Request Body**:
```json
{
  "code": "123456"
}
```

**Validation Rules**:
- `code`: required — 6-digit numeric code.
- OTP must not be expired (5 minutes validity).

**Success Response** (200 OK):
```json
{
  "message": "OTP verified successfully. You may now change your password.",
  "method": "email"
}
```

**Error Responses**:
- `400 Bad Request`: Invalid or expired OTP code
- `401 Unauthorized`: Invalid or missing JWT token

Curl example:
```bash
curl -X POST http://localhost:3000/user-account-security/change-password/verify-email-otp \
  -H "Authorization: Bearer $JWT" \
  -H "Content-Type: application/json" \
  -d '{"code":"123456"}'
```

---

### Step 2B: Verify Mobile OTP
**Endpoint**: `POST /user-account-security/change-password/verify-mobile-otp`

**Description**: Verify the OTP code sent to the user's mobile.

**Headers**:
```
Authorization: Bearer <JWT_TOKEN>
```

**Request Body**:
```json
{
  "code": "123456"
}
```

**Validation Rules**:
- `code`: required — 6-digit numeric code.
- OTP must not be expired (5 minutes validity).

**Success Response** (200 OK):
```json
{
  "message": "OTP verified successfully. You may now change your password.",
  "method": "mobile"
}
```

**Error Responses**:
- `400 Bad Request`: Invalid or expired OTP code
- `401 Unauthorized`: Invalid or missing JWT token

Curl example:
```bash
curl -X POST http://localhost:3000/user-account-security/change-password/verify-mobile-otp \
  -H "Authorization: Bearer $JWT" \
  -H "Content-Type: application/json" \
  -d '{"code":"123456"}'
```

---

### Step 3: Change Password
**Endpoint**: `POST /user-account-security/change-password`

**Description**: Change the user's password after OTP verification. Validates that the new password is different from the current password.

**Headers**:
```
Authorization: Bearer <JWT_TOKEN>
```

**Request Body**:
```json
{
  "newPassword": "MyNewP@ssw0rd456",
  "confirmPassword": "MyNewP@ssw0rd456"
}
```

**Validation Rules**:
- `newPassword`: required — must meet all password requirements:
  - Minimum 8 characters
  - At least 1 uppercase letter (A-Z)
  - At least 1 lowercase letter (a-z)
  - At least 1 number (0-9)
  - At least 1 special character (@, #, &, *, etc.)
- `confirmPassword`: required — must match `newPassword`.
- New password must be different from the current password.
- OTP must have been verified in Step 2A or 2B.

**Success Response** (200 OK):
```json
{
  "message": "Password changed successfully",
  "user": {
    "id": "PL-USER-LK-7G92KX34",
    "mobile": "771234567",
    "email": "john@example.com"
  }
}
```

**Error Responses**:
- `400 Bad Request`: `Password does not match` — new password and confirm password don't match
- `400 Bad Request`: `Use a different new password` — new password is the same as the current password
- `400 Bad Request`: `Please verify OTP first` — OTP has not been verified
- `400 Bad Request`: Password validation failed (doesn't meet complexity requirements)
- `401 Unauthorized`: Invalid or missing JWT token

Curl example:
```bash
curl -X POST http://localhost:3000/user-account-security/change-password \
  -H "Authorization: Bearer $JWT" \
  -H "Content-Type: application/json" \
  -d '{
    "newPassword":"MyNewP@ssw0rd456",
    "confirmPassword":"MyNewP@ssw0rd456"
  }'
```

**Security Features**:
- ✅ JWT authentication required for all endpoints
- ✅ Two verification methods: email OTP or mobile OTP (separate endpoints)
- ✅ OTP verification required before password change
- ✅ New password cannot be the same as current password
- ✅ Strong password validation enforced
- ✅ OTP expiration (5 minutes)
- ✅ Cooldown period for OTP requests (60 seconds)
- ✅ Email/mobile masked in responses for privacy
- ✅ All OTPs cleaned up after successful password change
- ✅ OTP purpose tracking (PASSWORD_CHANGE) prevents OTP reuse from other flows

**Complete Change Password Flow Example (via Email)**:
```bash
# Step 1: Request OTP to email
curl -X POST http://localhost:3000/user-account-security/change-password/send-email-otp \
  -H "Authorization: Bearer $JWT"

# Step 2: Verify email OTP
curl -X POST http://localhost:3000/user-account-security/change-password/verify-email-otp \
  -H "Authorization: Bearer $JWT" \
  -H "Content-Type: application/json" \
  -d '{"code":"123456"}'

# Step 3: Change password
curl -X POST http://localhost:3000/user-account-security/change-password \
  -H "Authorization: Bearer $JWT" \
  -H "Content-Type: application/json" \
  -d '{
    "newPassword":"MyNewP@ssw0rd456",
    "confirmPassword":"MyNewP@ssw0rd456"
  }'
```

**Complete Change Password Flow Example (via Mobile)**:
```bash
# Step 1: Request OTP to mobile
curl -X POST http://localhost:3000/user-account-security/change-password/send-mobile-otp \
  -H "Authorization: Bearer $JWT"

# Step 2: Verify mobile OTP
curl -X POST http://localhost:3000/user-account-security/change-password/verify-mobile-otp \
  -H "Authorization: Bearer $JWT" \
  -H "Content-Type: application/json" \
  -d '{"code":"123456"}'

# Step 3: Change password
curl -X POST http://localhost:3000/user-account-security/change-password \
  -H "Authorization: Bearer $JWT" \
  -H "Content-Type: application/json" \
  -d '{
    "newPassword":"MyNewP@ssw0rd456",
    "confirmPassword":"MyNewP@ssw0rd456"
  }'
```


## User ID Format

User IDs follow this format: `PL-USER-<Country Code>-<8-char Alphanumeric>`

**Example**: `PL-USER-LK-7G92KX34`

- `PL-USER`: User namespace
- `LK`: ISO 2-letter country code (Sri Lanka)
- `7G92KX34`: Random 8-character alphanumeric string

---

## Environment Variables

Create a `.env` file in the root directory:

```env
# Database
DATABASE_URL="postgresql://username:password@localhost:5432/portal_db?schema=public"

# JWT
JWT_SECRET=your-very-strong-secret-key-here-2025
JWT_EXPIRES_IN=7d

# OTP
OTP_EXPIRES_IN_SECONDS=300     # 5 minutes
OTP_RESEND_COOLDOWN=60          # 60 seconds

# Application
NODE_ENV=development
DEFAULT_COUNTRY_CODE=LK
```

---

## Setup Instructions

### 1. Install Dependencies
```bash
npm install
```

### 2. Setup PostgreSQL Database
Make sure PostgreSQL is running and create a database:
```sql
CREATE DATABASE portal_db;
```

### 3. Configure Environment Variables
Copy `.env.example` to `.env` and update with your database credentials.

### 4. Run Prisma Migrations
```bash
npx prisma migrate dev --name initial-setup
```

### 5. Generate Prisma Client
```bash
npx prisma generate
```

### 6. Start the Application
```bash
# Development mode
npm run start:dev

# Production mode
npm run build
npm run start:prod
```

The API will be available at `http://localhost:3000`

---

## Testing the API

### Using cURL

**1. Initiate Signup**:
```bash
curl -X POST http://localhost:3000/auth/signup/mobile \
  -H "Content-Type: application/json" \
  -d '{
    "mobile": "771234567",
    "termsAccepted": true
  }'
```

**2. Verify OTP**:
```bash
curl -X POST http://localhost:3000/auth/signup/verify-otp \
  -H "Content-Type: application/json" \
  -d '{
    "mobile": "771234567",
    "code": "123456"
  }'
```

**3. Set Password**:
```bash
curl -X POST http://localhost:3000/auth/signup/set-password \
  -H "Content-Type: application/json" \
  -d '{
    "mobile": "771234567",
    "password": "MyP@ssw0rd123",
    "confirmPassword": "MyP@ssw0rd123"
  }'
```

**4. Get Profile** (with JWT token):
```bash
curl -X GET http://localhost:3000/auth/profile \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

---

## Project Structure

```
src/
├── auth/
│   ├── controllers/
│   │   └── auth.controller.ts       # API endpoints
│   ├── dto/
│   │   ├── signup-mobile.dto.ts     # Validation for mobile signup
│   │   ├── verify-otp.dto.ts        # Validation for OTP verification
│   │   ├── set-password.dto.ts      # Validation for password setup
│   │   └── resend-otp.dto.ts        # Validation for OTP resend
│   ├── guards/
│   │   └── jwt-auth.guard.ts        # JWT authentication guard
│   ├── services/
│   │   ├── auth.service.ts          # Main authentication logic
│   │   ├── otp.service.ts           # OTP generation & verification
│   │   ├── password.service.ts      # Password hashing & validation
│   │   └── user-id-generator.service.ts  # User ID generation
│   ├── strategies/
│   │   └── jwt.strategy.ts          # JWT validation strategy
│   └── auth.module.ts               # Auth module configuration
├── prisma/
│   ├── prisma.module.ts             # Prisma module
│   └── prisma.service.ts            # Prisma service
├── app.module.ts                    # Root module
└── main.ts                          # Application entry point

prisma/
└── schema.prisma                    # Database schema
```

---

## Security Features

1. **Password Security**:
   - Bcrypt hashing with salt
   - Strong password requirements
   - Salt stored separately for additional security

2. **OTP Security**:
   - 6-digit numeric codes
   - 5-minute expiration
   - 60-second resend cooldown
   - One-time use (marked as verified after use)

3. **JWT Authentication**:
   - 7-day token expiration
   - Secure secret key
   - Bearer token authentication

4. **Input Validation**:
   - class-validator for all DTOs
   - Strict mobile number format
   - Terms acceptance required

5. **Database Security**:
   - Unique constraints on mobile, email, username
   - Cascade delete for related records
   - Indexed fields for performance

---

## Next Steps / Future Enhancements

1. **SMS Gateway Integration**: Replace console.log with actual SMS service (Twilio, AWS SNS, etc.)
2. **Login Endpoint**: Add login functionality with mobile/password
3. **Password Reset**: Implement forgot password flow
4. **Email Verification**: Email verification process added (endpoints documented below)
5. **Social Login**: Implement Google/Facebook OAuth
6. **Rate Limiting**: Add rate limiting to prevent abuse
7. **Refresh Tokens**: Implement refresh token mechanism
8. **User Profile Update**: Add endpoints to update user information
9. **Admin Panel**: Create admin endpoints for user management
10. **Logging**: Add comprehensive logging with Winston or similar

---

## Support

For issues or questions, please contact the development team.


---

## User Profile Management Endpoints

### 6. Get User Profile
**Endpoint**: `GET /user-personal-info`

**Description**: Get complete user profile details including all personal information.

**Headers**:
```
Authorization: Bearer <JWT_TOKEN>
```

**Success Response** (200 OK):
```json
{
  "userId": "PL-USER-LK-7G92KX34",
  "fullName": "John Doe",
  "mobile": "771234567",
  "mobileVerified": true,
  "whatsappNumber": "772345678",
  "whatsappVerified": true,
  "email": "john@example.com",
  "emailVerified": false,
  "birthday": "1990-01-15T00:00:00.000Z",
  "gender": "MALE",
  "nationality": {
    "id": "cmissea270000w1johd3r67uo",
    "code": "LK",
    "name": "Sri Lanka",
    "flagEmoji": "🇱🇰"
  },
  "profilePictureUrl": "https://example.com/profile.jpg",
  "createdAt": "2025-11-20T12:00:00.000Z",
  "lastLoginAt": "2025-11-20T14:30:00.000Z"
}
```

**Response when nationality is not set** (200 OK):
```json
{
  "userId": "PL-USER-LK-7G92KX34",
  "fullName": "John Doe",
  "mobile": "771234567",
  "mobileVerified": true,
  "whatsappNumber": null,
  "whatsappVerified": false,
  "email": null,
  "emailVerified": false,
  "birthday": null,
  "gender": null,
  "nationality": null,
  "profilePictureUrl": null,
  "createdAt": "2025-11-20T12:00:00.000Z",
  "lastLoginAt": "2025-11-20T14:30:00.000Z"
}
```

**Note**: The `nationality` field is a full country object with `id`, `code`, `name`, and `flagEmoji`. It will be `null` if the user hasn't selected a nationality.

**Error Responses**:
- `401 Unauthorized`: Invalid or missing JWT token
- `404 Not Found`: Please enter a valid email or phone

---

### 7. Get Profile Summary
**Endpoint**: `GET /user-personal-info/summary`

**Description**: Get user profile summary with profile completeness percentage.

**Headers**:
```
Authorization: Bearer <JWT_TOKEN>
```

**Success Response** (200 OK):
```json
{
  "userId": "PL-USER-LK-7G92KX34",
  "fullName": "John Doe",
  "mobile": "771234567",
  "mobileVerified": true,
  "whatsappNumber": "772345678",
  "whatsappVerified": true,
  "email": "john@example.com",
  "emailVerified": false,
  "profilePictureUrl": "https://example.com/profile.jpg",
  "profileCompleteness": 80
}
```

**Profile Completeness Calculation**:
- Counts: Full Name, Mobile, WhatsApp Number, Email, Profile Picture
- Formula: (Completed Fields / Total Fields) × 100

**Error Responses**:
- `401 Unauthorized`: Invalid or missing JWT token
- `404 Not Found`: Please enter a valid email or phone

---

### 8. Update Full Name
**Endpoint**: `PUT /user-personal-info/full-name`

**Description**: Update user's full name.

**Headers**:
```
Authorization: Bearer <JWT_TOKEN>
```

**Request Body**:
```json
{
  "fullName": "John Doe"
}
```

**Validation Rules**:
- **Required**: Cannot be empty
- **Minimum**: 2 characters
- **Maximum**: 100 characters
- **Valid characters**: Letters, spaces, dots, apostrophes, hyphens only
- **Auto-trimmed**: Leading/trailing spaces removed

**Valid Examples**:
- "John Doe"
- "Mary-Jane Smith"
- "O'Connor"
- "Dr. Smith"

**Invalid Examples**:
- "A" (too short)
- "John123" (contains numbers)
- "John@Doe" (invalid characters)

**Success Response** (200 OK):
```json
{
  "message": "Full name updated successfully",
  "user": {
    "userId": "PL-USER-LK-7G92KX34",
    "fullName": "John Doe",
    "mobile": "771234567",
    "whatsappNumber": "772345678",
    "email": "john@example.com"
  }
}
```

**Error Responses**:
- `400 Bad Request`: Validation failed
- `401 Unauthorized`: Invalid or missing JWT token
- `404 Not Found`: Please enter a valid email or phone

---

### 8b. Update Profile (add / edit multiple fields)
**Endpoint**: `PUT /user-personal-info`

**Description**: Single endpoint to add or update multiple profile fields in one request. All fields are optional and can be set to `null` or empty string `""` to clear.

**Headers**:
```
Authorization: Bearer <JWT_TOKEN>
```

**Request Body**:
```json
{
  "fullName": "John Doe",
  "birthday": "1990-01-15",
  "gender": "MALE",
  "nationalityId": "cmissea270000w1johd3r67uo"
}
```

**Validation Rules**:
- `fullName`: optional, 2-100 characters, allowed characters letters/spaces/dots/apostrophes/hyphens. Use `null` or `""` to clear.
- `birthday`: optional, ISO 8601 date string (YYYY-MM-DD or full timestamp). Use `null` or `""` to clear.
- `gender`: optional, must be `MALE` or `FEMALE`. Use `null` or `""` to clear.
- `nationalityId`: optional, must be a valid CUID from the countries table. Use `null` or `""` to clear.

**Behavior**:
- Only fields included in the request body are updated
- Fields omitted from the request remain unchanged
- Fields set to `null` or `""` (empty string) will be cleared (set to null in database)
- If `nationalityId` is provided, it must be a valid country ID from `/locations/countries/flat`

**Valid Request Examples**:
```json
// Update all fields
{
  "fullName": "John Doe",
  "birthday": "1990-01-15",
  "gender": "MALE",
  "nationalityId": "cmissea270000w1johd3r67uo"
}

// Update only fullName (other fields unchanged)
{
  "fullName": "Jane Doe"
}

// Clear fullName using empty string
{
  "fullName": ""
}

// Clear multiple fields using null
{
  "fullName": null,
  "birthday": null,
  "gender": null,
  "nationalityId": null
}

// Mix of updates and clears
{
  "fullName": "John Doe",
  "birthday": "",
  "gender": "MALE",
  "nationalityId": null
}
```

**Success Response** (200 OK):
```json
{
  "message": "Profile updated successfully",
  "user": {
    "userId": "PL-USER-LK-7G92KX34",
    "fullName": "John Doe",
    "mobile": "771234567",
    "whatsappNumber": "772345678",
    "email": "john@example.com",
    "birthday": "1990-01-15T00:00:00.000Z",
    "gender": "MALE",
    "nationality": {
      "id": "cmissea270000w1johd3r67uo",
      "code": "LK",
      "name": "Sri Lanka",
      "flagEmoji": "🇱🇰"
    }
  }
}
```

**Success Response with cleared nationality** (200 OK):
```json
{
  "message": "Profile updated successfully",
  "user": {
    "userId": "PL-USER-LK-7G92KX34",
    "fullName": "John Doe",
    "mobile": "771234567",
    "whatsappNumber": null,
    "email": "john@example.com",
    "birthday": "1990-01-15T00:00:00.000Z",
    "gender": "MALE",
    "nationality": null
  }
}
```

**Error Responses**:
- `400 Bad Request`: Validation failed (e.g., fullName too short, invalid gender value)
- `401 Unauthorized`: Invalid or missing JWT token
- `404 Not Found`: Please enter a valid email or phone
- `404 Not Found`: Invalid nationality country ID

**How to Get Countries for Nationality Dropdown**:

To populate the nationality dropdown in your frontend:
```bash
# Get all countries with minimal fields (recommended for dropdowns)
GET /locations/countries/flat

# Returns:
{
  "success": true,
  "data": [
    {
      "id": "cmissea270000w1johd3r67uo",
      "code": "LK",
      "name": "Sri Lanka",
      "phoneCode": "+94",
      "flagEmoji": "🇱🇰"
    },
    {
      "id": "cmissg6pb0000w1pkkdi1emms",
      "code": "AF",
      "name": "Afghanistan",
      "phoneCode": "+93",
      "flagEmoji": "🇦🇫"
    },
    {
      "id": "cmissg6q10008w1pkgsuhhbhn",
      "code": "AU",
      "name": "Australia",
      "phoneCode": "+61",
      "flagEmoji": "🇦🇺"
    }
    // ... 197 countries total
  ],
  "count": 197
}
```

Then use the country `id` field (CUID format) as the `nationalityId` when updating user profile.

---

## Profile Picture

### 8c. Upload / Replace Profile Picture

**Endpoint**: `PATCH /user-personal-info/profile-picture`

**Description**: Upload a new profile picture or replace the existing one. Accepts JPEG, PNG, and WebP images up to 5MB. The file is uploaded to Cloudflare R2 and a permanent public URL is stored on the user's profile. If the user already has a profile picture that was uploaded via this endpoint (not a social provider URL), the old file is deleted from R2 automatically.

**Headers**:
```
Authorization: Bearer <JWT_TOKEN>
Content-Type: multipart/form-data
```

**Form Data**:
| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `file` | File | Yes | Image file — JPEG, PNG, or WebP, max 5MB |

**Success Response** (200 OK):
```json
{
  "profilePictureUrl": "https://cdn.portal.lk/Ecommerce/Public/Buyer/Profile/cluser123/a1b2c3d4-e5f6-7890-abcd-ef1234567890.jpg"
}
```

**Error Responses**:
| Status | Reason |
|--------|--------|
| `400` | No file provided |
| `400` | Invalid file type (only JPEG, PNG, WebP allowed) |
| `400` | File exceeds 5MB limit |
| `401` | Invalid or missing JWT token |

---

### 8d. Remove Profile Picture

**Endpoint**: `DELETE /user-personal-info/profile-picture`

**Description**: Removes the user's profile picture. If the current picture was uploaded via this API (not a social provider URL like Google/Facebook), the R2 object is deleted. Sets `profilePictureUrl` to `null` on the user profile.

**Headers**:
```
Authorization: Bearer <JWT_TOKEN>
```

**Success Response** (200 OK):
```json
{
  "message": "Profile picture removed"
}
```

**Response when no picture exists** (200 OK):
```json
{
  "message": "No profile picture to remove"
}
```

**Notes**:
- Profile pictures from Google/Facebook social login are **not** deleted from those providers — only the stored URL is cleared from our database.
- After removal, `GET /user-personal-info` will return `"profilePictureUrl": null`.

---

## WhatsApp Number Management

### 9. Send WhatsApp OTP
**Endpoint**: `POST /user-personal-info/whatsapp/send-otp`

**Description**: Send OTP to WhatsApp number for verification. Real SMS sent via Send.lk gateway.

**Headers**:
```
Authorization: Bearer <JWT_TOKEN>
```

**Request Body**:
```json
{
  "whatsappNumber": "772345678"
}
```

**Validation Rules**:
- **Must start with 7**: Sri Lankan mobile format
- **Exactly 9 digits**: No more, no less
- **No leading zero**: 0771234567 is invalid
- **Numbers only**: No spaces, dashes, or other characters

**Valid Examples**:
- ✅ `771234567` → Sends to `+94771234567`
- ✅ `701234567` → Sends to `+94701234567`
- ✅ `751234567` → Sends to `+94751234567`

**Invalid Examples**:
- ❌ `0771234567` → Starts with 0
- ❌ `94771234567` → Too many digits
- ❌ `77123456` → Too few digits
- ❌ `871234567` → Doesn't start with 7

**Success Response** (200 OK):
```json
{
  "message": "OTP sent successfully to your WhatsApp number",
  "whatsappNumber": "772345678",
  "expiresAt": "2025-11-20T18:05:00.000Z",
  "resendCooldown": 60
}
```

**SMS Message Format**:
```
Your verification code is: 123456. Valid for 5 minutes. Do not share this code with anyone. - Portal
```

**Error Responses**:
- `400 Bad Request`: Invalid WhatsApp number format or cooldown active
- `401 Unauthorized`: Invalid or missing JWT token
- `409 Conflict`: WhatsApp number already registered by another user

---

### 10. Verify WhatsApp OTP
**Endpoint**: `POST /user-personal-info/whatsapp/verify-otp`

**Description**: Verify WhatsApp OTP and add WhatsApp number to user profile.

**Headers**:
```
Authorization: Bearer <JWT_TOKEN>
```

**Request Body**:
```json
{
  "whatsappNumber": "772345678",
  "code": "123456"
}
```

**Validation Rules**:
- **OTP code**: Exactly 6 digits, numbers only
- **Not expired**: Must be within 5 minutes
- **Not used**: One-time use only
- **Matches sent code**: Must match the OTP sent to this number

**Success Response** (200 OK):
```json
{
  "message": "WhatsApp number verified and added successfully",
  "whatsappNumber": "772345678",
  "whatsappVerified": true
}
```

**What Happens**:
1. ✅ OTP validated and marked as verified
2. ✅ WhatsApp number added to user profile
3. ✅ `whatsappVerified` set to `true`
4. ✅ All OTPs for this number cleaned up

**Error Responses**:
- `400 Bad Request`: Invalid OTP code or expired OTP
- `401 Unauthorized`: Invalid or missing JWT token
- `409 Conflict`: WhatsApp number already registered by another user

---

### 11. Resend WhatsApp OTP
**Endpoint**: `POST /user-personal-info/whatsapp/resend-otp`

**Description**: Resend OTP to WhatsApp number. Has 60-second cooldown period.

**Headers**:
```
Authorization: Bearer <JWT_TOKEN>
```

**Request Body**:
```json
{
  "whatsappNumber": "772345678"
}
```

**Success Response** (200 OK):
```json
{
  "message": "OTP resent successfully to your WhatsApp number",
  "whatsappNumber": "772345678",
  "expiresAt": "2025-11-20T18:10:00.000Z",
  "resendCooldown": 60
}
```

**Error Responses**:
- `400 Bad Request`: Must wait X seconds before requesting new OTP
- `401 Unauthorized`: Invalid or missing JWT token
- `409 Conflict`: WhatsApp number already registered by another user

---

## Mobile Number Change Flow

This repository supports a secure, protected 3-step mobile change flow (via old-number verification), implemented under `/user-personal-info/mobile/change`.

All endpoints in this flow are protected — include `Authorization: Bearer <JWT_TOKEN>`.

A. Send OTP to current (old) mobile
- **Endpoint**: `POST /user-personal-info/mobile/change/send-old-otp`
- **Description**: Sends an OTP to the user's currently-registered mobile number to prove ownership before allowing a change.
- **Headers**:
```
Authorization: Bearer <JWT_TOKEN>
```
- **Request Body**: none
- **Success Response** (200 OK):
```json
{
  "message": "OTP sent to your current mobile number",
  "expiresAt": "2025-11-21T19:34:31.000Z",
  "resendCooldown": 60
}
```
- **Error Responses**:
  - `401 Unauthorized`: Invalid or missing JWT
  - `404 Not Found`: User or mobile not found
  - `429/400 Bad Request`: Cooldown active (must wait before requesting again)

Curl example:
```bash
curl -X POST http://localhost:3000/user-personal-info/mobile/change/send-old-otp \
  -H "Authorization: Bearer $JWT"
```

B. Verify OTP sent to current (old) mobile
- **Endpoint**: `POST /user-personal-info/mobile/change/verify-old`
- **Description**: Verifies the code sent to the old mobile. On success the server opens a short window (default 10 minutes) during which the user can request OTP to a new mobile number.
- **Headers**:
```
Authorization: Bearer <JWT_TOKEN>
```
- **Request Body**:
```json
{
  "code": "123456"
}
```
- **Validation Rules**:
  - `code`: required, 6-digit numeric string
- **Success Response** (200 OK):
```json
{
  "message": "Old mobile verified. You may now request OTP to new number.",
  "expiresAt": "2025-11-21T19:44:31.000Z"
}
```
- **Error Responses**:
  - `400 Bad Request`: Invalid or expired OTP
  - `401 Unauthorized`: Invalid or missing JWT
  - `404 Not Found`: Please enter a valid email or phone

Curl example:
```bash
curl -X POST http://localhost:3000/user-personal-info/mobile/change/verify-old \
  -H "Authorization: Bearer $JWT" \
  -H "Content-Type: application/json" \
  -d '{"code":"123456"}'
```

C. Request OTP to new mobile (after old verified)
- **Endpoint**: `POST /user-personal-info/mobile/change/send-new-otp`
- **Description**: Requests an OTP to be sent to the new mobile. Requires recent successful old-mobile verification (the `pendingMobileChangeExpiresAt` window must be active).
- **Headers**:
```
Authorization: Bearer <JWT_TOKEN>
```
- **Request Body**:
```json
{
  "newMobile": "772345678"
}
```
- **Validation Rules**:
  - `newMobile`: required; must match Sri Lankan mobile format (9 digits, starts with `7`). See signup validation.
  - New mobile must not belong to another user.
- **Success Response** (200 OK):
```json
{
  "message": "OTP sent to the new mobile number",
  "newMobile": "772345678",
  "expiresAt": "2025-11-21T19:44:31.000Z",
  "resendCooldown": 60
}
```
- **Error Responses**:
  - `400 Bad Request`: Invalid mobile format, cooldown active, old verification expired, new mobile already registered, or This is your current mobile number
  - `401 Unauthorized`: Invalid or missing JWT
  - `404 Not Found`: Please enter a valid email or phone

Curl example:
```bash
curl -X POST http://localhost:3000/user-personal-info/mobile/change/send-new-otp \
  -H "Authorization: Bearer $JWT" \
  -H "Content-Type: application/json" \
  -d '{"newMobile":"772345678"}'
```

D. Verify OTP sent to new mobile and finalize change
- **Endpoint**: `POST /user-personal-info/mobile/change/verify-new`
- **Description**: Verifies the OTP sent to the new mobile. On success, the server sets the user's `mobile` to the new number, marks `mobileVerified = true`, clears `pendingMobile` and `pendingMobileChangeExpiresAt`, and returns the updated user summary.
- **Headers**:
```
Authorization: Bearer <JWT_TOKEN>
```
- **Request Body**:
```json
{
  "code": "654321"
}
```
- **Validation Rules**:
  - `code`: required, 6-digit numeric string
- **Success Response** (200 OK):
```json
{
  "message": "Mobile number updated successfully",
  "user": {
    "userId": "PL-USER-LK-7G92KX34",
    "mobile": "772345678",
    "mobileVerified": true
  }
}
```
- **Error Responses**:
  - `400 Bad Request`: Invalid or expired OTP, no pending mobile change, or verification window expired
  - `401 Unauthorized`: Invalid or missing JWT
  - `404 Not Found`: Please enter a valid email or phone

Curl example:
```bash
curl -X POST http://localhost:3000/user-personal-info/mobile/change/verify-new \
  -H "Authorization: Bearer $JWT" \
  -H "Content-Type: application/json" \
  -d '{"code":"654321"}'
```

Notes and validation summary
- Mobile format: same as signup — 9 digits starting with `7` (Sri Lankan format). Example: `771234567`.
- New mobile must not be already registered by another user.
- Old mobile verification window: controlled by `MOBILE_CHANGE_WINDOW_MS` (default 10 minutes).

E. Email-based mobile change (alternative authorization)

- **Endpoint**: `POST /user-personal-info/mobile/change/send-email-otp`
- **Description**: Sends an OTP to the user's registered email address to prove ownership before allowing a mobile number change.
- **Headers**:
```
Authorization: Bearer <JWT_TOKEN>
```
- **Request Body**: none
- **Success Response** (200 OK):
```json
{
  "message": "OTP sent to your registered email address",
  "expiresAt": "2025-11-21T19:34:31.000Z",
  "resendCooldown": 60
}
```
- **Error Responses**:
  - `401 Unauthorized`: Invalid or missing JWT
  - `404 Not Found`: User or email not found
  - `429/400 Bad Request`: Cooldown active (must wait before requesting again)

Curl example:
```bash
curl -X POST http://localhost:3000/user-personal-info/mobile/change/send-email-otp \
  -H "Authorization: Bearer $JWT"
```

F. Verify OTP sent to email and allow new mobile

- **Endpoint**: `POST /user-personal-info/mobile/change/verify-email`
- **Description**: Verifies the code sent to the user's registered email. On success the server opens a short window (default 10 minutes) during which the user can request OTP to a new mobile number (same behavior as verifying the old mobile).
- **Headers**:
```
Authorization: Bearer <JWT_TOKEN>
```
- **Request Body**:
```json
{
  "code": "123456"
}
```
- **Validation Rules**:
  - `code`: required, 6-digit numeric string
- **Success Response** (200 OK):
```json
{
  "message": "Email verified. You may now request OTP to new number.",
  "expiresAt": "2025-11-21T19:44:31.000Z"
}
```
- **Error Responses**:
  - `400 Bad Request`: Invalid or expired OTP
  - `401 Unauthorized`: Invalid or missing JWT
  - `404 Not Found`: User or email not found

Curl example:
```bash
curl -X POST http://localhost:3000/user-personal-info/mobile/change/verify-email \
  -H "Authorization: Bearer $JWT" \
  -H "Content-Type: application/json" \
  -d '{"code":"123456"}'
```

G. Password-based mobile change (alternative authorization)

- **Endpoint**: `POST /user-personal-info/mobile/change/verify-password`
- **Description**: User provides their current account password. If valid, the server opens a short window (default 10 minutes) during which the user can request OTP to a new mobile number using the same `send-new-otp` endpoint.
- **Headers**:
```
Authorization: Bearer <JWT_TOKEN>
```
- **Request Body**:
```json
{
  "password": "MyP@ssw0rd123"
}
```
- **Validation Rules**:
  - `password`: required, non-empty string
- **Success Response** (200 OK):
```json
{
  "message": "Password verified. You may now request OTP to new number.",
  "expiresAt": "2025-11-21T19:44:31.000Z"
}
```
- **Error Responses**:
  - `400 Bad Request`: Invalid password or user has no password set
  - `401 Unauthorized`: Invalid or missing JWT
  - `404 Not Found`: Please enter a valid email or phone

Curl example:
```bash
curl -X POST http://localhost:3000/user-personal-info/mobile/change/verify-password \
  -H "Authorization: Bearer $JWT" \
  -H "Content-Type: application/json" \
  -d '{"password":"MyP@ssw0rd123"}'
```

Server-side implementation notes
- Uses `OtpService` for OTP creation, verification, and cleanup.
- Stores in-progress change using `pendingMobile` and `pendingMobileChangeExpiresAt` fields on the `User` model.


## WhatsApp Number Change Flow

This repository supports a secure, protected 3-step WhatsApp change flow implemented under `/user-personal-info/whatsapp/change`.

All endpoints in this flow are protected — include `Authorization: Bearer <JWT_TOKEN>`.

A. Send OTP to current (old) WhatsApp
- **Endpoint**: `POST /user-personal-info/whatsapp/change/send-old-otp`
- **Description**: Sends an OTP to the user's currently-registered WhatsApp number to prove ownership before allowing a change.
- **Headers**:
```
Authorization: Bearer <JWT_TOKEN>
```
- **Request Body**: none
- **Success Response** (200 OK):
```json
{
  "message": "OTP sent to your current WhatsApp number",
  "expiresAt": "2025-11-21T19:34:31.000Z",
  "resendCooldown": 60
}
```
- **Error Responses**:
  - `401 Unauthorized`: Invalid or missing JWT
  - `404 Not Found`: User or WhatsApp number not found
  - `429/400 Bad Request`: Cooldown active (must wait before requesting again)

Curl example:
```bash
curl -X POST http://localhost:3000/user-personal-info/whatsapp/change/send-old-otp \
  -H "Authorization: Bearer $JWT"
```

B. Verify OTP sent to current (old) WhatsApp
- **Endpoint**: `POST /user-personal-info/whatsapp/change/verify-old`
- **Description**: Verifies the code sent to the old WhatsApp. On success the server opens a short window (default 10 minutes) during which the user can request OTP to a new WhatsApp number.
- **Headers**:
```
Authorization: Bearer <JWT_TOKEN>
```
- **Request Body**:
```json
{
  "code": "123456"
}
```
- **Validation Rules**:
  - `code`: required, 6-digit numeric string
- **Success Response** (200 OK):
```json
{
  "message": "Old WhatsApp verified. You may now request OTP to new number.",
  "expiresAt": "2025-11-21T19:44:31.000Z"
}
```
- **Error Responses**:
  - `400 Bad Request`: Invalid or expired OTP
  - `401 Unauthorized`: Invalid or missing JWT
  - `404 Not Found`: Please enter a valid email or phone

Curl example:
```bash
curl -X POST http://localhost:3000/user-personal-info/whatsapp/change/verify-old \
  -H "Authorization: Bearer $JWT" \
  -H "Content-Type: application/json" \
  -d '{"code":"123456"}'
```

C. Request OTP to new WhatsApp (after old verified)
- **Endpoint**: `POST /user-personal-info/whatsapp/change/send-new-otp`
- **Description**: Requests an OTP to be sent to the new WhatsApp. Requires recent successful old-WhatsApp verification (the `pendingWhatsappChangeExpiresAt` window must be active).
- **Headers**:
```
Authorization: Bearer <JWT_TOKEN>
```
- **Request Body**:
```json
{
  "newMobile": "772345678"
}
```
- **Validation Rules**:
  - `newMobile`: required; must match Sri Lankan mobile format (9 digits, starts with `7`). See signup validation.
  - New WhatsApp must not belong to another user.
- **Success Response** (200 OK):
```json
{
  "message": "OTP sent to the new WhatsApp number",
  "newWhatsapp": "772345678",
  "expiresAt": "2025-11-21T19:44:31.000Z",
  "resendCooldown": 60
}
```
- **Error Responses**:
  - `400 Bad Request`: Invalid number format, cooldown active, old verification expired, new WhatsApp already registered, or This is your current WhatsApp number
  - `401 Unauthorized`: Invalid or missing JWT
  - `404 Not Found`: Please enter a valid email or phone

Curl example:
```bash
curl -X POST http://localhost:3000/user-personal-info/whatsapp/change/send-new-otp \
  -H "Authorization: Bearer $JWT" \
  -H "Content-Type: application/json" \
  -d '{"newMobile":"772345678"}'
```

D. Verify OTP sent to new WhatsApp and finalize change
- **Endpoint**: `POST /user-personal-info/whatsapp/change/verify-new`
- **Description**: Verifies the OTP sent to the new WhatsApp. On success, the server sets the user's `whatsappNumber` to the new number, marks `whatsappVerified = true`, clears `pendingWhatsapp` and `pendingWhatsappChangeExpiresAt`, and returns the updated user summary.
- **Headers**:
```
Authorization: Bearer <JWT_TOKEN>
```
- **Request Body**:
```json
{
  "code": "654321"
}
```
- **Validation Rules**:
  - `code`: required, 6-digit numeric string
- **Success Response** (200 OK):
```json
{
  "message": "WhatsApp number updated successfully",
  "user": {
    "userId": "PL-USER-LK-7G92KX34",
    "whatsappNumber": "772345678",
    "whatsappVerified": true
  }
}
```
- **Error Responses**:
  - `400 Bad Request`: Invalid or expired OTP, no pending WhatsApp change, or verification window expired
  - `401 Unauthorized`: Invalid or missing JWT
  - `404 Not Found`: Please enter a valid email or phone

Curl example:
```bash
curl -X POST http://localhost:3000/user-personal-info/whatsapp/change/verify-new \
  -H "Authorization: Bearer $JWT" \
  -H "Content-Type: application/json" \
  -d '{"code":"654321"}'
```

Notes and validation summary
- WhatsApp number format: same as signup — 9 digits starting with `7` (Sri Lankan format). Example: `771234567`.
- New WhatsApp must not be already registered by another user.
- Old WhatsApp verification window: controlled by `MOBILE_CHANGE_WINDOW_MS` (default 10 minutes).

Server-side implementation notes
- Uses `OtpService` for OTP creation, verification, and cleanup.
- Stores in-progress change using `pendingWhatsapp` and `pendingWhatsappChangeExpiresAt` fields on the `User` model.

E. Email-based WhatsApp change (alternative authorization)

- **Endpoint**: `POST /user-personal-info/whatsapp/change/send-email-otp`
- **Description**: Sends an OTP to the user's registered email address to prove ownership before allowing a WhatsApp number change.
- **Headers**:
```
Authorization: Bearer <JWT_TOKEN>
```
- **Request Body**: none
- **Success Response** (200 OK):
```json
{
  "message": "OTP sent to your registered email address",
  "expiresAt": "2025-11-21T19:34:31.000Z",
  "resendCooldown": 60
}
```
- **Error Responses**:
  - `401 Unauthorized`: Invalid or missing JWT
  - `404 Not Found`: User or email not found
  - `429/400 Bad Request`: Cooldown active (must wait before requesting again)

Curl example:
```bash
curl -X POST http://localhost:3000/user-personal-info/whatsapp/change/send-email-otp \
  -H "Authorization: Bearer $JWT"
```

F. Verify OTP sent to email and allow new WhatsApp

- **Endpoint**: `POST /user-personal-info/whatsapp/change/verify-email`
- **Description**: Verifies the code sent to the user's registered email. On success the server opens a short window (default 10 minutes) during which the user can request OTP to a new WhatsApp number (same behavior as verifying the old WhatsApp).
- **Headers**:
```
Authorization: Bearer <JWT_TOKEN>
```
- **Request Body**:
```json
{
  "code": "123456"
}
```
- **Validation Rules**:
  - `code`: required, 6-digit numeric string
- **Success Response** (200 OK):
```json
{
  "message": "Email verified. You may now request OTP to new WhatsApp number.",
  "expiresAt": "2025-11-21T19:44:31.000Z"
}
```
- **Error Responses**:
  - `400 Bad Request`: Invalid or expired OTP
  - `401 Unauthorized`: Invalid or missing JWT
  - `404 Not Found`: User or email not found

Curl example:
```bash
curl -X POST http://localhost:3000/user-personal-info/whatsapp/change/verify-email \
  -H "Authorization: Bearer $JWT" \
  -H "Content-Type: application/json" \
  -d '{"code":"123456"}'
```

G. Password-based WhatsApp change (alternative authorization)

- **Endpoint**: `POST /user-personal-info/whatsapp/change/verify-password`
- **Description**: User provides their current account password. If valid, the server opens a short window (default 10 minutes) during which the user can request OTP to a new WhatsApp number using the same `send-new-otp` endpoint.
- **Headers**:
```
Authorization: Bearer <JWT_TOKEN>
```
- **Request Body**:
```json
{
  "password": "MyP@ssw0rd123"
}
```
- **Validation Rules**:
  - `password`: required, non-empty string
- **Success Response** (200 OK):
```json
{
  "message": "Password verified. You may now request OTP to new WhatsApp number.",
  "expiresAt": "2025-11-21T19:44:31.000Z"
}
```
- **Error Responses**:
  - `400 Bad Request`: Invalid password or user has no password set
  - `401 Unauthorized`: Invalid or missing JWT
  - `404 Not Found`: Please enter a valid email or phone

Curl example:
```bash
curl -X POST http://localhost:3000/user-personal-info/whatsapp/change/verify-password \
  -H "Authorization: Bearer $JWT" \
  -H "Content-Type: application/json" \
  -d '{"password":"MyP@ssw0rd123"}'
```


## Email Address Management

### 12. Send Email OTP
**Endpoint**: `POST /user-personal-info/email/send-otp`

**Description**: Send a verification OTP to the provided email address so the user can verify ownership.

**Headers**:
```
Authorization: Bearer <JWT_TOKEN>
```

**Request Body**:
```json
{
  "email": "john@example.com"
}
```

**Success Response** (200 OK):
```json
{
  "message": "OTP sent successfully to your email address",
  "email": "john@example.com",
  "expiresAt": "2025-11-20T18:05:00.000Z",
  "resendCooldown": 60
}
```

**Error Responses**:
- `400 Bad Request`: Invalid email format or cooldown active
- `401 Unauthorized`: Invalid or missing JWT token
- `409 Conflict`: Email already registered by another user

---

### 13. Verify Email OTP
**Endpoint**: `POST /user-personal-info/email/verify-otp`

**Description**: Verify the OTP sent to the user's email and associate the email to the user's profile.

**Headers**:
```
Authorization: Bearer <JWT_TOKEN>
```

**Request Body**:
```json
{
  "email": "john@example.com",
  "code": "123456"
}
```

**Validation Rules**:
- OTP code must be 6 digits
- OTP must not be expired (5 minutes)

**Success Response** (200 OK):
```json
{
  "message": "Email address verified and added successfully",
  "email": "john@example.com",
  "emailVerified": true
}
```

**Error Responses**:
- `400 Bad Request`: Invalid or expired OTP
- `401 Unauthorized`: Invalid or missing JWT token
- `409 Conflict`: Email already registered by another user

---

### 14. Resend Email OTP
**Endpoint**: `POST /user-personal-info/email/resend-otp`

**Description**: Resend the email OTP. Has a 60-second cooldown.

**Headers**:
```
Authorization: Bearer <JWT_TOKEN>
```

**Request Body**:
```json
{
  "email": "john@example.com"
}
```

## Email Change Flow

This repository supports a secure, protected 3-step email change flow implemented under `/user-personal-info/email/change`.

All endpoints in this flow are protected — include `Authorization: Bearer <JWT_TOKEN>`.

A. Send OTP to current (old) email
- **Endpoint**: `POST /user-personal-info/email/change/send-old-otp`
- **Description**: Sends an OTP to the user's currently-registered email address to prove ownership before allowing a change.
- **Headers**:
```
Authorization: Bearer <JWT_TOKEN>
```
- **Request Body**: none
- **Success Response** (200 OK):
```json
{
  "message": "OTP sent to your current email address",
  "expiresAt": "2025-11-21T19:34:31.000Z",
  "resendCooldown": 60
}
```
- **Error Responses**:
  - `401 Unauthorized`: Invalid or missing JWT
  - `404 Not Found`: User or email not found
  - `429/400 Bad Request`: Cooldown active (must wait before requesting again)

Curl example:
```bash
curl -X POST http://localhost:3000/user-personal-info/email/change/send-old-otp \
  -H "Authorization: Bearer $JWT"
```

B. Verify OTP sent to current (old) email
- **Endpoint**: `POST /user-personal-info/email/change/verify-old`
- **Description**: Verifies the code sent to the old email. On success the server opens a short window (default 10 minutes) during which the user can request OTP to a new email address.
- **Headers**:
```
Authorization: Bearer <JWT_TOKEN>
```
- **Request Body**:
```json
{
  "code": "123456"
}
```
- **Validation Rules**:
  - `code`: required, 6-digit numeric string
- **Success Response** (200 OK):
```json
{
  "message": "Old email verified. You may now request OTP to new email.",
  "expiresAt": "2025-11-21T19:44:31.000Z"
}
```
- **Error Responses**:
  - `400 Bad Request`: Invalid or expired OTP
  - `401 Unauthorized`: Invalid or missing JWT
  - `404 Not Found`: User or email not found

Curl example:
```bash
curl -X POST http://localhost:3000/user-personal-info/email/change/verify-old \
  -H "Authorization: Bearer $JWT" \
  -H "Content-Type: application/json" \
  -d '{"code":"123456"}'
```

C. Request OTP to new email (after authorization)
- **Endpoint**: `POST /user-personal-info/email/change/send-new-otp`
- **Description**: Requests an OTP to be sent to the new email. Requires recent successful authorization (the `pendingEmailChangeExpiresAt` window must be active).
- **Headers**:
```
Authorization: Bearer <JWT_TOKEN>
```
- **Request Body**:
```json
{
  "newEmail": "new@example.com"
}
```
- **Validation Rules**:
  - `newEmail`: required; must be a valid email
  - New email must not belong to another user
  - New email must not equal the current email
- **Success Response** (200 OK):
```json
{
  "message": "OTP sent to the new email address",
  "newEmail": "new@example.com",
  "expiresAt": "2025-11-21T19:44:31.000Z",
  "resendCooldown": 60
}
```
- **Error Responses**:
  - `400 Bad Request`: Invalid email format, authorization expired, new email already registered, or This is your current email
  - `401 Unauthorized`: Invalid or missing JWT
  - `404 Not Found`: Please enter a valid email or phone

Curl example:
```bash
curl -X POST http://localhost:3000/user-personal-info/email/change/send-new-otp \
  -H "Authorization: Bearer $JWT" \
  -H "Content-Type: application/json" \
  -d '{"newEmail":"new@example.com"}'
```

D. Verify OTP sent to new email and finalize change
- **Endpoint**: `POST /user-personal-info/email/change/verify-new`
- **Description**: Verifies the OTP sent to the new email. On success, the server sets the user's `email` to the new address, marks `emailVerified = true`, clears `pendingEmail` and `pendingEmailChangeExpiresAt`, and returns the updated user summary.
- **Headers**:
```
Authorization: Bearer <JWT_TOKEN>
```
- **Request Body**:
```json
{
  "code": "654321"
}
```
- **Validation Rules**:
  - `code`: required, 6-digit numeric string
- **Success Response** (200 OK):
```json
{
  "message": "Email updated successfully",
  "user": {
    "userId": "PL-USER-LK-7G92KX34",
    "email": "new@example.com",
    "emailVerified": true
  }
}
```
- **Error Responses**:
  - `400 Bad Request`: Invalid or expired OTP, no pending email change, or verification window expired
  - `401 Unauthorized`: Invalid or missing JWT
  - `404 Not Found`: Please enter a valid email or phone

Curl example:
```bash
curl -X POST http://localhost:3000/user-personal-info/email/change/verify-new \
  -H "Authorization: Bearer $JWT" \
  -H "Content-Type: application/json" \
  -d '{"code":"654321"}'
```

E. Alternative: Verify via current mobile (OTP to current mobile)
- **Endpoint**: `POST /user-personal-info/email/change/send-mobile-otp`
- **Description**: Sends an OTP to the user's currently-registered mobile number to authorize the email change instead of using the old email.
- **Headers**:
```
Authorization: Bearer <JWT_TOKEN>
```
- **Request Body**: none
- **Success Response** (200 OK):
```json
{
  "message": "OTP sent to your registered mobile number",
  "expiresAt": "2025-11-21T19:34:31.000Z",
  "resendCooldown": 60
}
```
- **Error Responses**:
  - `401 Unauthorized`: Invalid or missing JWT
  - `404 Not Found`: User or mobile not found
  - `429/400 Bad Request`: Cooldown active (must wait before requesting again)

Curl example:
```bash
curl -X POST http://localhost:3000/user-personal-info/email/change/send-mobile-otp \
  -H "Authorization: Bearer $JWT"
```

F. Verify OTP sent to mobile and allow new email
- **Endpoint**: `POST /user-personal-info/email/change/verify-mobile`
- **Description**: Verify the OTP sent to the current mobile. On success this opens the same authorization window (default 10 minutes) to request an OTP to the new email.
- **Headers**:
```
Authorization: Bearer <JWT_TOKEN>
```
- **Request Body**:
```json
{
  "code": "123456"
}
```
- **Success Response** (200 OK):
```json
{
  "message": "Mobile verified. You may now request OTP to new email.",
  "expiresAt": "2025-11-21T19:44:31.000Z"
}
```
- **Error Responses**:
  - `400 Bad Request`: Invalid or expired OTP
  - `401 Unauthorized`: Invalid or missing JWT
  - `404 Not Found`: User or mobile not found

Curl example:
```bash
curl -X POST http://localhost:3000/user-personal-info/email/change/verify-mobile \
  -H "Authorization: Bearer $JWT" \
  -H "Content-Type: application/json" \
  -d '{"code":"123456"}'
```

G. Alternative: Verify via password
- **Endpoint**: `POST /user-personal-info/email/change/verify-password`
- **Description**: Verify the user's current account password. On success this opens the authorization window (default 10 minutes) to request OTP to the new email.
- **Headers**:
```
Authorization: Bearer <JWT_TOKEN>
```
- **Request Body**:
```json
{
  "password": "MyP@ssw0rd123"
}
```
- **Success Response** (200 OK):
```json
{
  "message": "Password verified. You may now request OTP to new email.",
  "expiresAt": "2025-11-21T19:44:31.000Z"
}
```
- **Error Responses**:
  - `400 Bad Request`: Invalid password or user has no password set
  - `401 Unauthorized`: Invalid or missing JWT
  - `404 Not Found`: Please enter a valid email or phone

Curl example:
```bash
curl -X POST http://localhost:3000/user-personal-info/email/change/verify-password \
  -H "Authorization: Bearer $JWT" \
  -H "Content-Type: application/json" \
  -d '{"password":"MyP@ssw0rd123"}'
```

Notes and validation summary
- Email format: standard email validation (RFC-like). Example: `user@example.com`.
- New email must not be already registered by another user.
- Authorization window: controlled by `MOBILE_CHANGE_WINDOW_MS` (default 10 minutes).

Server-side implementation notes
- Uses `EmailVerificationService` and `OtpService` for OTP creation, verification, and cleanup.
- Stores in-progress change using `pendingEmail` and `pendingEmailChangeExpiresAt` fields on the `User` model.

## Complete User Journey
```json
{
  "message": "OTP resent successfully to your email address",
  "email": "john@example.com",
  "expiresAt": "2025-11-20T18:10:00.000Z",
  "resendCooldown": 60
}
```

**Error Responses**:
- `400 Bad Request`: Must wait X seconds before requesting new OTP
- `401 Unauthorized`: Invalid or missing JWT token
- `409 Conflict`: Email already registered by another user

---

## Complete User Journey

### New User Registration + Profile Setup

**Step 1: Register with Mobile Number**
```
POST /auth/signup/mobile
{
  "mobile": "771234567",
  "termsAccepted": true
}
```

**Step 2: Verify Mobile OTP**
```
POST /auth/signup/verify-otp
{
  "mobile": "771234567",
  "code": "123456"
}
```

**Step 3: Set Password**
```
POST /auth/signup/set-password
{
  "mobile": "771234567",
  "password": "MyP@ssw0rd123",
  "confirmPassword": "MyP@ssw0rd123"
}
→ Receive JWT Token
```

**Step 4: Update Full Name**
```
PUT /user-personal-info/full-name
Authorization: Bearer <JWT_TOKEN>
{
  "fullName": "John Doe"
}
```

**Step 5: Add WhatsApp Number**
```
POST /user-personal-info/whatsapp/send-otp
Authorization: Bearer <JWT_TOKEN>
{
  "whatsappNumber": "772345678"
}
→ Check phone for OTP
```

**Step 6: Verify WhatsApp OTP**
```
POST /user-personal-info/whatsapp/verify-otp
Authorization: Bearer <JWT_TOKEN>
{
  "whatsappNumber": "772345678",
  "code": "654321"
}
```

**Step 7: View Complete Profile**
```
GET /user-personal-info
Authorization: Bearer <JWT_TOKEN>
→ See all profile details with 60% completeness
```

---

## API Endpoints Summary

### Authentication Endpoints
| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| POST | `/auth/signup/mobile` | Initiate signup with mobile | No |
| POST | `/auth/signup/verify-otp` | Verify mobile OTP | No |
| POST | `/auth/signup/set-password` | Set password & complete registration | No |
| POST | `/auth/signup/resend-otp` | Resend mobile OTP | No |
| POST | `/auth/login` | Login with email or mobile + password | No |
| POST | `/auth/login/get-code` | Request OTP for login (email or mobile) | No |
| POST | `/auth/login/verify-code` | Verify login OTP and issue JWT | No |
| POST | `/auth/login/resend-code` | Resend login OTP | No |
| POST | `/auth/forgot-password/request` | Request password reset OTP | No |
| POST | `/auth/forgot-password/verify-otp` | Verify password reset OTP | No |
| POST | `/auth/forgot-password/reset` | Reset password with new password | No |
| POST | `/auth/forgot-password/resend-otp` | Resend password reset OTP | No |
| GET | `/auth/profile` | Get auth profile | Yes |
| GET | `/auth/sms-status` | Check SMS service status | No |

### User Account Security Endpoints
| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| POST | `/user-account-security/change-password/send-email-otp` | Send OTP to email for password change | Yes |
| POST | `/user-account-security/change-password/send-mobile-otp` | Send OTP to mobile for password change | Yes |
| POST | `/user-account-security/change-password/verify-email-otp` | Verify email OTP for password change | Yes |
| POST | `/user-account-security/change-password/verify-mobile-otp` | Verify mobile OTP for password change | Yes |
| POST | `/user-account-security/change-password` | Change password after OTP verification | Yes |

### User Profile Endpoints
| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| GET | `/user-personal-info` | Get complete profile | Yes |
| GET | `/user-personal-info/summary` | Get profile summary | Yes |
| PUT | `/user-personal-info/full-name` | Update full name | Yes |
| POST | `/user-personal-info/email/send-otp` | Send email verification OTP | Yes |
| POST | `/user-personal-info/email/verify-otp` | Verify email OTP | Yes |
| POST | `/user-personal-info/email/resend-otp` | Resend email OTP | Yes |
| POST | `/user-personal-info/mobile/change/send-old-otp` | Send OTP to current mobile to authorize change | Yes |
| POST | `/user-personal-info/mobile/change/verify-old` | Verify OTP sent to current mobile to allow change | Yes |
| POST | `/user-personal-info/mobile/change/send-new-otp` | Send OTP to new mobile after old verified | Yes |
| POST | `/user-personal-info/mobile/change/verify-new` | Verify OTP sent to new mobile and finalize change | Yes |
| POST | `/user-personal-info/mobile/change/send-email-otp` | Send OTP to registered email to authorize mobile change | Yes |
| POST | `/user-personal-info/mobile/change/verify-email` | Verify OTP sent to registered email and allow change | Yes |
| POST | `/user-personal-info/mobile/change/verify-password` | Verify account password and allow mobile change | Yes |

| POST | `/user-personal-info/email/change/send-old-otp` | Send OTP to current email to authorize email change | Yes |
| POST | `/user-personal-info/email/change/verify-old` | Verify OTP sent to current email to allow change | Yes |
| POST | `/user-personal-info/email/change/send-mobile-otp` | Send OTP to current mobile to authorize email change | Yes |
| POST | `/user-personal-info/email/change/verify-mobile` | Verify OTP sent to current mobile and allow email change | Yes |
| POST | `/user-personal-info/email/change/verify-password` | Verify account password and allow email change | Yes |
| POST | `/user-personal-info/email/change/send-new-otp` | Send OTP to new email after authorization | Yes |
| POST | `/user-personal-info/email/change/verify-new` | Verify OTP sent to new email and finalize change | Yes |

| POST | `/user-personal-info/whatsapp/change/send-old-otp` | Send OTP to current WhatsApp to authorize change | Yes |
| POST | `/user-personal-info/whatsapp/change/verify-old` | Verify OTP sent to current WhatsApp to allow change | Yes |
| POST | `/user-personal-info/whatsapp/change/send-new-otp` | Send OTP to new WhatsApp after old verified | Yes |
| POST | `/user-personal-info/whatsapp/change/verify-new` | Verify OTP sent to new WhatsApp and finalize change | Yes |
| POST | `/user-personal-info/whatsapp/change/send-email-otp` | Send OTP to registered email to authorize WhatsApp change | Yes |
| POST | `/user-personal-info/whatsapp/change/verify-email` | Verify OTP sent to registered email and allow WhatsApp change | Yes |
| POST | `/user-personal-info/whatsapp/change/verify-password` | Verify account password and allow WhatsApp change | Yes |

### WhatsApp Management Endpoints
| Method | Endpoint | Description | Auth Required |
|--------|----------|-------------|---------------|
| POST | `/user-personal-info/whatsapp/send-otp` | Send WhatsApp OTP | Yes |
| POST | `/user-personal-info/whatsapp/verify-otp` | Verify WhatsApp OTP | Yes |
| POST | `/user-personal-info/whatsapp/resend-otp` | Resend WhatsApp OTP | Yes |

---

## Security Features

### Password Security
- Bcrypt hashing with salt (10 rounds)
- Strong password requirements
- Password confirmation required

### OTP Security
- 6-digit random codes
- 5-minute expiration
- One-time use
- 60-second resend cooldown
- Automatic cleanup after use
- **Purpose-based verification**: Each OTP is tied to a specific purpose (SIGNUP, LOGIN, PASSWORD_RESET, etc.) and cannot be reused for a different purpose. This prevents OTP reuse attacks across different flows.

### WhatsApp Security
- Unique WhatsApp number per user
- Real-time duplicate checking
- OTP verification required
- SMS delivery via Send.lk gateway

### JWT Security
- 7-day token expiration
- Secure secret key
- Bearer token authentication
- User status validation

---

## Cost Considerations

### SMS Costs (Send.lk)
- **Mobile OTP (Signup)**: ~LKR 0.50 per SMS
- **WhatsApp OTP**: ~LKR 0.50 per SMS
- **Total per complete user**: ~LKR 1.00

### Cost Optimization
- ✅ 60-second resend cooldown prevents abuse
- ✅ OTP cleanup after verification
- ✅ No welcome SMS (cost saving)
- ✅ Single OTP per verification

---

## Error Codes Reference

| Status Code | Description | Common Causes |
|-------------|-------------|---------------|
| 200 | OK | Successful request |
| 201 | Created | User registered successfully |
| 400 | Bad Request | Validation failed, invalid input |
| 401 | Unauthorized | Invalid or missing JWT token |
| 404 | Not Found | User or resource not found |
| 409 | Conflict | Duplicate mobile/WhatsApp number |

---

## Testing with Postman

### Setup
1. Import endpoints from this documentation
2. Set base URL: `http://localhost:3000`
3. Create environment variable for JWT token

### Test Flow
1. **Register User** → Get JWT token
2. **Update Profile** → Add full name
3. **Add WhatsApp** → Send OTP, verify, check profile
4. **View Profile** → See completeness increase

---

## Production Checklist

Before deploying:
- [ ] Update `JWT_SECRET` to strong random string
- [ ] Configure production database URL
- [ ] Set `NODE_ENV=production`
- [ ] Verify SMS gateway credentials
- [ ] Test all endpoints with real data
- [ ] Set up monitoring and logging
- [ ] Configure CORS for frontend domain
- [ ] Enable HTTPS/SSL
- [ ] Set up database backups
- [ ] Configure rate limiting

---

**API Version**: 1.2.0  
**Last Updated**: December 3, 2025  
**Server**: http://localhost:3000  
**Status**: ✅ Production Ready

---

## Changelog

### v1.2.0 (December 3, 2025)
- **Master Data**: Added Categories API for hierarchical product categories
  - Support for multi-level category hierarchy (Level 1 → 2 → 3 → 4+)
  - 12 top-level categories with 91 Level 2 and 35 Level 3 subcategories
  - Endpoints for getting categories by level, parent, slug, and full tree
  - Search and breadcrumb navigation support

### v1.1.0 (December 1, 2025)
- **Security Enhancement**: Added OTP purpose tracking across all OTP flows
  - Each OTP is now tied to a specific purpose (SIGNUP, LOGIN, PASSWORD_RESET, EMAIL_VERIFY, EMAIL_CHANGE, MOBILE_CHANGE, WHATSAPP_CHANGE, PASSWORD_CHANGE)
  - OTPs cannot be reused across different purposes (e.g., a SIGNUP OTP cannot be used for LOGIN)
  - Database index added for efficient purpose-based lookups
- Added resend OTP endpoint for forgot password flow (`POST /auth/forgot-password/resend-otp`)

### v1.0.0 (November 20, 2025)
- Initial release with complete authentication and profile management APIs

---

## Categories API (Master Data)

The Categories API provides hierarchical product category data for e-commerce applications. Categories support multiple levels (Level 1 → Level 2 → Level 3 → Level 4, etc.) with parent-child relationships.

### Category Model
```prisma
model Category {
  id          String     @id @default(cuid())
  name        String     // Category name (e.g., "Electronic Devices")
  slug        String     @unique // URL-friendly name (e.g., "electronic-devices")
  description String?    // Optional description
  level       Int        // 1, 2, 3, 4 etc.
  sortOrder   Int        @default(0)
  isActive    Boolean    @default(true)
  iconUrl     String?    // Icon/image URL
  parentId    String?    // Parent category ID
  parent      Category?  @relation("CategoryHierarchy")
  children    Category[] @relation("CategoryHierarchy")
}
```

### Level 1 Categories (12 total)
| # | Category | Slug |
|---|----------|------|
| 1 | Electronic Devices | `electronic-devices` |
| 2 | Electronic Accessories | `electronic-accessories` |
| 3 | Fashion | `fashion` |
| 4 | Food & Groceries | `food-groceries` |
| 5 | Health & Beauty | `health-beauty` |
| 6 | Baby & Kids | `baby-kids` |
| 7 | Appliances | `appliances` |
| 8 | Home & Kitchen | `home-kitchen` |
| 9 | Sports & Outdoor | `sports-outdoor` |
| 10 | Toys & Games | `toys-games` |
| 11 | Stationery & Digital Goods | `stationery-digital-goods` |
| 12 | Automotive | `automotive` |

---

### Get All Level 1 Categories
**Endpoint**: `GET /categories`

**Description**: Get all top-level (Level 1) categories.

**Success Response** (200 OK):
```json
{
  "message": "Level 1 categories retrieved successfully",
  "count": 12,
  "categories": [
    {
      "id": "clxyz123...",
      "name": "Electronic Devices",
      "slug": "electronic-devices",
      "level": 1,
      "sortOrder": 1,
      "isActive": true,
      "parentId": null
    },
    ...
  ]
}
```

Curl example:
```bash
curl http://localhost:3000/categories
```

---

### Get Categories by Level
**Endpoint**: `GET /categories/level/:level`

**Description**: Get all categories at a specific level (1, 2, 3, etc.).

**Path Parameters**:
- `level`: Level number (1-10)

**Success Response** (200 OK):
```json
{
  "message": "Level 2 categories retrieved successfully",
  "level": 2,
  "count": 91,
  "categories": [...]
}
```

Curl example:
```bash
curl http://localhost:3000/categories/level/2
```

---

### Get Subcategories by Parent ID
**Endpoint**: `GET /categories/:id/children`

**Description**: Get all child categories of a specific parent category.

**Path Parameters**:
- `id`: Parent category ID

**Success Response** (200 OK):
```json
{
  "message": "Subcategories retrieved successfully",
  "parentId": "clxyz123...",
  "count": 7,
  "children": [
    {
      "id": "clxyz456...",
      "name": "Mobiles & Tablets",
      "slug": "electronic-devices-mobiles-tablets",
      "level": 2,
      "parentId": "clxyz123..."
    },
    ...
  ]
}
```

Curl example:
```bash
curl http://localhost:3000/categories/clxyz123.../children
```

---

### Get Subcategories by Parent Slug
**Endpoint**: `GET /categories/slug/:slug/children`

**Description**: Get all child categories of a category using its slug.

**Path Parameters**:
- `slug`: Parent category slug (e.g., `electronic-devices`)

**Success Response** (200 OK):
```json
{
  "message": "Subcategories retrieved successfully",
  "parentSlug": "electronic-devices",
  "count": 7,
  "children": [
    {
      "id": "clxyz456...",
      "name": "Mobiles & Tablets",
      "slug": "electronic-devices-mobiles-tablets",
      "level": 2
    },
    ...
  ]
}
```

Curl example:
```bash
curl http://localhost:3000/categories/slug/electronic-devices/children
```

---

### Get Category by Slug
**Endpoint**: `GET /categories/slug/:slug`

**Description**: Get a single category by its slug, including its immediate children.

**Path Parameters**:
- `slug`: Category slug

**Success Response** (200 OK):
```json
{
  "message": "Category retrieved successfully",
  "category": {
    "id": "clxyz123...",
    "name": "Electronic Devices",
    "slug": "electronic-devices",
    "level": 1,
    "parent": null,
    "children": [
      {
        "id": "clxyz456...",
        "name": "Mobiles & Tablets",
        "slug": "electronic-devices-mobiles-tablets"
      },
      ...
    ]
  }
}
```

Curl example:
```bash
curl http://localhost:3000/categories/slug/electronic-devices
```

---

### Get Category by ID
**Endpoint**: `GET /categories/:id`

**Description**: Get a single category by its ID, including its immediate children and parent.

**Path Parameters**:
- `id`: Category ID

**Success Response** (200 OK):
```json
{
  "message": "Category retrieved successfully",
  "category": {
    "id": "clxyz123...",
    "name": "Electronic Devices",
    "slug": "electronic-devices",
    "level": 1,
    "parent": null,
    "children": [...]
  }
}
```

Curl example:
```bash
curl http://localhost:3000/categories/clxyz123...
```

---

### Get Full Category Tree
**Endpoint**: `GET /categories/tree`

**Description**: Get the complete category hierarchy with all levels nested.

**Success Response** (200 OK):
```json
{
  "message": "Category tree retrieved successfully",
  "tree": [
    {
      "id": "clxyz123...",
      "name": "Electronic Devices",
      "slug": "electronic-devices",
      "level": 1,
      "children": [
        {
          "name": "Mobiles & Tablets",
          "level": 2,
          "children": [
            { "name": "Smart Phones", "level": 3, "children": [] },
            { "name": "Feature Phones", "level": 3, "children": [] },
            { "name": "Tablets", "level": 3, "children": [] }
          ]
        },
        ...
      ]
    },
    ...
  ]
}
```

Curl example:
```bash
curl http://localhost:3000/categories/tree
```

---

### Get Category Breadcrumb
**Endpoint**: `GET /categories/:id/breadcrumb`

**Description**: Get the breadcrumb path from root to the specified category.

**Path Parameters**:
- `id`: Category ID

**Success Response** (200 OK):
```json
{
  "message": "Breadcrumb retrieved successfully",
  "id": "clxyz789...",
  "breadcrumb": [
    { "id": "clxyz123...", "name": "Electronic Devices", "slug": "electronic-devices", "level": 1 },
    { "id": "clxyz456...", "name": "Mobiles & Tablets", "slug": "electronic-devices-mobiles-tablets", "level": 2 },
    { "id": "clxyz789...", "name": "Smart Phones", "slug": "electronic-devices-mobiles-tablets-smart-phones", "level": 3 }
  ]
}
```

Curl example:
```bash
curl http://localhost:3000/categories/clxyz789.../breadcrumb
```

---

### Get Breadcrumb by Slug
**Endpoint**: `GET /categories/slug/:slug/breadcrumb`

**Description**: Get the breadcrumb path using category slug.

**Path Parameters**:
- `slug`: Category slug

**Success Response** (200 OK):
```json
{
  "message": "Breadcrumb retrieved successfully",
  "slug": "electronic-devices-mobiles-tablets-smart-phones",
  "breadcrumb": [
    { "name": "Electronic Devices", "level": 1 },
    { "name": "Mobiles & Tablets", "level": 2 },
    { "name": "Smart Phones", "level": 3 }
  ]
}
```

Curl example:
```bash
curl http://localhost:3000/categories/slug/electronic-devices-mobiles-tablets-smart-phones/breadcrumb
```

---

### Search Categories
**Endpoint**: `GET /categories/search?q=query`

**Description**: Search categories by name (case-insensitive).

**Query Parameters**:
- `q`: Search query (minimum 2 characters)

**Success Response** (200 OK):
```json
{
  "message": "Search results",
  "query": "phone",
  "count": 3,
  "categories": [
    { "name": "Smart Phones", "level": 3, "slug": "electronic-devices-mobiles-tablets-smart-phones" },
    { "name": "Feature Phones", "level": 3, "slug": "electronic-devices-mobiles-tablets-feature-phones" },
    { "name": "Headphones & Earbuds", "level": 3, "slug": "electronic-devices-audio-devices-headphones-earbuds" }
  ]
}
```

Curl example:
```bash
curl "http://localhost:3000/categories/search?q=phone"
```

---

### Get All Categories (Flat List)
**Endpoint**: `GET /categories/all`

**Description**: Get all active categories as a flat list. Accepts an optional `?q=` query param for family-aware search.

**Query Parameters**:
| Param | Type | Required | Description |
|-------|------|----------|-------------|
| `q` | string | No | Search term — case-insensitive substring match on category name |

**How search works (`?q=`)**:
The search is **family-aware** — it finds every category whose name contains the search term (at any level), then automatically expands the result to include the full family:
- **Ancestors**: all parent categories up to level 1
- **Descendants**: all child/grandchild categories down to level 3

This means even categories whose names don't contain the search word are included if they belong to a matching family.

**Examples**:
- `?q=woman` and "Women's Fashion" is level 1 → returns that L1 + all its L2 children + all their L3 children
- `?q=woman` and "Women's Clothing" is level 2 → returns its L1 parent + that L2 + all its L3 children
- `?q=flip+flop` and "Flip Flops" is level 3 → returns its L2 parent + its L1 grandparent + that L3 match
- If multiple categories at different levels match, all their families are merged with no duplicates

**Without `?q=`**: returns all categories unchanged (same behavior as before).

**Success Response** (200 OK):
```json
{
  "message": "All categories retrieved successfully",
  "count": 138,
  "categories": [...]
}
```

Curl examples:
```bash
# All categories
curl http://localhost:3000/categories/all

# Family-aware search
curl "http://localhost:3000/categories/all?q=woman"
curl "http://localhost:3000/categories/all?q=flip+flop"
```

---

### Get Level 1 Categories (Flat - Minimal Fields)
**Endpoint**: `GET /categories/flat/level1`

**Description**: Get all Level 1 categories with minimal fields only (id, slug, name, level). Optimized for dropdowns.

**Success Response** (200 OK):
```json
{
  "message": "Level 1 categories (flat) retrieved successfully",
  "count": 12,
  "categories": [
    { "id": "clxyz123...", "slug": "electronic-devices", "name": "Electronic Devices", "level": 1 },
    { "id": "clxyz124...", "slug": "electronic-accessories", "name": "Electronic Accessories", "level": 1 },
    { "id": "clxyz125...", "slug": "fashion", "name": "Fashion", "level": 1 }
  ]
}
```

Curl example:
```bash
curl http://localhost:3000/categories/flat/level1
```

---

### Get Level 2 Categories (Flat - Minimal Fields)
**Endpoint**: `GET /categories/flat/level2`

**Description**: Get all Level 2 categories with minimal fields only (id, slug, name, level). Optimized for dropdowns.

**Success Response** (200 OK):
```json
{
  "message": "Level 2 categories (flat) retrieved successfully",
  "count": 91,
  "categories": [
    { "id": "clxyz200...", "slug": "electronic-devices-mobiles-tablets", "name": "Mobiles & Tablets", "level": 2 },
    { "id": "clxyz201...", "slug": "electronic-devices-computers-laptops", "name": "Computers & Laptops", "level": 2 },
    { "id": "clxyz202...", "slug": "electronic-devices-cameras-accessories", "name": "Cameras & Accessories", "level": 2 }
  ]
}
```

Curl example:
```bash
curl http://localhost:3000/categories/flat/level2
```

---

### Get Level 3 Categories (Flat - Minimal Fields)
**Endpoint**: `GET /categories/flat/level3`

**Description**: Get all Level 3 categories with minimal fields only (id, slug, name, level). Optimized for dropdowns.

**Success Response** (200 OK):
```json
{
  "message": "Level 3 categories (flat) retrieved successfully",
  "count": 35,
  "categories": [
    { "id": "clxyz300...", "slug": "electronic-devices-mobiles-tablets-smart-phones", "name": "Smart Phones", "level": 3 },
    { "id": "clxyz301...", "slug": "electronic-devices-mobiles-tablets-feature-phones", "name": "Feature Phones", "level": 3 },
    { "id": "clxyz302...", "slug": "electronic-devices-mobiles-tablets-tablets", "name": "Tablets", "level": 3 }
  ]
}
```

Curl example:
```bash
curl http://localhost:3000/categories/flat/level3
```

---

### Get Level 2 Categories by Parent (Flat - Minimal Fields)
**Endpoint**: `GET /categories/flat/level2/:parentId`

**Description**: Get Level 2 categories under a specific Level 1 parent with minimal fields (id, slug, name, level). Optimized for cascading dropdowns.

**Path Parameters**:
- `parentId`: Level 1 category ID

**Success Response** (200 OK):
```json
{
  "message": "Level 2 categories (flat) for parent retrieved successfully",
  "parentId": "clxyz123...",
  "count": 7,
  "categories": [
    { "id": "clxyz200...", "slug": "electronic-devices-mobiles-tablets", "name": "Mobiles & Tablets", "level": 2 },
    { "id": "clxyz201...", "slug": "electronic-devices-computers-laptops", "name": "Computers & Laptops", "level": 2 },
    { "id": "clxyz202...", "slug": "electronic-devices-cameras-accessories", "name": "Cameras & Accessories", "level": 2 }
  ]
}
```

**Error Response** (404 Not Found):
```json
{
  "statusCode": 404,
  "message": "Parent category not found"
}
```

```json
{
  "statusCode": 404,
  "message": "Parent category must be Level 1"
}
```

Curl example:
```bash
curl http://localhost:3000/categories/flat/level2/clxyz123...
```

---

### Get Level 3 Categories by Parent (Flat - Minimal Fields)
**Endpoint**: `GET /categories/flat/level3/:parentId`

**Description**: Get Level 3 categories under a specific Level 2 parent with minimal fields (id, slug, name, level). Optimized for cascading dropdowns.

**Path Parameters**:
- `parentId`: Level 2 category ID

**Success Response** (200 OK):
```json
{
  "message": "Level 3 categories (flat) for parent retrieved successfully",
  "parentId": "clxyz200...",
  "count": 3,
  "categories": [
    { "id": "clxyz300...", "slug": "electronic-devices-mobiles-tablets-smart-phones", "name": "Smart Phones", "level": 3 },
    { "id": "clxyz301...", "slug": "electronic-devices-mobiles-tablets-feature-phones", "name": "Feature Phones", "level": 3 },
    { "id": "clxyz302...", "slug": "electronic-devices-mobiles-tablets-tablets", "name": "Tablets", "level": 3 }
  ]
}
```

**Error Response** (404 Not Found):
```json
{
  "statusCode": 404,
  "message": "Parent category not found"
}
```

```json
{
  "statusCode": 404,
  "message": "Parent category must be Level 2"
}
```

Curl example:
```bash
curl http://localhost:3000/categories/flat/level3/clxyz200...
```

---

### Category API Summary Table

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/categories` | Get all Level 1 categories |
| GET | `/categories/tree` | Get full category tree (nested) |
| GET | `/categories/all` | Get all categories (flat list); supports `?q=` for family-aware search |
| GET | `/categories/search?q=query` | Search categories by name |
| GET | `/categories/flat/level1` | Get Level 1 categories (minimal fields) |
| GET | `/categories/flat/level2` | Get Level 2 categories (minimal fields) |
| GET | `/categories/flat/level3` | Get Level 3 categories (minimal fields) |
| GET | `/categories/flat/level2/:parentId` | Get Level 2 categories by Level 1 parent (minimal) |
| GET | `/categories/flat/level3/:parentId` | Get Level 3 categories by Level 2 parent (minimal) |
| GET | `/categories/level/:level` | Get categories at specific level |
| GET | `/categories/product-picker?title=&q=` | Suggestions from title keywords + full/filtered tree |
| GET | `/categories/slug/:slug` | Get category by slug with children |
| GET | `/categories/slug/:slug/children` | Get subcategories by parent slug |
| GET | `/categories/slug/:slug/breadcrumb` | Get breadcrumb by slug |
| GET | `/categories/:id` | Get category by ID with children |
| GET | `/categories/:id/children` | Get subcategories by parent ID |
| GET | `/categories/:id/breadcrumb` | Get breadcrumb by ID |

---

### Product Picker
**Endpoint**: `GET /categories/product-picker`

**Description**: Single endpoint designed for the add-product screen. Returns two independent sections:
- `suggestions` — L2-rooted category nodes scored by how many keywords from the product title match L2/L3 category names. Sorted by relevance. Empty when no `title` is provided.
- `tree` — Full L1 → L2 → L3 category tree. When `?q=` is provided, only branches containing a name that matches the search term are included.

Both params are optional and independent — you can use one, both, or neither.

**Query Parameters**:
| Param | Required | Description |
|-------|----------|-------------|
| `title` | No | Product title — keywords extracted and matched against L2/L3 category names |
| `q` | No | Search term — filters the full tree; matches against L1, L2, and L3 names |

**Success Response (200 OK)**:
```json
{
  "message": "Product picker categories retrieved successfully",
  "suggestions": [
    {
      "id": "cmizwmo7t0001w1pkb4aj2drf",
      "name": "Electronic Devices",
      "slug": "electronic-devices",
      "level": 1,
      "children": [
        {
          "id": "cmizwmo7t0003w1pkb4aj2drh",
          "name": "Mobiles & Tablets",
          "slug": "mobiles-tablets",
          "level": 2,
          "children": [
            { "id": "cmizwmo7t0004w1pkb4aj2dri", "name": "Smart Phones", "slug": "smart-phones", "level": 3 },
            { "id": "cmizwmo7t0005w1pkb4aj2drj", "name": "Feature Phones", "slug": "feature-phones", "level": 3 }
          ]
        }
      ]
    }
  ],
  "tree": [
    {
      "id": "cmizwmo7t0001w1pkb4aj2drf",
      "name": "Electronic Devices",
      "slug": "electronic-devices",
      "level": 1,
      "children": [
        {
          "id": "cmizwmo7t0003w1pkb4aj2drh",
          "name": "Mobiles & Tablets",
          "slug": "mobiles-tablets",
          "level": 2,
          "children": [
            { "id": "cmizwmo7t0004w1pkb4aj2dri", "name": "Smart Phones", "slug": "smart-phones", "level": 3 }
          ]
        }
      ]
    }
  ]
}
```

**Suggestion scoring logic**:
- Title is split into keywords (tokens ≥ 3 chars, stop words removed)
- Each keyword is matched (case-insensitive `contains`) against L2 and L3 category names
- L2 nodes are scored by direct name hits + hits from their L3 children
- Results sorted by score descending (highest relevance first)

**Tree filter logic (when `?q=` provided)**:
- L1 name matches → entire L1 branch included (all L2 + L3)
- L2 name matches → L1 ancestor + matched L2 with all its L3 children
- L3 name matches → L1 ancestor + L2 parent + only the matched L3(s)

**Example calls**:
```bash
# Suggestions only
GET /categories/product-picker?title=Samsung S25 Ultra AI Dual SIM Smartphone 5G

# Tree search only
GET /categories/product-picker?q=mobile

# Both together (most common use case)
GET /categories/product-picker?title=Samsung S25 Ultra Smartphone&q=mobile
```

---

### Seeding Categories

To seed categories into the database, run:
```bash
npx ts-node prisma/seeds/seed-categories.ts
```

This will create all 138 categories (12 Level 1, 91 Level 2, 35 Level 3).

---

## Banks & Branches API (Master Data)

The Banks & Branches API provides Sri Lankan bank and branch data for e-commerce applications. Used for seller bank account verification and payment processing.

### Bank Model
```prisma
model Bank {
  id          String    @id @default(cuid())
  bankCode    String    @unique // e.g., "7010" for Bank of Ceylon
  name        String    // e.g., "Bank of Ceylon"
  shortName   String?   // e.g., "BOC"
  swiftCode   String?   // SWIFT/BIC code
  isActive    Boolean   @default(true)
  sortOrder   Int       @default(0)
  logoUrl     String?   // Bank logo URL
  branches    Branch[]
}

model Branch {
  id          String    @id @default(cuid())
  branchCode  String    // e.g., "1" for Head Office
  name        String    // e.g., "Head Office", "Colombo Fort"
  isActive    Boolean   @default(true)
  sortOrder   Int       @default(0)
  address     String?
  city        String?
  district    String?
  province    String?
  postalCode  String?
  phoneNumber String?
  bankId      String
  bank        Bank      @relation(...)
  
  @@unique([bankId, branchCode])
}
```

### Banks List (27 Banks)
| Bank Code | Bank Name | Short Name |
|-----------|-----------|------------|
| 7852 | Alliance Finance Company PLC | AFC |
| 7463 | Amana Bank PLC | AMANA |
| 7010 | Bank of Ceylon | BOC |
| 7481 | Cargills Bank Limited | CARGILLS |
| 7746 | Citizen Development Business Finance PLC | CDB |
| 7056 | Commercial Bank PLC | COMBANK |
| 7870 | Commercial Credit & Finance PLC | CCF |
| 7454 | DFCC Bank PLC | DFCC |
| 7074 | Habib Bank Ltd | HBL |
| 7083 | Hatton National Bank PLC | HNB |
| 7092 | Hongkong Shanghai Bank | HSBC |
| 7773 | LB Finance PLC | LBF |
| 7269 | MCB Bank Ltd | MCB |
| 7898 | Merchant Bank of Sri Lanka & Finance PLC | MBSL |
| 7214 | National Development Bank PLC | NDB |
| 7719 | National Savings Bank | NSB |
| 7162 | Nations Trust Bank PLC | NTB |
| 7311 | Pan Asia Banking Corporation PLC | PABC |
| 7135 | Peoples Bank | PB |
| 7922 | People's Leasing & Finance PLC | PLC |
| 7755 | Regional Development Bank | RDB |
| 7278 | Sampath Bank PLC | SAMPATH |
| 7728 | Sanasa Development Bank | SDB |
| 7287 | Seylan Bank PLC | SEYLAN |
| 7038 | Standard Chartered Bank | SCB |
| 7764 | State Mortgage & Investment Bank | SMIB |
| 7302 | Union Bank of Colombo PLC | UBC |

---

### Get All Banks
**Endpoint**: `GET /banks`

**Description**: Get all active banks.

**Success Response** (200 OK):
```json
{
  "message": "Banks retrieved successfully",
  "count": 27,
  "banks": [
    {
      "id": "clxyz123...",
      "bankCode": "7010",
      "name": "Bank of Ceylon",
      "shortName": "BOC",
      "swiftCode": null,
      "isActive": true,
      "sortOrder": 3,
      "logoUrl": null
    },
    ...
  ]
}
```

Curl example:
```bash
curl http://localhost:3000/banks
```

---

### Get All Banks (Flat - For Dropdowns)
**Endpoint**: `GET /banks/flat`

**Description**: Get all banks with minimal fields (id, bankCode, name). Optimized for dropdowns.

**Success Response** (200 OK):
```json
{
  "message": "Banks (flat) retrieved successfully",
  "count": 27,
  "banks": [
    { "id": "clxyz123...", "bankCode": "7010", "name": "Bank of Ceylon" },
    { "id": "clxyz124...", "bankCode": "7056", "name": "Commercial Bank PLC" },
    ...
  ]
}
```

Curl example:
```bash
curl http://localhost:3000/banks/flat
```

---

### Search Banks
**Endpoint**: `GET /banks/search?q=query`

**Description**: Search banks by name or short name.

**Query Parameters**:
- `q`: Search query (minimum 2 characters)

**Success Response** (200 OK):
```json
{
  "message": "Search results",
  "query": "sampath",
  "count": 1,
  "banks": [
    { "id": "clxyz...", "bankCode": "7278", "name": "Sampath Bank PLC", "shortName": "SAMPATH" }
  ]
}
```

Curl example:
```bash
curl "http://localhost:3000/banks/search?q=sampath"
```

---

### Get Bank Statistics
**Endpoint**: `GET /banks/statistics`

**Description**: Get total count of banks and branches.

**Success Response** (200 OK):
```json
{
  "message": "Statistics retrieved successfully",
  "bankCount": 27,
  "branchCount": 64
}
```

Curl example:
```bash
curl http://localhost:3000/banks/statistics
```

---

### Get Bank by Code
**Endpoint**: `GET /banks/code/:bankCode`

**Description**: Get bank details by bank code with all its branches.

**Path Parameters**:
- `bankCode`: Bank code (e.g., "7010")

**Success Response** (200 OK):
```json
{
  "message": "Bank retrieved successfully",
  "bank": {
    "id": "clxyz123...",
    "bankCode": "7010",
    "name": "Bank of Ceylon",
    "shortName": "BOC",
    "branches": [
      { "id": "clxyz...", "branchCode": "1", "name": "Head Office" },
      { "id": "clxyz...", "branchCode": "2", "name": "City Office" },
      ...
    ]
  }
}
```

Curl example:
```bash
curl http://localhost:3000/banks/code/7010
```

---

### Get Branches by Bank Code
**Endpoint**: `GET /banks/code/:bankCode/branches`

**Description**: Get all branches of a bank using bank code.

**Path Parameters**:
- `bankCode`: Bank code (e.g., "7852")

**Success Response** (200 OK):
```json
{
  "message": "Branches retrieved successfully",
  "bankCode": "7852",
  "count": 36,
  "branches": [
    { "id": "clxyz...", "branchCode": "1", "name": "Head Office" },
    { "id": "clxyz...", "branchCode": "2", "name": "Gampaha" },
    ...
  ]
}
```

Curl example:
```bash
curl http://localhost:3000/banks/code/7852/branches
```

---

### Get Branches by Bank Code (Flat - For Dropdowns)
**Endpoint**: `GET /banks/code/:bankCode/branches/flat`

**Description**: Get branches with minimal fields by bank code. Optimized for cascading dropdowns.

**Path Parameters**:
- `bankCode`: Bank code

**Success Response** (200 OK):
```json
{
  "message": "Branches (flat) retrieved successfully",
  "bankCode": "7852",
  "count": 36,
  "branches": [
    { "id": "clxyz...", "branchCode": "1", "name": "Head Office" },
    { "id": "clxyz...", "branchCode": "2", "name": "Gampaha" },
    ...
  ]
}
```

Curl example:
```bash
curl http://localhost:3000/banks/code/7852/branches/flat
```

---

### Get Bank by ID
**Endpoint**: `GET /banks/:id`

**Description**: Get bank details by ID with all its branches.

**Path Parameters**:
- `id`: Bank ID

**Success Response** (200 OK):
```json
{
  "message": "Bank retrieved successfully",
  "bank": {
    "id": "clxyz123...",
    "bankCode": "7010",
    "name": "Bank of Ceylon",
    "branches": [...]
  }
}
```

Curl example:
```bash
curl http://localhost:3000/banks/clxyz123...
```

---

### Get Branches by Bank ID
**Endpoint**: `GET /banks/:id/branches`

**Description**: Get all branches of a bank using bank ID.

**Path Parameters**:
- `id`: Bank ID

**Success Response** (200 OK):
```json
{
  "message": "Branches retrieved successfully",
  "bankId": "clxyz123...",
  "count": 36,
  "branches": [...]
}
```

Curl example:
```bash
curl http://localhost:3000/banks/clxyz123.../branches
```

---

### Get Branches by Bank ID (Flat - For Dropdowns)
**Endpoint**: `GET /banks/:id/branches/flat`

**Description**: Get branches with minimal fields by bank ID. Optimized for cascading dropdowns.

**Path Parameters**:
- `id`: Bank ID

**Success Response** (200 OK):
```json
{
  "message": "Branches (flat) retrieved successfully",
  "bankId": "clxyz123...",
  "count": 36,
  "branches": [
    { "id": "clxyz...", "branchCode": "1", "name": "Head Office" },
    ...
  ]
}
```

Curl example:
```bash
curl http://localhost:3000/banks/clxyz123.../branches/flat
```

---

### Search Branches within a Bank
**Endpoint**: `GET /banks/:id/branches/search?q=query`

**Description**: Search branches within a specific bank by name, city, or branch code.

**Path Parameters**:
- `id`: Bank ID

**Query Parameters**:
- `q`: Search query (minimum 2 characters)

**Success Response** (200 OK):
```json
{
  "message": "Search results",
  "bankId": "clxyz123...",
  "query": "colombo",
  "count": 5,
  "branches": [...]
}
```

Curl example:
```bash
curl "http://localhost:3000/banks/clxyz123.../branches/search?q=colombo"
```

---

### Get All Branches
**Endpoint**: `GET /branches`

**Description**: Get all branches across all banks.

**Success Response** (200 OK):
```json
{
  "message": "All branches retrieved successfully",
  "count": 64,
  "branches": [
    {
      "id": "clxyz...",
      "branchCode": "1",
      "name": "Head Office",
      "bank": {
        "id": "clxyz...",
        "bankCode": "7852",
        "name": "Alliance Finance Company PLC"
      }
    },
    ...
  ]
}
```

Curl example:
```bash
curl http://localhost:3000/branches
```

---

### Get Branch by ID
**Endpoint**: `GET /branches/:id`

**Description**: Get branch details by ID with bank info.

**Path Parameters**:
- `id`: Branch ID

**Success Response** (200 OK):
```json
{
  "message": "Branch retrieved successfully",
  "branch": {
    "id": "clxyz...",
    "branchCode": "1",
    "name": "Head Office",
    "bank": {
      "id": "clxyz...",
      "bankCode": "7852",
      "name": "Alliance Finance Company PLC"
    }
  }
}
```

Curl example:
```bash
curl http://localhost:3000/branches/clxyz...
```

---

### Get Branch by Bank Code and Branch Code
**Endpoint**: `GET /branches/code/:bankCode/:branchCode`

**Description**: Get branch by bank code and branch code combination.

**Path Parameters**:
- `bankCode`: Bank code (e.g., "7852")
- `branchCode`: Branch code (e.g., "1")

**Success Response** (200 OK):
```json
{
  "message": "Branch retrieved successfully",
  "branch": {
    "id": "clxyz...",
    "branchCode": "1",
    "name": "Head Office",
    "bank": {
      "id": "clxyz...",
      "bankCode": "7852",
      "name": "Alliance Finance Company PLC"
    }
  }
}
```

Curl example:
```bash
curl http://localhost:3000/branches/code/7852/1
```

---

### Bank API Summary Table

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/banks` | Get all banks |
| GET | `/banks/flat` | Get all banks (minimal fields for dropdown) |
| GET | `/banks/search?q=query` | Search banks by name |
| GET | `/banks/statistics` | Get bank and branch counts |
| GET | `/banks/code/:bankCode` | Get bank by code with branches |
| GET | `/banks/code/:bankCode/branches` | Get branches by bank code |
| GET | `/banks/code/:bankCode/branches/flat` | Get branches by bank code (minimal) |
| GET | `/banks/:id` | Get bank by ID with branches |
| GET | `/banks/:id/branches` | Get branches by bank ID |
| GET | `/banks/:id/branches/flat` | Get branches by bank ID (minimal) |
| GET | `/banks/:id/branches/search?q=query` | Search branches within a bank |
| GET | `/branches` | Get all branches with bank info |
| GET | `/branches/:id` | Get branch by ID with bank info |
| GET | `/branches/code/:bankCode/:branchCode` | Get branch by bank and branch code |

---

### Seeding Banks and Branches

To seed banks and branches into the database, run:
```bash
npx ts-node prisma/seeds/seed-banks.ts
```

This will create 27 banks and their branches.

---

## Location API (Countries, Provinces, Districts, Cities)

The Location API provides a hierarchical geographic data structure optimized for cascading dropdowns. Currently supports Sri Lanka with 9 provinces, 25 districts, and extensive city data.

### Data Hierarchy
```
Country (Sri Lanka)
  └── Province (9 provinces: Western, Central, Southern, etc.)
       └── District (25 districts: Colombo, Kandy, Galle, etc.)
            └── City (1000+ cities across all districts)
```

---

## Country Endpoints

### Get All Countries
**Endpoint**: `GET /locations/countries`

**Description**: Get all active countries with full details.

**Success Response** (200 OK):
```json
{
  "success": true,
  "data": [
    {
      "id": "clxyz...",
      "code": "LK",
      "iso3": "LKA",
      "name": "Sri Lanka",
      "officialName": "Democratic Socialist Republic of Sri Lanka",
      "capital": "Sri Jayawardenepura Kotte",
      "currency": "LKR",
      "currencyName": "Sri Lankan Rupee",
      "currencySymbol": "Rs",
      "phoneCode": "+94",
      "region": "Asia",
      "subregion": "Southern Asia",
      "flagEmoji": "🇱🇰",
      "flagUrl": null,
      "sortOrder": 1
    }
  ],
  "count": 1
}
```

Curl example:
```bash
curl http://localhost:3000/locations/countries
```

---

### Get All Countries (Flat/Dropdown)
**Endpoint**: `GET /locations/countries/flat`

**Description**: Get all countries with minimal fields optimized for dropdowns.

**Success Response** (200 OK):
```json
{
  "success": true,
  "data": [
    {
      "id": "clxyz...",
      "code": "LK",
      "name": "Sri Lanka",
      "phoneCode": "+94",
      "flagEmoji": "🇱🇰"
    }
  ],
  "count": 1
}
```

Curl example:
```bash
curl http://localhost:3000/locations/countries/flat
```

---

### Search Countries
**Endpoint**: `GET /locations/countries/search?q=query`

**Description**: Search countries by name or code.

**Query Parameters**:
- `q`: Search query (required)

**Success Response** (200 OK):
```json
{
  "success": true,
  "data": [
    {
      "id": "clxyz...",
      "code": "LK",
      "name": "Sri Lanka",
      "phoneCode": "+94",
      "flagEmoji": "🇱🇰"
    }
  ],
  "count": 1
}
```

Curl example:
```bash
curl "http://localhost:3000/locations/countries/search?q=sri"
```

---

### Get Country by Code
**Endpoint**: `GET /locations/countries/code/:code`

**Description**: Get country by ISO code (e.g., LK) with provinces.

**Path Parameters**:
- `code`: ISO 3166-1 alpha-2 country code

**Success Response** (200 OK):
```json
{
  "success": true,
  "data": {
    "id": "clxyz...",
    "code": "LK",
    "name": "Sri Lanka",
    "provinces": [
      {
        "id": "clxyz...",
        "code": "WP",
        "name": "Western",
        "nameLocal": "බස්නාහිර",
        "nameTamil": "மேல் மாகாணம்"
      },
      {
        "id": "clxyz...",
        "code": "CP",
        "name": "Central",
        "nameLocal": "මධ්‍යම",
        "nameTamil": "மத்திய மாகாணம்"
      }
    ]
  }
}
```

Curl example:
```bash
curl http://localhost:3000/locations/countries/code/LK
```

---

### Get Country by ID
**Endpoint**: `GET /locations/countries/:id`

**Description**: Get country by ID with provinces.

**Path Parameters**:
- `id`: Country ID

**Success Response** (200 OK): Same as "Get Country by Code"

Curl example:
```bash
curl http://localhost:3000/locations/countries/clxyz...
```

---

## Province Endpoints

### Get Provinces by Country ID
**Endpoint**: `GET /locations/provinces/country/:countryId`

**Description**: Get all provinces of a country by country ID.

**Path Parameters**:
- `countryId`: Country ID

**Success Response** (200 OK):
```json
{
  "success": true,
  "data": [
    {
      "id": "clxyz...",
      "code": "WP",
      "name": "Western",
      "nameLocal": "බස්නාහිර",
      "nameTamil": "மேல் மாகாணம்",
      "sortOrder": 1,
      "country": {
        "id": "clxyz...",
        "code": "LK",
        "name": "Sri Lanka"
      }
    },
    {
      "id": "clxyz...",
      "code": "CP",
      "name": "Central",
      "nameLocal": "මධ්‍යම",
      "nameTamil": "மத்திய மாகாணம்",
      "sortOrder": 2
    }
  ],
  "count": 9
}
```

Curl example:
```bash
curl http://localhost:3000/locations/provinces/country/clxyz...
```

---

### Get Provinces by Country ID (Flat/Dropdown)
**Endpoint**: `GET /locations/provinces/country/:countryId/flat`

**Description**: Get provinces with minimal fields for dropdown.

**Success Response** (200 OK):
```json
{
  "success": true,
  "data": [
    { "id": "clxyz...", "code": "WP", "name": "Western" },
    { "id": "clxyz...", "code": "CP", "name": "Central" },
    { "id": "clxyz...", "code": "SP", "name": "Southern" },
    { "id": "clxyz...", "code": "NP", "name": "Northern" },
    { "id": "clxyz...", "code": "EP", "name": "Eastern" },
    { "id": "clxyz...", "code": "NW", "name": "North Western" },
    { "id": "clxyz...", "code": "NC", "name": "North Central" },
    { "id": "clxyz...", "code": "UV", "name": "Uva" },
    { "id": "clxyz...", "code": "SB", "name": "Sabaragamuwa" }
  ],
  "count": 9
}
```

Curl example:
```bash
curl http://localhost:3000/locations/provinces/country/clxyz.../flat
```

---

### Get Provinces by Country Code
**Endpoint**: `GET /locations/provinces/country-code/:countryCode`

**Description**: Get all provinces by country code (e.g., LK).

**Path Parameters**:
- `countryCode`: ISO country code

**Success Response** (200 OK):
```json
{
  "success": true,
  "data": [
    { "id": "clxyz...", "code": "WP", "name": "Western", "nameLocal": "බස්නාහිර", "nameTamil": "மேல் மாகாணம்", "sortOrder": 1 },
    { "id": "clxyz...", "code": "CP", "name": "Central", "nameLocal": "මධ්‍යම", "nameTamil": "மத்திய மாகாணம்", "sortOrder": 2 }
  ],
  "count": 9
}
```

Curl example:
```bash
curl http://localhost:3000/locations/provinces/country-code/LK
```

---

### Get Provinces by Country Name
**Endpoint**: `GET /locations/provinces/country-name/:countryName`

**Description**: Get all provinces by country name (case-insensitive). Works with both common name and official name.

**Path Parameters**:
- `countryName`: Country name (e.g., "Sri Lanka", "India", "Australia")

**Success Response** (200 OK):
```json
{
  "success": true,
  "data": [
    {
      "id": "clxyz...",
      "code": "WP",
      "name": "Western",
      "nameLocal": "බස්නාහිර",
      "nameTamil": "மேல் மாகாணம்",
      "sortOrder": 1,
      "country": {
        "id": "clxyz...",
        "code": "LK",
        "name": "Sri Lanka"
      }
    },
    {
      "id": "clxyz...",
      "code": "CP",
      "name": "Central",
      "nameLocal": "මධ්‍යම",
      "nameTamil": "மத்திய மாகாணம்",
      "sortOrder": 2,
      "country": {
        "id": "clxyz...",
        "code": "LK",
        "name": "Sri Lanka"
      }
    }
  ],
  "count": 9
}
```

**Error Response** (404 Not Found):
```json
{
  "statusCode": 404,
  "message": "Country with name \"Unknown Country\" not found",
  "error": "Not Found"
}
```

Curl example:
```bash
curl http://localhost:3000/locations/provinces/country-name/Sri%20Lanka
```

---

### Get Provinces by Country Name (Flat/Dropdown)
**Endpoint**: `GET /locations/provinces/country-name/:countryName/flat`

**Description**: Get all provinces by country name with minimal fields for dropdown/select components. Case-insensitive matching on both common name and official name.

**Path Parameters**:
- `countryName`: Country name (e.g., "Sri Lanka", "India", "Australia")

**Success Response** (200 OK):
```json
{
  "success": true,
  "data": [
    {
      "id": "clxyz...",
      "code": "WP",
      "name": "Western"
    },
    {
      "id": "clxyz...",
      "code": "CP",
      "name": "Central"
    },
    {
      "id": "clxyz...",
      "code": "SP",
      "name": "Southern"
    }
  ],
  "count": 9
}
```

**Error Response** (404 Not Found):
```json
{
  "statusCode": 404,
  "message": "Country with name \"Unknown Country\" not found",
  "error": "Not Found"
}
```

Curl example:
```bash
curl http://localhost:3000/locations/provinces/country-name/Sri%20Lanka/flat
```

---

### Get Province by ID
**Endpoint**: `GET /locations/provinces/:id`

**Description**: Get province by ID with districts.

**Path Parameters**:
- `id`: Province ID

**Success Response** (200 OK):
```json
{
  "success": true,
  "data": {
    "id": "clxyz...",
    "code": "WP",
    "name": "Western",
    "nameLocal": "බස්නාහිර",
    "nameTamil": "மேல் மாகாணம்",
    "country": {
      "id": "clxyz...",
      "code": "LK",
      "name": "Sri Lanka"
    },
    "districts": [
      { "id": "clxyz...", "code": "CMB", "name": "Colombo" },
      { "id": "clxyz...", "code": "GMP", "name": "Gampaha" },
      { "id": "clxyz...", "code": "KLT", "name": "Kalutara" }
    ]
  }
}
```

Curl example:
```bash
curl http://localhost:3000/locations/provinces/clxyz...
```

---

## District Endpoints

### Get Districts by Province ID
**Endpoint**: `GET /locations/districts/province/:provinceId`

**Description**: Get all districts of a province by province ID.

**Path Parameters**:
- `provinceId`: Province ID

**Success Response** (200 OK):
```json
{
  "success": true,
  "data": [
    {
      "id": "clxyz...",
      "code": "CMB",
      "name": "Colombo",
      "nameLocal": null,
      "nameTamil": null,
      "sortOrder": 1,
      "province": {
        "id": "clxyz...",
        "code": "WP",
        "name": "Western",
        "country": {
          "id": "clxyz...",
          "code": "LK",
          "name": "Sri Lanka"
        }
      }
    }
  ],
  "count": 3
}
```

Curl example:
```bash
curl http://localhost:3000/locations/districts/province/clxyz...
```

---

### Get Districts by Province ID (Flat/Dropdown)
**Endpoint**: `GET /locations/districts/province/:provinceId/flat`

**Description**: Get districts with minimal fields for dropdown.

**Success Response** (200 OK):
```json
{
  "success": true,
  "data": [
    { "id": "clxyz...", "code": "CMB", "name": "Colombo" },
    { "id": "clxyz...", "code": "GMP", "name": "Gampaha" },
    { "id": "clxyz...", "code": "KLT", "name": "Kalutara" }
  ],
  "count": 3
}
```

Curl example:
```bash
curl http://localhost:3000/locations/districts/province/clxyz.../flat
```

---

### Get Districts by Province Name
**Endpoint**: `GET /locations/districts/province-name/:provinceName`

**Description**: Get all districts by province name (case-insensitive). Searches in English name, Sinhala name, and Tamil name.

**Path Parameters**:
- `provinceName`: Province name (e.g., "Western", "Central", "Southern")

**Success Response** (200 OK):
```json
{
  "success": true,
  "data": [
    {
      "id": "clxyz...",
      "code": "CMB",
      "name": "Colombo",
      "nameLocal": null,
      "nameTamil": null,
      "sortOrder": 1,
      "province": {
        "id": "clxyz...",
        "code": "WP",
        "name": "Western",
        "country": {
          "id": "clxyz...",
          "code": "LK",
          "name": "Sri Lanka"
        }
      }
    },
    {
      "id": "clxyz...",
      "code": "GMP",
      "name": "Gampaha",
      "nameLocal": null,
      "nameTamil": null,
      "sortOrder": 2,
      "province": {
        "id": "clxyz...",
        "code": "WP",
        "name": "Western",
        "country": {
          "id": "clxyz...",
          "code": "LK",
          "name": "Sri Lanka"
        }
      }
    }
  ],
  "count": 3
}
```

**Error Response** (404 Not Found):
```json
{
  "statusCode": 404,
  "message": "Province with name \"Unknown Province\" not found",
  "error": "Not Found"
}
```

Curl example:
```bash
curl http://localhost:3000/locations/districts/province-name/Western
```

---

### Get Districts by Province Name (Flat/Dropdown)
**Endpoint**: `GET /locations/districts/province-name/:provinceName/flat`

**Description**: Get districts by province name with minimal fields for dropdown/select components.

**Path Parameters**:
- `provinceName`: Province name (e.g., "Western", "Central", "Southern")

**Success Response** (200 OK):
```json
{
  "success": true,
  "data": [
    { "id": "clxyz...", "code": "CMB", "name": "Colombo" },
    { "id": "clxyz...", "code": "GMP", "name": "Gampaha" },
    { "id": "clxyz...", "code": "KLT", "name": "Kalutara" }
  ],
  "count": 3
}
```

**Error Response** (404 Not Found):
```json
{
  "statusCode": 404,
  "message": "Province with name \"Unknown Province\" not found",
  "error": "Not Found"
}
```

Curl example:
```bash
curl http://localhost:3000/locations/districts/province-name/Western/flat
```

---

### Search Districts
**Endpoint**: `GET /locations/districts/search?q=query&country=LK`

**Description**: Search districts by name across all provinces.

**Query Parameters**:
- `q`: Search query (required, min 2 characters)
- `country`: Optional country code to filter results

**Success Response** (200 OK):
```json
{
  "success": true,
  "data": [
    {
      "id": "clxyz...",
      "code": "CMB",
      "name": "Colombo",
      "province": {
        "id": "clxyz...",
        "name": "Western",
        "country": {
          "id": "clxyz...",
          "code": "LK",
          "name": "Sri Lanka"
        }
      }
    }
  ],
  "count": 1
}
```

Curl example:
```bash
curl "http://localhost:3000/locations/districts/search?q=colombo&country=LK"
```

---

### Get District by ID
**Endpoint**: `GET /locations/districts/:id`

**Description**: Get district by ID with cities.

**Path Parameters**:
- `id`: District ID

**Success Response** (200 OK):
```json
{
  "success": true,
  "data": {
    "id": "clxyz...",
    "code": "CMB",
    "name": "Colombo",
    "province": {
      "id": "clxyz...",
      "code": "WP",
      "name": "Western",
      "country": {
        "id": "clxyz...",
        "code": "LK",
        "name": "Sri Lanka"
      }
    },
    "cities": [
      { "id": "clxyz...", "name": "Colombo 01 - Fort", "postalCode": null },
      { "id": "clxyz...", "name": "Colombo 02 - Slave Island & Union Place", "postalCode": null },
      { "id": "clxyz...", "name": "Nugegoda", "postalCode": null }
    ]
  }
}
```

Curl example:
```bash
curl http://localhost:3000/locations/districts/clxyz...
```

---

## City Endpoints

### Get Cities by District ID
**Endpoint**: `GET /locations/cities/district/:districtId`

**Description**: Get all cities of a district by district ID.

**Path Parameters**:
- `districtId`: District ID

**Success Response** (200 OK):
```json
{
  "success": true,
  "data": [
    {
      "id": "clxyz...",
      "code": null,
      "name": "Colombo 01 - Fort",
      "nameLocal": null,
      "nameTamil": null,
      "postalCode": null,
      "latitude": null,
      "longitude": null,
      "sortOrder": 1
    },
    {
      "id": "clxyz...",
      "name": "Nugegoda",
      "postalCode": null,
      "sortOrder": 50
    }
  ],
  "count": 110
}
```

Curl example:
```bash
curl http://localhost:3000/locations/cities/district/clxyz...
```

---

### Get Cities by District ID (Flat/Dropdown)
**Endpoint**: `GET /locations/cities/district/:districtId/flat`

**Description**: Get cities with minimal fields for dropdown.

**Success Response** (200 OK):
```json
{
  "success": true,
  "data": [
    { "id": "clxyz...", "name": "Colombo 01 - Fort", "postalCode": null },
    { "id": "clxyz...", "name": "Nugegoda", "postalCode": null },
    { "id": "clxyz...", "name": "Dehiwala", "postalCode": null }
  ],
  "count": 110
}
```

Curl example:
```bash
curl http://localhost:3000/locations/cities/district/clxyz.../flat
```

---

### Get Cities by District Name
**Endpoint**: `GET /locations/cities/district-name/:districtName`

**Description**: Get all cities by district name (case-insensitive). Searches in English name, Sinhala name, and Tamil name.

**Path Parameters**:
- `districtName`: District name (e.g., "Colombo", "Gampaha", "Kandy")

**Success Response** (200 OK):
```json
{
  "success": true,
  "data": [
    {
      "id": "clxyz...",
      "code": null,
      "name": "Colombo 01 - Fort",
      "nameLocal": null,
      "nameTamil": null,
      "postalCode": null,
      "latitude": null,
      "longitude": null,
      "sortOrder": 1,
      "district": {
        "id": "clxyz...",
        "code": "CMB",
        "name": "Colombo",
        "province": {
          "id": "clxyz...",
          "code": "WP",
          "name": "Western",
          "country": {
            "id": "clxyz...",
            "code": "LK",
            "name": "Sri Lanka"
          }
        }
      }
    }
  ],
  "count": 110
}
```

**Error Response** (404 Not Found):
```json
{
  "statusCode": 404,
  "message": "District with name \"Unknown District\" not found",
  "error": "Not Found"
}
```

Curl example:
```bash
curl http://localhost:3000/locations/cities/district-name/Colombo
```

---

### Get Cities by District Name (Flat/Dropdown)
**Endpoint**: `GET /locations/cities/district-name/:districtName/flat`

**Description**: Get cities by district name with minimal fields for dropdown/select components.

**Path Parameters**:
- `districtName`: District name (e.g., "Colombo", "Gampaha", "Kandy")

**Success Response** (200 OK):
```json
{
  "success": true,
  "data": [
    { "id": "clxyz...", "name": "Colombo 01 - Fort", "postalCode": null },
    { "id": "clxyz...", "name": "Nugegoda", "postalCode": null },
    { "id": "clxyz...", "name": "Dehiwala", "postalCode": null }
  ],
  "count": 110
}
```

**Error Response** (404 Not Found):
```json
{
  "statusCode": 404,
  "message": "District with name \"Unknown District\" not found",
  "error": "Not Found"
}
```

Curl example:
```bash
curl http://localhost:3000/locations/cities/district-name/Colombo/flat
```

---

### Search Cities
**Endpoint**: `GET /locations/cities/search?q=query&country=LK&limit=20`

**Description**: Search cities by name across all districts.

**Query Parameters**:
- `q`: Search query (required, min 2 characters)
- `country`: Optional country code to filter results
- `limit`: Max results (default: 20)

**Success Response** (200 OK):
```json
{
  "success": true,
  "data": [
    {
      "id": "clxyz...",
      "name": "Nugegoda",
      "postalCode": null,
      "district": {
        "id": "clxyz...",
        "name": "Colombo",
        "province": {
          "id": "clxyz...",
          "name": "Western",
          "country": {
            "id": "clxyz...",
            "code": "LK",
            "name": "Sri Lanka"
          }
        }
      }
    }
  ],
  "count": 1
}
```

Curl example:
```bash
curl "http://localhost:3000/locations/cities/search?q=nugegoda&country=LK"
```

---

### Search Cities by Postal Code
**Endpoint**: `GET /locations/cities/postal-code?code=10250&country=LK`

**Description**: Search cities by postal code.

**Query Parameters**:
- `code`: Postal code (required, min 3 characters)
- `country`: Optional country code to filter results

**Success Response** (200 OK):
```json
{
  "success": true,
  "data": [
    {
      "id": "clxyz...",
      "name": "Nugegoda",
      "postalCode": "10250",
      "district": {
        "id": "clxyz...",
        "name": "Colombo",
        "province": {
          "id": "clxyz...",
          "name": "Western"
        }
      }
    }
  ],
  "count": 1
}
```

Curl example:
```bash
curl "http://localhost:3000/locations/cities/postal-code?code=10250&country=LK"
```

---

### Get City by ID
**Endpoint**: `GET /locations/cities/:id`

**Description**: Get city by ID with full location hierarchy.

**Path Parameters**:
- `id`: City ID

**Success Response** (200 OK):
```json
{
  "success": true,
  "data": {
    "id": "clxyz...",
    "code": null,
    "name": "Nugegoda",
    "nameLocal": null,
    "nameTamil": null,
    "postalCode": null,
    "latitude": null,
    "longitude": null,
    "district": {
      "id": "clxyz...",
      "code": "CMB",
      "name": "Colombo",
      "province": {
        "id": "clxyz...",
        "code": "WP",
        "name": "Western",
        "country": {
          "id": "clxyz...",
          "code": "LK",
          "name": "Sri Lanka"
        }
      }
    }
  }
}
```

Curl example:
```bash
curl http://localhost:3000/locations/cities/clxyz...
```

---

## Utility Endpoints

### Get Location Statistics
**Endpoint**: `GET /locations/statistics`

**Description**: Get counts of all location data.

**Success Response** (200 OK):
```json
{
  "success": true,
  "data": {
    "totalCountries": 1,
    "totalProvinces": 9,
    "totalDistricts": 25,
    "totalCities": 850,
    "lastUpdated": "2025-12-04T10:30:00.000Z"
  }
}
```

Curl example:
```bash
curl http://localhost:3000/locations/statistics
```

---

### Get Full Location Hierarchy
**Endpoint**: `GET /locations/hierarchy/:countryCode`

**Description**: Get complete location hierarchy for a country. **Warning**: This is a heavy query, use sparingly.

**Path Parameters**:
- `countryCode`: ISO country code

**Success Response** (200 OK):
```json
{
  "success": true,
  "data": {
    "id": "clxyz...",
    "code": "LK",
    "name": "Sri Lanka",
    "provinces": [
      {
        "id": "clxyz...",
        "code": "WP",
        "name": "Western",
        "districts": [
          {
            "id": "clxyz...",
            "code": "CMB",
            "name": "Colombo",
            "cities": [
              { "id": "clxyz...", "name": "Colombo 01 - Fort", "postalCode": null },
              { "id": "clxyz...", "name": "Nugegoda", "postalCode": null }
            ]
          }
        ]
      }
    ]
  }
}
```

Curl example:
```bash
curl http://localhost:3000/locations/hierarchy/LK
```

---

## Location API Summary Table

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/locations/countries` | Get all countries |
| GET | `/locations/countries/flat` | Get all countries (minimal for dropdown) |
| GET | `/locations/countries/search?q=query` | Search countries by name |
| GET | `/locations/countries/code/:code` | Get country by ISO code with provinces |
| GET | `/locations/countries/:id` | Get country by ID with provinces |
| GET | `/locations/provinces/country/:countryId` | Get provinces by country ID |
| GET | `/locations/provinces/country/:countryId/flat` | Get provinces (minimal for dropdown) |
| GET | `/locations/provinces/country-code/:code` | Get provinces by country code |
| GET | `/locations/provinces/country-name/:name` | Get provinces by country name |
| GET | `/locations/provinces/country-name/:name/flat` | Get provinces by country name (minimal for dropdown) |
| GET | `/locations/provinces/:id` | Get province by ID with districts |
| GET | `/locations/districts/province/:provinceId` | Get districts by province ID |
| GET | `/locations/districts/province/:provinceId/flat` | Get districts (minimal for dropdown) |
| GET | `/locations/districts/province-name/:name` | Get districts by province name |
| GET | `/locations/districts/province-name/:name/flat` | Get districts by province name (minimal) |
| GET | `/locations/districts/search?q=query&country=LK` | Search districts by name |
| GET | `/locations/districts/:id` | Get district by ID with cities |
| GET | `/locations/cities/district/:districtId` | Get cities by district ID |
| GET | `/locations/cities/district/:districtId/flat` | Get cities (minimal for dropdown) |
| GET | `/locations/cities/district-name/:name` | Get cities by district name |
| GET | `/locations/cities/district-name/:name/flat` | Get cities by district name (minimal) |
| GET | `/locations/cities/search?q=query&country=LK` | Search cities by name |
| GET | `/locations/cities/postal-code?code=10250` | Search cities by postal code |
| GET | `/locations/cities/:id` | Get city by ID with full hierarchy |
| GET | `/locations/statistics` | Get location data statistics |
| GET | `/locations/hierarchy/:countryCode` | Get full hierarchy (heavy query) |

---

## Cascading Dropdown Usage Example

For implementing cascading dropdowns in your frontend:

```javascript
// 1. Load countries dropdown
const countries = await fetch('/locations/countries/flat').then(r => r.json());

// 2. When user selects a country, load provinces
const provinces = await fetch(`/locations/provinces/country/${countryId}/flat`).then(r => r.json());

// 3. When user selects a province, load districts
const districts = await fetch(`/locations/districts/province/${provinceId}/flat`).then(r => r.json());

// 4. When user selects a district, load cities
const cities = await fetch(`/locations/cities/district/${districtId}/flat`).then(r => r.json());
```

---

## Sri Lanka Location Data

### Provinces (9)
| Code | Name | Sinhala | Tamil |
|------|------|---------|-------|
| WP | Western | බස්නාහිර | மேல் மாகாணம் |
| CP | Central | මධ්‍යම | மத்திய மாகாணம் |
| SP | Southern | දකුණු | தென் மாகாணம் |
| NP | Northern | උතුරු | வட மாகாணம் |
| EP | Eastern | නැගෙනහිර | கிழக்கு மாகாணம் |
| NW | North Western | වයඹ | வட மேல் மாகாணம் |
| NC | North Central | උතුරු මැද | வட மத்திய மாகாணம் |
| UV | Uva | ඌව | ஊவா மாகாணம் |
| SB | Sabaragamuwa | සබරගමුව | சபரகமுவ மாகாணம் |

### Districts by Province
| Province | Districts |
|----------|-----------|
| Western | Colombo Suburbs, Colombo, Gampaha, Kalutara |
| Central | Kandy, Matale, Nuwara Eliya |
| Southern | Galle, Matara, Hambantota |
| Northern | Jaffna, Kilinochchi, Mannar, Mullaitivu, Vavuniya |
| Eastern | Batticaloa, Ampara, Trincomalee |
| North Western | Kurunegala, Puttalam |
| North Central | Anuradhapura, Polonnaruwa |
| Uva | Badulla, Monaragala |
| Sabaragamuwa | Ratnapura, Kegalle |

---

### Seeding Locations

To seed location data into the database, run:
```bash
npx ts-node prisma/seeds/seed-locations.ts
```

This will create:
- 1 country (Sri Lanka with full location hierarchy)
- 9 provinces
- 26 districts
- 2000+ cities (All 9 provinces fully populated)

### Seeding Countries

To seed all world countries into the database, run:
```bash
npx ts-node prisma/seeds/seed-countries.ts
```

This will create:
- 196 additional countries (all UN member states)
- Full country details including ISO codes, currencies, phone codes, capitals, and flag emojis

**Total: 197 countries available after running both seed scripts**


### Get all brands
**Endpoint**: `GET /brands`

**Description**: Retrieves a list of all brands.

**Success Response** (200 OK):
```json
{
    "data": [
        {
            "id": "clz15n7220000cpr61g1d5d1z",
            "name": "Apple",
            "logoUrl": "https://www.apple.com/ac/structured-data/images/knowledge_graph_logo.png?202110180743",
            "website": "https://www.apple.com",
            "createdAt": "2024-05-12T10:00:00.000Z",
            "updatedAt": "2024-05-12T10:00:00.000Z"
        },
        {
            "id": "clz15n7220001cpr61g1d5d1z",
            "name": "Samsung",
            "logoUrl": "https://images.samsung.com/is/image/samsung/assets/global/about-us/brand/logo/360_197_1.png?$FB_TYPE_B_PNG$",
            "website": "https://www.samsung.com",
            "createdAt": "2024-05-12T10:00:00.000Z",
            "updatedAt": "2024-05-12T10:00:00.000Z"
        }
    ]
}
```

### Get brand by ID
**Endpoint**: `GET /brands/:id`

**Description**: Retrieves a single brand by its ID.

**URL Parameters**:
- `id` (string, required): The ID of the brand.

**Success Response** (200 OK):
```json
{
    "id": "clz15n7220000cpr61g1d5d1z",
    "name": "Apple",
    "logoUrl": "https://www.apple.com/ac/structured-data/images/knowledge_graph_logo.png?202110180743",
    "website": "https://www.apple.com",
    "createdAt": "2024-05-12T10:00:00.000Z",
    "updatedAt": "2024-05-12T10:00:00.000Z"
}
```

**Error Responses**:
- `404 Not Found`: Brand with the specified ID not found.
```json
{
    "statusCode": 404,
    "message": "Brand not found",
    "error": "Not Found"
}
```

---

# User Delivery Addresses API

## Overview
Buyers can save up to **10 delivery addresses**, each typed as **HOME** or **WORK**. Exactly **one address can be the default** at any time. The default cannot be directly unset — to change the default, set another address as default (the previous default is automatically cleared). When a user's first address is created it is always made the default.

All endpoints require a valid buyer JWT (`Authorization: Bearer <token>`).

**Base prefix:** `/user-addresses`

---

## Schema

```prisma
enum AddressType {
  HOME
  WORK
}

model UserAddress {
  id            String      @id @default(cuid())
  userId        String
  type          AddressType
  isDefault     Boolean     @default(false)
  contactName   String
  contactNumber String
  addressLine1  String
  addressLine2  String?
  countryId     String
  provinceId    String
  districtId    String
  cityId        String
  createdAt     DateTime    @default(now())
  updatedAt     DateTime    @updatedAt
}
```

---

## Endpoints

### 1. List Addresses

**GET** `/user-addresses`

Returns all saved addresses for the authenticated user, default first then sorted by creation date.

**Headers:**
```
Authorization: Bearer <jwt_token>
```

**Success Response `200`:**
```json
{
  "data": [
    {
      "id": "clz1abc000001",
      "userId": "clz1xyz000001",
      "type": "HOME",
      "isDefault": true,
      "contactName": "Kamal Perera",
      "contactNumber": "0771234567",
      "addressLine1": "No. 12, Galle Road",
      "addressLine2": "Colombo 3",
      "country": { "id": "...", "name": "Sri Lanka", "code": "LK", "phoneCode": "+94", "flagEmoji": "🇱🇰" },
      "province": { "id": "...", "name": "Western", "code": "WP" },
      "district": { "id": "...", "name": "Colombo", "code": "CMB" },
      "city": { "id": "...", "name": "Colombo 03 - Kollupitiya" },
      "createdAt": "2026-04-21T10:00:00.000Z",
      "updatedAt": "2026-04-21T10:00:00.000Z"
    }
  ]
}
```

---

### 2. Add Address

**POST** `/user-addresses`

**Headers:**
```
Authorization: Bearer <jwt_token>
Content-Type: application/json
```

**Request Body:**
```json
{
  "type": "HOME",
  "isDefault": true,
  "contactName": "Kamal Perera",
  "contactNumber": "0771234567",
  "addressLine1": "No. 12, Galle Road",
  "addressLine2": "Colombo 3",
  "countryId": "<country_id>",
  "provinceId": "<province_id>",
  "districtId": "<district_id>",
  "cityId": "<city_id>"
}
```

| Field | Type | Required | Notes |
|-------|------|----------|-------|
| `type` | `HOME` \| `WORK` | Yes | |
| `isDefault` | boolean | No | Defaults to `false`. First address is always default regardless of this value. If `true`, previous default is cleared. |
| `contactName` | string | Yes | 2–100 chars |
| `contactNumber` | string | Yes | 7–15 digits, optional `+` prefix |
| `addressLine1` | string | Yes | 3–200 chars |
| `addressLine2` | string | No | max 200 chars |
| `countryId` | string | Yes | Must be a valid Country ID |
| `provinceId` | string | Yes | Must belong to the given country |
| `districtId` | string | Yes | Must belong to the given province |
| `cityId` | string | Yes | Must belong to the given district |

**Success Response `201`:** Returns the created address object (same shape as list item).

**Error Responses:**
- `400 Bad Request` — max 10 addresses reached, or invalid location chain
- `401 Unauthorized` — missing/invalid JWT

---

### 3. Get Single Address

**GET** `/user-addresses/:id`

**Success Response `200`:** Returns the address object.

**Error Responses:**
- `404 Not Found` — address not found
- `403 Forbidden` — address belongs to another user

---

### 4. Update Address

**PUT** `/user-addresses/:id`

All fields are optional. Only provided fields are updated.

**Headers:**
```
Authorization: Bearer <jwt_token>
Content-Type: application/json
```

**Request Body (all optional):**
```json
{
  "type": "WORK",
  "isDefault": true,
  "contactName": "Nimal Silva",
  "contactNumber": "0712345678",
  "addressLine1": "Level 5, World Trade Center",
  "addressLine2": null,
  "countryId": "<country_id>",
  "provinceId": "<province_id>",
  "districtId": "<district_id>",
  "cityId": "<city_id>"
}
```

**Business rules:**
- Setting `isDefault: true` → clears the previous default automatically.
- Setting `isDefault: false` on an address that **is currently the default** → `400` error. To change the default, promote another address instead.
- When any location field (`countryId`, `provinceId`, `districtId`, `cityId`) is changed, all four must form a valid hierarchy chain.

**Success Response `200`:** Returns the updated address object.

**Error Responses:**
- `400 Bad Request` — attempted to directly unset default, or invalid location chain
- `403 Forbidden` — address belongs to another user
- `404 Not Found` — address not found

---

### 5. Set Default Address

**PATCH** `/user-addresses/:id/set-default`

Promotes the specified address to default and clears `isDefault` on all other addresses in a single atomic transaction.

**Success Response `200`:** Returns the updated address object with `isDefault: true`.

**Error Responses:**
- `403 Forbidden` — address belongs to another user
- `404 Not Found` — address not found

---

### 6. Delete Address

**DELETE** `/user-addresses/:id`

**Success Response `200`:**
```json
{ "message": "Address deleted successfully" }
```

**Notes:**
- Deleting the default address leaves no default — the buyer can then set another address as default.
- Deleting is allowed at any time regardless of default status.

---

# Buyer Account API

## Overview

Single aggregated endpoint for the buyer account/profile home screen. Returns profile info, order counts by status bucket, and the 4 most recent seller-specific orders — all in one call.

All endpoints require a valid buyer JWT (`Authorization: Bearer <token>`).

**Base prefix:** `/account`

---

## Endpoints

### Get Account Summary

**GET** `/account/summary`

**Description**: Returns the buyer's profile snippet, order counts grouped by the three order status buckets (To Ship / To Receive / Delivered), and the 4 most recent seller-specific orders for the order carousel.

**Headers**:
```
Authorization: Bearer <JWT_TOKEN>
```

**Success Response** (200 OK):
```json
{
  "profile": {
    "userId": "PL-USER-LK-7G92KX34",
    "fullName": "Maazin new",
    "profilePictureUrl": "https://cdn.portal.lk/..."
  },
  "orderCounts": {
    "toShip": 3,
    "toReceive": 1,
    "delivered": 12
  },
  "recentOrders": [
    {
      "shipmentId": "clxyz...",
      "orderId": "26061910000001",
      "trackingNumber": "26061910000001",
      "purchaseId": "P260619000001",
      "status": "PENDING",
      "statusLabel": "Order Placed",
      "statusDescription": "The order has been placed and is awaiting seller confirmation",
      "imageUrl": "https://cdn.portal.lk/products/...",
      "productName": "MacBook Pro 14-inch",
      "createdAt": "2026-06-19T11:15:00.000Z"
    }
  ]
}
```

**Field notes**:

| Field | Description |
|-------|-------------|
| `profile.fullName` | `null` if the buyer has not set their name yet |
| `profile.profilePictureUrl` | `null` if no profile picture uploaded |
| `orderCounts.toShip` | Seller-specific orders in `PENDING`, `PROCESSING`, or `READY_TO_SHIP` |
| `orderCounts.toReceive` | Seller-specific orders in `SHIPPED` |
| `orderCounts.delivered` | Seller-specific orders in `DELIVERED` |
| `recentOrders` | Last 4 seller-specific orders ordered by `createdAt desc`; empty array if no orders yet |
| `recentOrders[].imageUrl` | First item's product image (snapshotted at order time); `null` if not set |
| `recentOrders[].productName` | First item's product name (snapshotted at order time) |

**Status label mapping**:

| `status` | `statusLabel` |
|----------|---------------|
| `PENDING` | Order Placed |
| `PROCESSING` | Being Prepared |
| `READY_TO_SHIP` | Ready to Ship |
| `SHIPPED` | On the Way |
| `DELIVERED` | Delivered |
| `REJECTED` | Rejected |
| `CANCELLED` | Cancelled |
| `EXPIRED` | Expired |
| `DELIVERY_FAILED` | Delivery Failed |

**Error Responses**:
- `401 Unauthorized`: Invalid or missing JWT token
- `404 Not Found`: User not found

Curl example:
```bash
curl http://localhost:3000/account/summary \
  -H "Authorization: Bearer $JWT"
```

**Error Responses:**
- `403 Forbidden` — address belongs to another user
- `404 Not Found` — address not found

---

## Business Rules Summary

| Rule | Detail |
|------|--------|
| Max addresses | 10 per user |
| First address | Always set as default automatically |
| Set default | Atomic: clears old default, sets new one |
| Unset default directly | Not allowed (`400`) — must promote another address |
| Delete default | Allowed — leaves no default address |
| Location hierarchy | `cityId` → `districtId` → `provinceId` → `countryId` chain is validated |
