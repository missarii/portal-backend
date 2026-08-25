# Account Deletion API Documentation

**Version:** 2.0  
**Date:** June 2026  
**Base URL:** `http://localhost:3000`

---

## Table of Contents

1. [Overview](#1-overview)
2. [Full Flow Summary](#2-full-flow-summary)
3. [Auto-Recovery via Login](#3-auto-recovery-via-login)
4. [Re-registration Policy](#4-re-registration-policy)
5. [Buyer Endpoints](#5-buyer-endpoints)
6. [Seller Endpoints](#6-seller-endpoints)
7. [Shared Enums & Types](#7-shared-enums--types)
8. [Error Reference](#8-error-reference)
9. [Background Job Behaviour](#9-background-job-behaviour)
10. [Data Retained After Deletion](#10-data-retained-after-deletion)
11. [Environment Variables](#11-environment-variables)
12. [Frontend Integration Checklist](#12-frontend-integration-checklist)

---

## 1. Overview

Account deletion is a **multi-step, regulated workflow** — not a single DELETE call.

### Core Design Decisions

| Decision | Value |
|---|---|
| Recovery window | **7 days** |
| Recovery method | **Just log in** — no separate cancel button required |
| Re-registration limit | **3 times** per email/mobile, then permanently blocked |
| Admin approval needed | **No** — auto after 7 days; admin can apply a compliance hold to block |
| Final state | **Tombstone** — PII removed, row kept for order/financial record integrity |
| Anonymized display name | **"Anonymous"** on all buyer-facing surfaces |
| Anonymized store name | **"Deleted Store"** on all seller-facing surfaces |
| Scheduling mechanism | **Bull delayed job** (fires exactly 7 days after `confirm`) |
| OTP verification window | **10 minutes** to call `confirm` after `verify-*-otp` succeeds |

### Account States

```
ACTIVE → PENDING_DELETION → DELETED (anonymized tombstone)
                  ↓ (user logs in within 7 days)
               ACTIVE (recovered)
```

| Status | Can log in | Can buy/sell | Visible |
|---|---|---|---|
| `ACTIVE` | ✅ | ✅ | ✅ |
| `PENDING_DELETION` | ✅ (triggers recovery) | ❌ | ✅ |
| `DELETED` | ❌ | ❌ | Shown as "Anonymous" / "Deleted Store" |
| `SUSPENDED` | ❌ | ❌ | ✅ |

---

## 2. Full Flow Summary

### Buyer

```
Screen 1 — User taps "Delete Account", picks verification method:

  Way 1 (phone):  POST /account/delete/send-mobile-otp
  Way 2 (email):  POST /account/delete/send-email-otp

Screen 2 — OTP entry:

  POST /account/delete/verify-mobile-otp  { otp }   ← Way 1
  POST /account/delete/verify-email-otp   { otp }   ← Way 2

  → Verifies OTP
  → Runs eligibility check:
      ❌ Blocked? → return { eligible: false, blockingReasons }  (Screen 3 — unavailable)
      ✅ Clear?   → set pendingDeletionExpiresAt = now + 10 min
                    return { eligible: true, verifiedUntil }

Screen 4 — Reason selection (frontend only, no API call)

Screen 5 — Terms & confirm:

  POST /account/delete/confirm
  { reasonCategory, customReason?, termsAccepted: true }

  → Checks pendingDeletionExpiresAt window still active
  → Saves reason on AccountDeletionRequest
  → User.status → PENDING_DELETION
  → scheduledDeletionAt = now + 7 days
  → Schedules Bull delayed job

Screen 6 — "Account Successfully Deleted" (deletion scheduled)

3a. User logs in within 7 days
    → Auto-recovery: status → ACTIVE, Bull job cancelled
    → Response includes accountRecovered: true

3b. Bull delayed job fires after exactly 7 days
    → Hard delete: OTPs, social providers, addresses, cart, product views, search logs
    → Anonymize User: fullName → "Anonymous", email/mobile/username → null, status → DELETED
    → Update DeletedEmailRegistry (increment count, block at 3)
```

### Seller

```
Way 1 (phone):  POST /partners/ecommerce/account/delete/send-mobile-otp
Way 2 (email):  POST /partners/ecommerce/account/delete/send-email-otp

POST /partners/ecommerce/account/delete/verify-mobile-otp  { otp }
POST /partners/ecommerce/account/delete/verify-email-otp   { otp }

  → Verifies OTP
  → Runs eligibility check (active shipments, under admin review)
  → If clear: set pendingDeletionExpiresAt = now + 10 min

POST /partners/ecommerce/account/delete/confirm
{ reasonCategory, customReason?, termsAccepted: true }

  → Checks window, saves reason, schedules Bull job
  → SellerAccount.status → PENDING_DELETION

3b. Bull delayed job fires after exactly 7 days
    → Hard delete: SellerOtp, SellerVerification
    → Soft-delete all products
    → Anonymize BusinessDetails, BankDetails, Store, SellerAccount
    → Update DeletedEmailRegistry
```

---

## 3. Auto-Recovery via Login

When a user or seller in `PENDING_DELETION` status logs in with valid credentials, the system **automatically cancels** the deletion — no separate API call needed.

The login response will include:

```json
{
  "message": "Welcome back! Your account deletion has been cancelled.",
  "accountRecovered": true,
  "user": { "..." : "..." },
  "token": "..."
}
```

**Frontend should:**
- Check for `accountRecovered: true` in the login response
- Show a banner: *"Welcome back! Your account deletion has been cancelled."*

---

## 4. Re-registration Policy

After permanent deletion (anonymization complete):

| Deletion count | Can re-register with same email? |
|---|---|
| 1st deletion | ✅ Yes |
| 2nd deletion | ✅ Yes |
| 3rd deletion | ✅ Yes |
| 4th attempt | ❌ Blocked permanently |

The signup endpoints check `DeletedEmailRegistry` before creating a new account. If `deletionCount >= 3`, registration is rejected with:

```json
{
  "statusCode": 400,
  "message": "This email cannot be used to create a new Portal account."
}
```

---

## 5. Buyer Endpoints

All endpoints require a valid buyer JWT token: `Authorization: Bearer <token>`

---

### 5.1 Get Deletion Status

```
GET /account/delete/status
```

**Response 200:**

```json
{
  "status": "PENDING_DELETION",
  "scheduledDeletionAt": "2026-06-10T10:30:00.000Z",
  "pendingDeletionAt": "2026-06-03T10:30:00.000Z",
  "currentRequest": {
    "id": "clxyz123",
    "status": "PENDING_DELETION",
    "initiatedAt": "2026-06-03T10:30:00.000Z"
  }
}
```

---

### 5.2 Send OTP to Mobile

```
POST /account/delete/send-mobile-otp
```

No request body. Sends a 6-digit OTP to the user's registered mobile number.

**Response 200:**

```json
{
  "message": "Verification code sent to your mobile number",
  "expiresAt": "2026-06-03T10:35:00.000Z",
  "resendCooldown": 60
}
```

**Error responses:**

| Status | Condition |
|---|---|
| 400 | Account already deleted / suspended |
| 400 | No mobile number on this account |
| 409 | Deletion already pending |

---

### 5.3 Send OTP to Email

```
POST /account/delete/send-email-otp
```

No request body. Sends a 6-digit OTP to the user's registered email address.

**Response 200:**

```json
{
  "message": "Verification code sent to your email address",
  "expiresAt": "2026-06-03T10:35:00.000Z",
  "resendCooldown": 60
}
```

**Error responses:**

| Status | Condition |
|---|---|
| 400 | Account already deleted / suspended |
| 400 | No email address on this account |
| 409 | Deletion already pending |

---

### 5.4 Resend OTP to Mobile

```
POST /account/delete/resend-mobile-otp
```

No request body. Re-sends the OTP if the cooldown has passed.

**Response 200:**

```json
{
  "message": "Verification code resent to your mobile number",
  "expiresAt": "2026-06-03T10:35:00.000Z",
  "resendCooldown": 60
}
```

> If called within the cooldown window, `message` will be `"Please wait before requesting another code"` and `resendCooldown` will reflect the remaining seconds.

---

### 5.5 Resend OTP to Email

```
POST /account/delete/resend-email-otp
```

Same behaviour as resend mobile — no request body.

---

### 5.6 Verify Mobile OTP

```
POST /account/delete/verify-mobile-otp
```

**Request Body:**

```json
{ "code": "123456" }
```

**Response 200 — Eligible:**

```json
{
  "eligible": true,
  "verifiedUntil": "2026-06-03T10:40:00.000Z"
}
```

> Frontend has **10 minutes** to call `confirm` before this window expires.

**Response 200 — Not eligible (blocking reasons):**

```json
{
  "eligible": false,
  "blockingReasons": [
    {
      "code": "ACTIVE_ORDERS",
      "message": "You have 2 order(s) in progress. Please wait until they are delivered or cancelled.",
      "count": 2
    }
  ]
}
```

**Error responses:**

| Status | Condition |
|---|---|
| 400 | OTP incorrect or expired |
| 404 | No mobile OTP pending — call send-mobile-otp first |

---

### 5.7 Verify Email OTP

```
POST /account/delete/verify-email-otp
```

**Request Body:**

```json
{ "code": "123456" }
```

Same response shape as [5.6](#56-verify-mobile-otp).

---

### 5.8 Confirm Deletion

```
POST /account/delete/confirm
```

Saves the deletion reason, accepts the terms, and schedules the 7-day deletion.

**Request Body:**

```json
{
  "reasonCategory": "NOT_USING_PORTAL",
  "customReason": "I found a better platform",
  "termsAccepted": true
}
```

| Field | Type | Required | Description |
|---|---|---|---|
| `reasonCategory` | `DeletionReasonCategory` | ✅ | Why the user is deleting |
| `customReason` | string (max 500) | ❌ | Additional detail |
| `termsAccepted` | `true` | ✅ | Must be exactly `true` |

**Response 200:**

```json
{
  "message": "Account deletion scheduled. You have 7 days to log in and cancel.",
  "scheduledDeletionAt": "2026-06-10T10:30:00.000Z"
}
```

**Error responses:**

| Status | Condition |
|---|---|
| 400 | OTP verification window expired (must re-verify identity) |
| 400 | `termsAccepted` is not `true` |
| 404 | No pending deletion request found |

---

## 6. Seller Endpoints

All endpoints require a valid seller JWT token: `Authorization: Bearer <token>`

Seller endpoints mirror the buyer endpoints exactly, prefixed with `/partners/ecommerce/`.

---

### 6.1 Get Deletion Status
```
GET /partners/ecommerce/account/delete/status
```

### 6.2 Send OTP to Mobile
```
POST /partners/ecommerce/account/delete/send-mobile-otp
```

### 6.3 Send OTP to Email
```
POST /partners/ecommerce/account/delete/send-email-otp
```

### 6.4 Resend OTP to Mobile
```
POST /partners/ecommerce/account/delete/resend-mobile-otp
```

### 6.5 Resend OTP to Email
```
POST /partners/ecommerce/account/delete/resend-email-otp
```

### 6.6 Verify Mobile OTP
```
POST /partners/ecommerce/account/delete/verify-mobile-otp
Body: { "code": "123456" }
```

**Response 200 — Not eligible (seller-specific blocking reasons):**

```json
{
  "eligible": false,
  "blockingReasons": [
    {
      "code": "ACTIVE_SHIPMENTS",
      "message": "You have 3 active shipment(s) to fulfil.",
      "count": 3
    },
    {
      "code": "UNDER_REVIEW",
      "message": "Your account is currently under admin review.",
      "count": 1
    }
  ]
}
```

### 6.7 Verify Email OTP
```
POST /partners/ecommerce/account/delete/verify-email-otp
Body: { "code": "123456" }
```

### 6.8 Confirm Deletion
```
POST /partners/ecommerce/account/delete/confirm
Body: { "reasonCategory": "POOR_EXPERIENCE", "termsAccepted": true }
```

---

## 7. Shared Enums & Types

### DeletionReasonCategory

| Value | Display label |
|---|---|
| `DUPLICATE_ACCOUNT` | I have a duplicate account or want to start fresh |
| `NOT_USING_PORTAL` | I no longer use this account or need Portal's services |
| `TOO_MANY_NOTIFICATIONS` | I'm receiving too many notifications |
| `FOUND_BETTER_ALTERNATIVE` | I found a better alternative |
| `TECHNICAL_ISSUES` | I'm leaving due to technical problems or usability issues |
| `POOR_EXPERIENCE` | I'm unhappy with Portal's services or experience |
| `CREATING_NEW_ACCOUNT` | I want to create a new account |
| `TEMPORARY_BREAK` | I need a temporary break |
| `OTHER` | Other (use customReason) |

### DeletionRequestStatus

| Value | Description |
|---|---|
| `PENDING_VERIFICATION` | OTP sent, awaiting verify + confirm |
| `PENDING_DELETION` | 7-day recovery window active, Bull job scheduled |
| `RECOVERED` | User logged in and cancelled within 7 days |
| `PROCESSING` | Bull job running anonymization |
| `COMPLETED` | Anonymization done — permanent |
| `CANCELLED` | Previous request cancelled (user re-initiated) |

### Blocking Reason Codes (Buyer)

| Code | Resolves when |
|---|---|
| `ACTIVE_ORDERS` | All orders reach DELIVERED or CANCELLED |

### Blocking Reason Codes (Seller)

| Code | Resolves when |
|---|---|
| `ACTIVE_SHIPMENTS` | All shipments delivered, rejected, or cancelled |
| `UNDER_REVIEW` | Admin unclaims the review |

---

## 8. Error Reference

### Standard Error Shape

```json
{
  "statusCode": 400,
  "message": "The verification code is incorrect or has expired",
  "error": "Bad Request"
}
```

### Full Error Table

| HTTP | Message | When |
|---|---|---|
| 400 | `This account has already been deleted` | Initiate on DELETED account |
| 400 | `Suspended accounts cannot be deleted. Contact support.` | Initiate on SUSPENDED account |
| 400 | `No mobile number on this account. Use email verification.` | send-mobile-otp but no mobile |
| 400 | `No email address on this account. Use mobile verification.` | send-email-otp but no email |
| 400 | `The verification code is incorrect or has expired` | Wrong or expired OTP |
| 400 | `OTP verification expired. Please verify your identity again.` | confirm called after 10-min window lapsed |
| 400 | `You must accept the terms to delete your account` | termsAccepted is false or missing |
| 400 | `No active deletion request found` | verify called but user is not ACTIVE |
| 401 | `This account no longer exists` | Login on DELETED account |
| 401 | `Your account has been suspended. Contact support.` | Login on SUSPENDED account |
| 404 | `User not found` | JWT sub does not match any user |
| 404 | `No pending verification found. Please start the deletion process again.` | verify/resend called without prior send |
| 404 | `No pending deletion request found. Please start again.` | confirm called without prior verify |
| 409 | `A deletion request is already pending for this account` | send-otp called when already PENDING_DELETION |

---

## 9. Background Job Behaviour

Deletion is handled by **Bull delayed jobs** backed by Redis. Two named queues:

| Queue | Processor |
|---|---|
| `buyer-account-deletion` | `BuyerDeletionProcessor` |
| `seller-account-deletion` | `SellerDeletionProcessor` |

### How a job is scheduled

When `confirm` succeeds, the service adds a delayed job:

```
jobId    : buyer-deletion-{userId}  /  seller-deletion-{sellerId}
delay    : 604 800 000 ms  (exactly 7 days)
attempts : 5
backoff  : exponential, starting at 60 s
removeOnComplete : true
removeOnFail     : false
```

The `jobId` is deterministic — no need to store it in the database.

### How recovery cancels the job

When a `PENDING_DELETION` user logs in:
1. `queue.getJob('buyer-deletion-{userId}')` → `job.remove()` cancels the job in Redis
2. DB transaction: `User.status → ACTIVE`, `AccountDeletionRequest.status → RECOVERED`

### Idempotency guard in processor

Before running anonymization the processor checks:

```
if (!user || user.status !== 'PENDING_DELETION') return; // skip — already recovered
```

### Per account — buyer anonymization order

1. Delete `Otp`, `UserSocialProvider`, `UserAddress`, `UserProductView`, `SearchLog`, `Cart`
2. Null all PII on `User`: `fullName → "Anonymous"`, `status → DELETED`, `isAnonymized → true`
3. Upsert `DeletedEmailRegistry` — increment `deletionCount`, block at 3

### Per account — seller anonymization order

1. Delete `SellerOtp`, `SellerVerification`
2. Soft-delete all `Product` (status → `DELETED`)
3. Null PII on `BusinessDetails`, `BankDetails`
4. `Store`: `storeName → "Deleted Store"`, logo/banner → null, `status → DISABLED`
5. Tombstone `SellerAccount`: email/mobile → placeholder, `status → DELETED`, `isAnonymized → true`
6. Upsert `DeletedEmailRegistry`

### On job failure

- Statuses revert to `PENDING_DELETION` (not stuck in `PROCESSING`)
- Error logged to `DeletionAuditLog` with attempt number
- Bull retries with exponential backoff (up to 5 attempts)
- Failed jobs retained in Redis (`removeOnFail: false`) for inspection

---

## 10. Data Retained After Deletion

| Data | Action | Retention | Reason |
|---|---|---|---|
| `Order` rows | Kept (FK → anonymized tombstone) | 5 years | Sri Lanka IRD tax law |
| `Shipment` / `ShipmentItem` | Kept | 5 years | Seller accounting, tax |
| `DeletionAuditLog` | Kept permanently | 7 years | PDPA compliance evidence |
| `DeletedEmailRegistry` | Kept permanently | Permanent | Fraud prevention |
| `AccountDeletionRequest` / `SellerDeletionRequest` | Kept permanently | 7 years | Compliance evidence |
| `BusinessDetails` row | Kept (PII nulled) | 5 years | Admin review audit trail |
| `BankDetails` row | Kept (PII nulled) | 5 years | Financial audit trail |
| `Store` row | Kept (anonymized) | Indefinite | Order history reference |

---

## 11. Environment Variables

```env
# HMAC pepper for hashing email/mobile in DeletedEmailRegistry (fraud prevention)
# Must be at least 32 random characters — never change after first use
IDENTIFIER_HASH_PEPPER=your-32-plus-char-random-secret-here

# Redis connection — used by Bull queues for delayed deletion jobs
# Defaults to localhost:6379 if not set
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=your-redis-password
```

**Generating a secure pepper value:**
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

> **Critical:** Changing `IDENTIFIER_HASH_PEPPER` after production data exists will break the re-registration block. Set once, never rotate without a migration.

> **Redis:** If Redis is unavailable when `confirm` is called, the Bull job will not be queued and deletion will never fire. Ensure Redis is highly available in production.

---

## 12. Frontend Integration Checklist

### Buyer Screen Flow (matches UI)

```
Security Settings → Delete Account
        │
        ├── Verify via phone number → POST send-mobile-otp
        │                          → OTP screen → POST verify-mobile-otp { otp }
        │
        └── Verify via email       → POST send-email-otp
                                   → OTP screen → POST verify-email-otp { otp }
                                        │
                          ┌─────────────┴─────────────┐
                     eligible: false               eligible: true
                          │                             │
                  Show blocking reasons          Reason selection screen
                  (no API — user must            (frontend only, no API)
                   resolve first)                        │
                                                 Terms & confirm screen
                                                         │
                                             POST confirm { reasonCategory,
                                                           customReason?,
                                                           termsAccepted: true }
                                                         │
                                              "Account Successfully Deleted"
                                         scheduledDeletionAt shown to user
```

### Terms to Display (before confirm button)

1. Deleting your account starts a 7-day recovery period. During this time, you can log in and restore your account.
2. After 7 days, the deletion becomes permanent and cannot be undone.
3. You cannot use the same mobile number or email to sign up for a new account during the 7-day recovery period or after permanent deletion.
4. You will stop receiving messages from Portal, including order updates and promotions.
5. Certain records may be kept longer if required by law for fraud prevention, audits, accounting, or taxes.

### OTP Window Handling

```typescript
// After verify-*-otp succeeds:
// Store verifiedUntil locally and show countdown
if (response.eligible === true) {
  const verifiedUntil = new Date(response.verifiedUntil);
  // User has until verifiedUntil to call confirm
}

// If confirm returns 400 "OTP verification expired":
// Send user back to send-*-otp screen
```

### Login Response Handling

```typescript
if (response.accountRecovered === true) {
  showBanner("Welcome back! Your account deletion has been cancelled.");
}
```
