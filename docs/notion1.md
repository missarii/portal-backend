# 📋 Portal E-commerce Platform Database Schema Documentation

## Overview

This document describes the database schema for the **Portal** e-commerce platform, a NestJS-based application that facilitates seller/partner registration and management for an online marketplace in Sri Lanka. The platform supports multi-step seller onboarding with admin review processes.

## 📊 Database Architecture

**Database:** PostgreSQL
**ORM:** Prisma
**Primary Entities:** Users (Buyers), Sellers (Partners), Admins, Master Data

---

## 👥 User Management (Buyers/Consumers)

### Table: User

**Purpose:** Stores buyer/consumer account information with authentication and profile details

### Schema Structure

| Column Name | Data Type | Constraints | Description |
| --- | --- | --- | --- |
| id | String | PRIMARY KEY, cuid() | Unique user identifier |
| userId | String | UNIQUE | Public user ID (PL-USER-LK-XXXXXXX) |
| fullName | String | NULL | User's full name |
| username | String | UNIQUE, NULL | Optional username |
| email | String | UNIQUE, NULL | Email address |
| mobile | String | UNIQUE | Mobile number |
| mobileVerified | Boolean | DEFAULT false | Mobile verification status |
| whatsappNumber | String | UNIQUE, NULL | WhatsApp number |
| whatsappVerified | Boolean | DEFAULT false | WhatsApp verification status |
| emailVerified | Boolean | DEFAULT false | Email verification status |
| passwordHash | String | NULL | Hashed password |
| salt | String | NULL | Password salt |
| birthday | DateTime | NULL | Date of birth |
| gender | Gender | NULL | User gender |
| nationalityId | String | NULL | Foreign key to Country |
| profilePictureUrl | String | NULL | Profile image URL |
| createdAt | DateTime | DEFAULT now() | Account creation timestamp |
| lastLoginAt | DateTime | NULL | Last login timestamp |
| status | UserStatus | DEFAULT ACTIVE | Account status |
| authMethod | AuthMethod | DEFAULT PASSWORD | Authentication method |
| socialLoginId | String | NULL | Social login identifier |
| preferences | Json | NULL | User preferences (language, notifications, theme) |
| timezone | String | DEFAULT "Asia/Colombo" | User timezone |
| termsAccepted | Boolean | DEFAULT false | Terms acceptance |
| termsAcceptedAt | DateTime | NULL | Terms acceptance timestamp |
| pendingEmail | String | NULL | Pending email change |
| pendingEmailChangeExpiresAt | DateTime | NULL | Email change expiry |
| pendingWhatsapp | String | NULL | Pending WhatsApp change |
| pendingWhatsappChangeExpiresAt | DateTime | NULL | WhatsApp change expiry |
| pendingMobile | String | NULL | Pending mobile change |
| pendingMobileChangeExpiresAt | DateTime | NULL | Mobile change expiry |

### Keys & Relationships

- **Primary Key:** `id`
- **Unique Keys:** `userId`, `username`, `email`, `mobile`, `whatsappNumber`
- **Foreign Keys:**
    - `nationalityId` → Country(id)
- **Referenced By:** Otp(userId)

### Enums

```prisma
enum UserStatus {
  ACTIVE
  SUSPENDED
  DELETED
}

enum AuthMethod {
  PASSWORD
  GOOGLE
  FACEBOOK
}

enum Gender {
  MALE
  FEMALE
}
```

### Example Data Row

| id | userId | fullName | username | email | mobile | mobileVerified | whatsappNumber | whatsappVerified | emailVerified | passwordHash | salt | birthday | gender | nationalityId | profilePictureUrl | createdAt | lastLoginAt | status | authMethod | socialLoginId | preferences | timezone | termsAccepted | termsAcceptedAt | pendingEmail | pendingEmailChangeExpiresAt | pendingWhatsapp | pendingWhatsappChangeExpiresAt | pendingMobile | pendingMobileChangeExpiresAt |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| abc123 | PL-USER-LK-000001 | Nimal Perera | nimal_p | nimal@email.com | +94771234567 | true | +94771234567 | true | true | $2b$10$... | $2b$10$... | 1990-05-15T00:00:00.000Z | MALE | LK | https://cdn.portal.lk/users/abc123.jpg | 2024-01-10T08:30:00.000Z | 2024-11-19T14:22:00.000Z | ACTIVE | PASSWORD | null | {"language": "si", "notifications": true, "darkMode": false} | Asia/Colombo | true | 2024-01-10T08:30:00.000Z | null | null | null | null | null | null |

---

### Table: Otp

**Purpose:** Manages OTP codes for various verification purposes

### Schema Structure

| Column Name | Data Type | Constraints | Description |
| --- | --- | --- | --- |
| id | String | PRIMARY KEY, cuid() | Unique OTP identifier |
| mobile | String | NOT NULL | Mobile number for OTP |
| code | String | NOT NULL | OTP code |
| expiresAt | DateTime | NOT NULL | OTP expiry timestamp |
| verified | Boolean | DEFAULT false | Verification status |
| purpose | OtpPurpose | DEFAULT SIGNUP | OTP purpose |
| createdAt | DateTime | DEFAULT now() | Creation timestamp |
| userId | String | NULL | Associated user ID |

### Keys & Relationships

- **Primary Key:** `id`
- **Foreign Keys:**
    - `userId` → User(id) [CASCADE on delete]
- **Indexes:** `mobile, verified`, `mobile, purpose, verified`

### Enums

```prisma
enum OtpPurpose {
  SIGNUP
  LOGIN
  PASSWORD_RESET
  EMAIL_VERIFY
  EMAIL_CHANGE
  MOBILE_CHANGE
  WHATSAPP_CHANGE
  PASSWORD_CHANGE
}
```

### Example Data Row

| id | mobile | code | expiresAt | verified | purpose | createdAt | userId |
| --- | --- | --- | --- | --- | --- | --- | --- |
| otp123 | +94771234567 | 123456 | 2024-11-19T14:32:00.000Z | false | SIGNUP | 2024-11-19T14:22:00.000Z | abc123 |

---

## 🛡️ Admin Management

### Table: AdminUser

**Purpose:** Stores admin user accounts with role-based permissions

### Schema Structure

| Column Name | Data Type | Constraints | Description |
| --- | --- | --- | --- |
| id | String | PRIMARY KEY, cuid() | Unique admin identifier |
| adminId | String | UNIQUE | Admin ID (AD-LK-XXXXXXXX) |
| email | String | UNIQUE | Admin email |
| mobile | String | UNIQUE, NULL | Admin mobile |
| fullName | String | NOT NULL | Admin full name |
| passwordHash | String | NOT NULL | Hashed password |
| salt | String | NOT NULL | Password salt |
| role | AdminRole | DEFAULT MODERATOR | Admin role |
| permissions | String[] | NOT NULL | Array of permission codes |
| isActive | Boolean | DEFAULT true | Account active status |
| failedLoginAttempts | Int | DEFAULT 0 | Failed login count |
| lockedUntil | DateTime | NULL | Account lock expiry |
| lastLoginAt | DateTime | NULL | Last login timestamp |
| lastPasswordChangeAt | DateTime | NULL | Last password change |
| passwordResetRequired | Boolean | DEFAULT false | Password reset flag |
| createdAt | DateTime | DEFAULT now() | Creation timestamp |
| updatedAt | DateTime | DEFAULT now(), UPDATED AT | Last update timestamp |
| createdBy | String | NULL | Admin who created this user |

### Keys & Relationships

- **Primary Key:** `id`
- **Unique Keys:** `adminId`, `email`, `mobile`
- **Referenced By:** SellerReview(adminId)

### Enums

```prisma
enum AdminRole {
  SUPER_ADMIN     // Full access
  ADMIN           // Full access except admin management
  MODERATOR       // Seller review and approval
  VIEWER          // Read-only access
}
```

### Example Data Row

| id | adminId | email | mobile | fullName | passwordHash | salt | role | permissions | isActive | failedLoginAttempts | lockedUntil | lastLoginAt | lastPasswordChangeAt | passwordResetRequired | createdAt | updatedAt | createdBy |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| admin123 | AD-LK-000001 | admin@portal.lk | +94770000000 | Portal Admin | $2b$10$... | $2b$10$... | SUPER_ADMIN | ["*"] | true | 0 | null | 2024-11-19T14:22:00.000Z | 2024-01-01T00:00:00.000Z | false | 2024-01-01T00:00:00.000Z | 2024-11-19T14:22:00.000Z | null |

---

### Table: SellerReview

**Purpose:** Tracks admin review sessions for seller registration steps

### Schema Structure

| Column Name | Data Type | Constraints | Description |
| --- | --- | --- | --- |
| id | String | PRIMARY KEY, cuid() | Unique review identifier |
| sellerId | String | NOT NULL | Seller being reviewed |
| adminId | String | NOT NULL | Admin performing review |
| reviewType | ReviewType | NOT NULL | Type of review (STORE, BUSINESS_DETAILS, etc.) |
| reviewAction | ReviewAction | NOT NULL | Action taken (APPROVED, REJECTED, EDITED) |
| fieldDecisions | Json | NULL | Field-level decisions |
| overallStatus | ReviewStatus | NOT NULL | Overall review status |
| adminNotes | String | NULL | Admin review notes |
| createdAt | DateTime | DEFAULT now() | Review timestamp |

### Keys & Relationships

- **Primary Key:** `id`
- **Foreign Keys:**
    - `sellerId` → SellerAccount(id) [RESTRICT on delete]
    - `adminId` → AdminUser(id) [RESTRICT on delete]
- **Indexes:** `sellerId`, `adminId`, `reviewType`, `createdAt`

### Enums

```prisma
enum ReviewType {
  STORE
  BUSINESS_DETAILS
  BANK_DETAILS
  ADDRESS_DETAILS
}

enum ReviewAction {
  APPROVED
  REJECTED
  EDITED_AND_APPROVED
}

enum ReviewStatus {
  APPROVED
  REJECTED
}
```

### Example Data Row

| id | sellerId | adminId | reviewType | reviewAction | fieldDecisions | overallStatus | adminNotes | createdAt |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| review123 | seller456 | admin123 | STORE | APPROVED | {"storeName": {"status": "approved"}} | APPROVED | "Store details approved successfully" | 2024-11-19T14:30:00.000Z |

---

## 🏪 Seller/Partner Management

### Table: SellerAccount

**Purpose:** Main seller account table with registration status tracking

### Schema Structure

| Column Name | Data Type | Constraints | Description |
| --- | --- | --- | --- |
| id | String | PRIMARY KEY, cuid() | Unique seller identifier |
| partnerId | String | UNIQUE | Partner ID (PP-LK-EC-XXXXXXXX) |
| email | String | UNIQUE | Seller email |
| mobile | String | UNIQUE | Seller mobile |
| mobileVerified | Boolean | DEFAULT false | Mobile verification status |
| emailVerified | Boolean | DEFAULT false | Email verification status |
| passwordHash | String | NOT NULL | Hashed password |
| salt | String | NOT NULL | Password salt |
| isRegistrationComplete | Boolean | DEFAULT false | Registration completion status |
| createdAt | DateTime | DEFAULT now() | Account creation timestamp |
| lastLoginAt | DateTime | NULL | Last login timestamp |
| status | SellerStatus | DEFAULT ACTIVE | Account status |
| authMethod | SellerAuthMethod | DEFAULT PASSWORD | Authentication method |
| socialLoginId | String | NULL | Social login identifier |
| termsAccepted | Boolean | DEFAULT false | Terms acceptance |
| termsAcceptedAt | DateTime | NULL | Terms acceptance timestamp |
| timezone | String | DEFAULT "Asia/Colombo" | Seller timezone |
| registrationStatus | RegistrationStatus | DEFAULT INCOMPLETE | Overall registration status |
| claimedBy | String | NULL | Admin ID claiming for review |
| claimedByName | String | NULL | Admin name for display |
| claimedAt | DateTime | NULL | Claim timestamp |
| failedLoginAttempts | Int | DEFAULT 0 | Failed login attempts |
| lockedUntil | DateTime | NULL | Account lock expiry |
| lastPasswordChangeAt | DateTime | NULL | Last password change |
| passwordResetRequired | Boolean | DEFAULT false | Password reset required |
| pendingEmail | String | NULL | Pending email change |
| pendingEmailChangeExpiresAt | DateTime | NULL | Email change expiry |
| pendingMobile | String | NULL | Pending mobile change |
| pendingMobileChangeExpiresAt | DateTime | NULL | Mobile change expiry |

### Keys & Relationships

- **Primary Key:** `id`
- **Unique Keys:** `partnerId`, `email`, `mobile`
- **Referenced By:** SellerOtp(sellerId), SellerVerification(sellerId), Store(sellerId), BusinessDetails(sellerId), BankDetails(sellerId), SellerAddressDetails(sellerId), SellerReview(sellerId)

### Enums

```prisma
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

enum RegistrationStatus {
  INCOMPLETE          // Seller hasn't submitted all details yet
  PENDING             // All details submitted, waiting for first review
  UNDER_REVIEW        // Admin is currently reviewing
  REJECTED            // Any section rejected
  RESUBMITTED         // Seller resubmitted after rejection
  APPROVED            // All items approved, registration complete
}
```

### Example Data Row

| id | partnerId | email | mobile | mobileVerified | emailVerified | passwordHash | salt | isRegistrationComplete | createdAt | lastLoginAt | status | authMethod | socialLoginId | termsAccepted | termsAcceptedAt | timezone | registrationStatus | claimedBy | claimedByName | claimedAt | failedLoginAttempts | lockedUntil | lastPasswordChangeAt | passwordResetRequired | pendingEmail | pendingEmailChangeExpiresAt | pendingMobile | pendingMobileChangeExpiresAt |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| seller456 | PP-LK-EC-000001 | seller@store.lk | +94771234567 | true | true | $2b$10$... | $2b$10$... | false | 2024-11-15T10:00:00.000Z | 2024-11-19T14:22:00.000Z | ACTIVE | PASSWORD | null | true | 2024-11-15T10:00:00.000Z | Asia/Colombo | PENDING | admin123 | Portal Admin | 2024-11-19T14:00:00.000Z | 0 | null | 2024-11-15T10:00:00.000Z | false | null | null | null | null |

---

### Table: SellerOtp

**Purpose:** OTP management for seller authentication and verification

### Schema Structure

| Column Name | Data Type | Constraints | Description |
| --- | --- | --- | --- |
| id | String | PRIMARY KEY, cuid() | Unique OTP identifier |
| identifier | String | NOT NULL | Mobile/email identifier |
| code | String | NOT NULL | OTP code |
| expiresAt | DateTime | NOT NULL | Expiry timestamp |
| verified | Boolean | DEFAULT false | Verification status |
| purpose | SellerOtpPurpose | DEFAULT SIGNUP | OTP purpose |
| createdAt | DateTime | DEFAULT now() | Creation timestamp |
| sellerId | String | NULL | Associated seller ID |

### Keys & Relationships

- **Primary Key:** `id`
- **Foreign Keys:**
    - `sellerId` → SellerAccount(id) [CASCADE on delete]
- **Indexes:** `identifier, verified`

### Enums

```prisma
enum SellerOtpPurpose {
  SIGNUP
  LOGIN
  PASSWORD_RESET
  EMAIL_CHANGE
  MOBILE_CHANGE
  TWO_FACTOR
  WHATSAPP_VERIFY
}
```

### Example Data Row

| id | identifier | code | expiresAt | verified | purpose | createdAt | sellerId |
| --- | --- | --- | --- | --- | --- | --- | --- |
| sotp123 | +94771234567 | 987654 | 2024-11-19T14:32:00.000Z | false | SIGNUP | 2024-11-19T14:22:00.000Z | seller456 |

---

### Table: SellerVerification

**Purpose:** Tracks seller verification attempts with security monitoring

### Schema Structure

| Column Name | Data Type | Constraints | Description |
| --- | --- | --- | --- |
| id | String | PRIMARY KEY, cuid() | Unique verification identifier |
| sellerId | String | NOT NULL | Seller being verified |
| verificationType | VerificationType | NOT NULL | Type of verification |
| verificationStatus | VerificationStatus | DEFAULT PENDING | Verification status |
| ipAddress | String | NULL | IP address |
| deviceInfo | Json | NULL | Device/browser information |
| attemptedAt | DateTime | DEFAULT now() | Attempt timestamp |
| completedAt | DateTime | NULL | Completion timestamp |
| failureReason | String | NULL | Failure reason |
| isSuspiciousIp | Boolean | DEFAULT false | Suspicious IP flag |
| geoLocation | Json | NULL | Geographic location data |

### Keys & Relationships

- **Primary Key:** `id`
- **Foreign Keys:**
    - `sellerId` → SellerAccount(id) [CASCADE on delete]
- **Indexes:** `sellerId, verificationType`

### Enums

```prisma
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
```

### Example Data Row

| id | sellerId | verificationType | verificationStatus | ipAddress | deviceInfo | attemptedAt | completedAt | failureReason | isSuspiciousIp | geoLocation |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| ver123 | seller456 | EMAIL_OTP | SUCCESS | 112.134.52.18 | {"browser": "Chrome 119", "os": "Windows 11"} | 2024-11-19T14:22:00.000Z | 2024-11-19T14:23:00.000Z | null | false | {"city": "Colombo", "country": "Sri Lanka"} |

---

## 🏪 Store Management (Registration Step 1)

### Table: Store

**Purpose:** Seller store information with admin review capabilities

### Schema Structure

| Column Name | Data Type | Constraints | Description |
| --- | --- | --- | --- |
| id | String | PRIMARY KEY, cuid() | Unique store identifier |
| storeId | String | UNIQUE | Store ID (PTS-LK-EC-XXXXXXXX) |
| storeName | String | NULL | Store name |
| storeNameLower | String | NULL | Lowercase store name for uniqueness |
| description | String | NULL | Store description |
| categoryIds | String[] | NOT NULL | Array of Level 1 category IDs |
| logo | String | NULL | Logo URL |
| banner | String | NULL | Banner URL |
| url | String | NULL | Store URL/slug |
| isHolidayMode | Boolean | DEFAULT false | Holiday mode status |
| holidayModeStartDate | DateTime | NULL | Holiday start date |
| holidayModeEndDate | DateTime | NULL | Holiday end date |
| status | StoreStatus | DEFAULT ACTIVE | Store status |
| storeNameReviewStatus | FieldReviewStatus | NULL | Store name review status |
| storeNameReviewReasons | String[] | NOT NULL | Review rejection reasons |
| storeNameCustomReason | String | NULL | Custom rejection reason |
| storeNameEditedValue | String | NULL | Admin-edited value |
| adminCommands | Json | NULL | Legacy admin commands |
| reviewedBy | String | NULL | Admin reviewer ID |
| reviewedAt | DateTime | NULL | Review timestamp |
| reviewNotes | String | NULL | Admin review notes |
| sellerId | String | UNIQUE | Seller ID (foreign key) |
| createdAt | DateTime | DEFAULT now() | Creation timestamp |
| updatedAt | DateTime | DEFAULT now(), UPDATED AT | Update timestamp |
| submittedAt | DateTime | NULL | Submission timestamp |
| approvedAt | DateTime | NULL | Approval timestamp |
| rejectedAt | DateTime | NULL | Rejection timestamp |
| resubmittedAt | DateTime | NULL | Resubmission timestamp |

### Keys & Relationships

- **Primary Key:** `id`
- **Unique Keys:** `storeId`, `sellerId`
- **Foreign Keys:**
    - `sellerId` → SellerAccount(id) [CASCADE on delete]
- **Referenced By:** StoreCategory(storeId)

### Enums

```prisma
enum StoreStatus {
  ACTIVE
  PENDING
  UNDER_REVIEW
  APPROVED
  REJECTED
  RESUBMITTED
  DISABLED
}

enum FieldReviewStatus {
  PENDING
  APPROVED
  REJECTED
}
```

### Example Data Row

| id | storeId | storeName | storeNameLower | description | categoryIds | logo | banner | url | isHolidayMode | holidayModeStartDate | holidayModeEndDate | status | storeNameReviewStatus | storeNameReviewReasons | storeNameCustomReason | storeNameEditedValue | adminCommands | reviewedBy | reviewedAt | reviewNotes | sellerId | createdAt | updatedAt | submittedAt | approvedAt | rejectedAt | resubmittedAt |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| store789 | PTS-LK-EC-000001 | TechStore LK | techstore lk | Electronics and gadgets store | ["electronics", "gadgets"] | https://cdn.portal.lk/stores/logo789.jpg | https://cdn.portal.lk/stores/banner789.jpg | techstore-lk | false | null | null | APPROVED | APPROVED | [] | null | null | null | admin123 | 2024-11-19T14:30:00.000Z | "Store approved successfully" | seller456 | 2024-11-15T10:00:00.000Z | 2024-11-19T14:30:00.000Z | 2024-11-18T10:00:00.000Z | 2024-11-19T14:30:00.000Z | null | null |

---

### Table: StoreCategory

**Purpose:** Junction table linking stores to categories (many-to-many)

### Schema Structure

| Column Name | Data Type | Constraints | Description |
| --- | --- | --- | --- |
| id | String | PRIMARY KEY, cuid() | Unique junction identifier |
| storeId | String | NOT NULL | Store ID |
| categoryId | String | NOT NULL | Category ID |
| createdAt | DateTime | DEFAULT now() | Creation timestamp |

### Keys & Relationships

- **Primary Key:** `id`
- **Foreign Keys:**
    - `storeId` → Store(id) [CASCADE on delete]
    - `categoryId` → Category(id) [RESTRICT on delete]
- **Unique Constraint:** `(storeId, categoryId)`
- **Indexes:** `storeId`, `categoryId`

### Example Data Row

| id | storeId | categoryId | createdAt |
| --- | --- | --- | --- |
| scat123 | store789 | cat456 | 2024-11-15T10:00:00.000Z |

---

## 🏢 Business Details (Registration Step 2)

### Table: BusinessDetails

**Purpose:** Seller business information with field-level review system

### Schema Structure

| Column Name | Data Type | Constraints | Description |
| --- | --- | --- | --- |
| id | String | PRIMARY KEY, cuid() | Unique business details identifier |
| partnerId | String | UNIQUE | Partner ID |
| storeId | String | UNIQUE | Store ID |
| businessType | BusinessType | NULL | LOCAL_SELLER or COMPANY |
| sellerFullName | String | NULL | Seller full name (LOCAL_SELLER) |
| sellerIdType | IdType | NULL | NIC or PASSPORT |
| sellerNicNumber | String | UNIQUE, NULL | NIC number |
| sellerPassportNumber | String | UNIQUE, NULL | Passport number |
| sellerNicFrontUrl | String | NULL | NIC front image URL |
| sellerNicBackUrl | String | NULL | NIC back image URL |
| sellerPassportUrl | String | NULL | Passport image URL |
| sellerWhatsappNumber | String | UNIQUE, NULL | WhatsApp number |
| sellerWhatsappVerified | Boolean | DEFAULT false | WhatsApp verification |
| legalName | String | UNIQUE, NULL | Company legal name |
| legalForm | String | NULL | Company legal form |
| businessRegistrationNumber | String | UNIQUE, NULL | BRN |
| businessRegistrationCertUrl | String | NULL | BR certificate URL |
| picFullName | String | NULL | Person in charge name |
| picIdType | IdType | NULL | PIC ID type |
| picNicNumber | String | NULL | PIC NIC number |
| picPassportNumber | String | NULL | PIC passport number |
| picNicFrontUrl | String | NULL | PIC NIC front URL |
| picNicBackUrl | String | NULL | PIC NIC back URL |
| picPassportUrl | String | NULL | PIC passport URL |
| businessWhatsappNumber | String | UNIQUE, NULL | Business WhatsApp |
| businessWhatsappVerified | Boolean | DEFAULT false | Business WhatsApp verification |
| status | BusinessDetailsStatus | DEFAULT DISABLED | Status |
| adminCommands | Json | NULL | Legacy admin commands |
| reviewedBy | String | NULL | Admin reviewer ID |
| reviewedAt | DateTime | NULL | Review timestamp |
| reviewNotes | String | NULL | Admin notes |
| sellerId | String | UNIQUE | Seller ID |
| createdAt | DateTime | DEFAULT now() | Creation timestamp |
| updatedAt | DateTime | DEFAULT now(), UPDATED AT | Update timestamp |
| submittedAt | DateTime | NULL | Submission timestamp |
| approvedAt | DateTime | NULL | Approval timestamp |
| rejectedAt | DateTime | NULL | Rejection timestamp |
| resubmittedAt | DateTime | NULL | Resubmission timestamp |

### Keys & Relationships

- **Primary Key:** `id`
- **Unique Keys:** `partnerId`, `storeId`, `sellerId`, `sellerNicNumber`, `sellerPassportNumber`, `businessRegistrationNumber`, `sellerWhatsappNumber`, `legalName`, `businessWhatsappNumber`
- **Foreign Keys:**
    - `sellerId` → SellerAccount(id) [CASCADE on delete]

### Enums

```prisma
enum BusinessType {
  LOCAL_SELLER
  COMPANY
}

enum IdType {
  NIC
  PASSPORT
}

enum BusinessDetailsStatus {
  ACTIVE
  DISABLED
  PENDING
  UNDER_REVIEW
  APPROVED
  REJECTED
  RESUBMITTED
}
```

### Example Data Row

| id | partnerId | storeId | businessType | sellerFullName | sellerIdType | sellerNicNumber | sellerPassportNumber | sellerNicFrontUrl | sellerNicBackUrl | sellerPassportUrl | sellerWhatsappNumber | sellerWhatsappVerified | legalName | legalForm | businessRegistrationNumber | businessRegistrationCertUrl | picFullName | picIdType | picNicNumber | picPassportNumber | picNicFrontUrl | picNicBackUrl | picPassportUrl | businessWhatsappNumber | businessWhatsappVerified | status | adminCommands | reviewedBy | reviewedAt | reviewNotes | sellerId | createdAt | updatedAt | submittedAt | approvedAt | rejectedAt | resubmittedAt |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| biz123 | PP-LK-EC-000001 | PTS-LK-EC-000001 | LOCAL_SELLER | Nimal Fernando | NIC | 901234567V | null | https://cdn.portal.lk/docs/nic-front.jpg | https://cdn.portal.lk/docs/nic-back.jpg | null | +94771234567 | true | null | null | null | null | null | null | null | null | null | null | null | null | false | APPROVED | null | admin123 | 2024-11-19T14:35:00.000Z | "Business details approved" | seller456 | 2024-11-15T10:00:00.000Z | 2024-11-19T14:35:00.000Z | 2024-11-18T11:00:00.000Z | 2024-11-19T14:35:00.000Z | null | null |

---

## 🏦 Bank Details (Registration Step 3)

### Table: BankDetails

**Purpose:** Seller bank account information with verification

### Schema Structure

| Column Name | Data Type | Constraints | Description |
| --- | --- | --- | --- |
| id | String | PRIMARY KEY, cuid() | Unique bank details identifier |
| partnerId | String | UNIQUE | Partner ID |
| storeId | String | UNIQUE | Store ID |
| accountHolderName | String | NULL | Account holder name |
| accountNumber | String | UNIQUE, NULL | Bank account number |
| bankId | String | NULL | Bank ID |
| branchId | String | NULL | Branch ID |
| bankStatementUrl | String | NULL | Bank statement URL |
| status | BankDetailsStatus | DEFAULT DISABLED | Status |
| adminCommands | Json | NULL | Legacy admin commands |
| reviewedBy | String | NULL | Admin reviewer ID |
| reviewedAt | DateTime | NULL | Review timestamp |
| reviewNotes | String | NULL | Admin notes |
| sellerId | String | UNIQUE | Seller ID |
| createdAt | DateTime | DEFAULT now() | Creation timestamp |
| updatedAt | DateTime | DEFAULT now(), UPDATED AT | Update timestamp |
| submittedAt | DateTime | NULL | Submission timestamp |
| approvedAt | DateTime | NULL | Approval timestamp |
| rejectedAt | DateTime | NULL | Rejection timestamp |
| resubmittedAt | DateTime | NULL | Resubmission timestamp |

### Keys & Relationships

- **Primary Key:** `id`
- **Unique Keys:** `partnerId`, `storeId`, `sellerId`, `accountNumber`
- **Foreign Keys:**
    - `bankId` → Bank(id) [RESTRICT on delete]
    - `branchId` → Branch(id) [RESTRICT on delete]
    - `sellerId` → SellerAccount(id) [CASCADE on delete]

### Enums

```prisma
enum BankDetailsStatus {
  ACTIVE
  DISABLED
  PENDING
  UNDER_REVIEW
  APPROVED
  REJECTED
  RESUBMITTED
}
```

### Example Data Row

| id | partnerId | storeId | accountHolderName | accountNumber | bankId | branchId | bankStatementUrl | status | adminCommands | reviewedBy | reviewedAt | reviewNotes | sellerId | createdAt | updatedAt | submittedAt | approvedAt | rejectedAt | resubmittedAt |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| bank123 | PP-LK-EC-000001 | PTS-LK-EC-000001 | Nimal Fernando | 123456789012 | boc001 | boc-col001 | https://cdn.portal.lk/docs/statement.pdf | APPROVED | null | admin123 | 2024-11-19T14:40:00.000Z | "Bank details verified" | seller456 | 2024-11-15T10:00:00.000Z | 2024-11-19T14:40:00.000Z | 2024-11-18T12:00:00.000Z | 2024-11-19T14:40:00.000Z | null | null |

---

## 📍 Address Details (Registration Step 4)

### Table: SellerAddressDetails

**Purpose:** Seller address information for business, warehouse, and returns

### Schema Structure

| Column Name | Data Type | Constraints | Description |
| --- | --- | --- | --- |
| id | String | PRIMARY KEY, cuid() | Unique address identifier |
| partnerId | String | UNIQUE | Partner ID |
| storeId | String | UNIQUE | Store ID |
| businessContactName | String | NULL | Business contact name |
| businessContactNumber | String | NULL | Business contact number |
| businessAddressLine1 | String | NULL | Business address line 1 |
| businessAddressLine2 | String | NULL | Business address line 2 |
| businessCountryId | String | NULL | Business country ID |
| businessProvinceId | String | NULL | Business province ID |
| businessDistrictId | String | NULL | Business district ID |
| businessCityId | String | NULL | Business city ID |
| isWarehouseSameAsBusiness | Boolean | DEFAULT false | Warehouse same as business |
| warehouseContactName | String | NULL | Warehouse contact name |
| warehouseContactNumber | String | NULL | Warehouse contact number |
| warehouseAddressLine1 | String | NULL | Warehouse address line 1 |
| warehouseAddressLine2 | String | NULL | Warehouse address line 2 |
| warehouseCountryId | String | NULL | Warehouse country ID |
| warehouseProvinceId | String | NULL | Warehouse province ID |
| warehouseDistrictId | String | NULL | Warehouse district ID |
| warehouseCityId | String | NULL | Warehouse city ID |
| isReturnSameAsBusiness | Boolean | DEFAULT false | Return same as business |
| returnContactName | String | NULL | Return contact name |
| returnContactNumber | String | NULL | Return contact number |
| returnAddressLine1 | String | NULL | Return address line 1 |
| returnAddressLine2 | String | NULL | Return address line 2 |
| returnCountryId | String | NULL | Return country ID |
| returnProvinceId | String | NULL | Return province ID |
| returnDistrictId | String | NULL | Return district ID |
| returnCityId | String | NULL | Return city ID |
| status | AddressDetailsStatus | DEFAULT DISABLED | Status |
| adminCommands | Json | NULL | Legacy admin commands |
| sellerId | String | UNIQUE | Seller ID |
| createdAt | DateTime | DEFAULT now() | Creation timestamp |
| updatedAt | DateTime | DEFAULT now(), UPDATED AT | Update timestamp |
| submittedAt | DateTime | NULL | Submission timestamp |
| approvedAt | DateTime | NULL | Approval timestamp |
| rejectedAt | DateTime | NULL | Rejection timestamp |

### Keys & Relationships

- **Primary Key:** `id`
- **Unique Keys:** `partnerId`, `storeId`, `sellerId`
- **Foreign Keys:**
    - `businessCountryId` → Country(id) [RESTRICT on delete]
    - `businessProvinceId` → Province(id) [RESTRICT on delete]
    - `businessDistrictId` → District(id) [RESTRICT on delete]
    - `businessCityId` → City(id) [RESTRICT on delete]
    - `warehouseCountryId` → Country(id) [RESTRICT on delete]
    - `warehouseProvinceId` → Province(id) [RESTRICT on delete]
    - `warehouseDistrictId` → District(id) [RESTRICT on delete]
    - `warehouseCityId` → City(id) [RESTRICT on delete]
    - `returnCountryId` → Country(id) [RESTRICT on delete]
    - `returnProvinceId` → Province(id) [RESTRICT on delete]
    - `returnDistrictId` → District(id) [RESTRICT on delete]
    - `returnCityId` → City(id) [RESTRICT on delete]
    - `sellerId` → SellerAccount(id) [CASCADE on delete]

### Enums

```prisma
enum AddressDetailsStatus {
  ACTIVE
  DISABLED
  PENDING
  APPROVED
  REJECTED
}
```

### Example Data Row

| id | partnerId | storeId | businessContactName | businessContactNumber | businessAddressLine1 | businessAddressLine2 | businessCountryId | businessProvinceId | businessDistrictId | businessCityId | isWarehouseSameAsBusiness | warehouseContactName | warehouseContactNumber | warehouseAddressLine1 | warehouseAddressLine2 | warehouseCountryId | warehouseProvinceId | warehouseDistrictId | warehouseCityId | isReturnSameAsBusiness | returnContactName | returnContactNumber | returnAddressLine1 | returnAddressLine2 | returnCountryId | returnProvinceId | returnDistrictId | returnCityId | status | adminCommands | sellerId | createdAt | updatedAt | submittedAt | approvedAt | rejectedAt |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| addr123 | PP-LK-EC-000001 | PTS-LK-EC-000001 | Nimal Fernando | +94771234567 | 123 Main Street | Colombo 01 | LK | WP | CMB | colombo-01 | true | null | null | null | null | null | null | null | null | true | null | null | null | null | null | null | null | null | APPROVED | null | seller456 | 2024-11-15T10:00:00.000Z | 2024-11-19T14:45:00.000Z | 2024-11-18T13:00:00.000Z | 2024-11-19T14:45:00.000Z | null |

---

## 🌍 Master Data (Countries, Banks, Categories)

### Table: Category

**Purpose:** Hierarchical product/service categories

### Schema Structure

| Column Name | Data Type | Constraints | Description |
| --- | --- | --- | --- |
| id | String | PRIMARY KEY, cuid() | Unique category identifier |
| name | String | NOT NULL | Category name |
| slug | String | UNIQUE | URL-friendly slug |
| description | String | NULL | Category description |
| level | Int | NOT NULL | Hierarchy level (1, 2, 3, 4) |
| sortOrder | Int | DEFAULT 0 | Display order |
| isActive | Boolean | DEFAULT true | Active status |
| iconUrl | String | NULL | Icon image URL |
| parentId | String | NULL | Parent category ID |
| createdAt | DateTime | DEFAULT now() | Creation timestamp |
| updatedAt | DateTime | DEFAULT now(), UPDATED AT | Update timestamp |

### Keys & Relationships

- **Primary Key:** `id`
- **Unique Keys:** `slug`
- **Foreign Keys:**
    - `parentId` → Category(id) [CASCADE on delete]
- **Referenced By:** Category(children), StoreCategory(categoryId)

### Example Data Row

| id | name | slug | description | level | sortOrder | isActive | iconUrl | parentId | createdAt | updatedAt |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| cat456 | Electronics | electronics | Electronic devices and accessories | 1 | 1 | true | https://cdn.portal.lk/icons/electronics.png | null | 2024-01-01T00:00:00.000Z | 2024-01-01T00:00:00.000Z |

---

### Table: Bank

**Purpose:** Sri Lankan banks master data

### Schema Structure

| Column Name | Data Type | Constraints | Description |
| --- | --- | --- | --- |
| id | String | PRIMARY KEY, cuid() | Unique bank identifier |
| bankCode | String | UNIQUE | Bank code (e.g., "7010") |
| name | String | NOT NULL | Bank name |
| shortName | String | NULL | Short name |
| swiftCode | String | NULL | SWIFT/BIC code |
| isActive | Boolean | DEFAULT true | Active status |
| sortOrder | Int | DEFAULT 0 | Display order |
| logoUrl | String | NULL | Bank logo URL |
| createdAt | DateTime | DEFAULT now() | Creation timestamp |
| updatedAt | DateTime | DEFAULT now(), UPDATED AT | Update timestamp |

### Keys & Relationships

- **Primary Key:** `id`
- **Unique Keys:** `bankCode`
- **Referenced By:** Branch(bankId), BankDetails(bankId)

### Example Data Row

| id | bankCode | name | shortName | swiftCode | isActive | sortOrder | logoUrl | createdAt | updatedAt |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| boc001 | 7010 | Bank of Ceylon | BOC | BCEYLKLX | true | 1 | https://cdn.portal.lk/banks/boc.png | 2024-01-01T00:00:00.000Z | 2024-01-01T00:00:00.000Z |

---

### Table: Branch

**Purpose:** Bank branches master data

### Schema Structure

| Column Name | Data Type | Constraints | Description |
| --- | --- | --- | --- |
| id | String | PRIMARY KEY, cuid() | Unique branch identifier |
| branchCode | String | NOT NULL | Branch code |
| name | String | NOT NULL | Branch name |
| isActive | Boolean | DEFAULT true | Active status |
| sortOrder | Int | DEFAULT 0 | Display order |
| address | String | NULL | Branch address |
| city | String | NULL | Branch city |
| district | String | NULL | Branch district |
| province | String | NULL | Branch province |
| postalCode | String | NULL | Postal code |
| phoneNumber | String | NULL | Phone number |
| bankId | String | NOT NULL | Bank ID |
| createdAt | DateTime | DEFAULT now() | Creation timestamp |
| updatedAt | DateTime | DEFAULT now(), UPDATED AT | Update timestamp |

### Keys & Relationships

- **Primary Key:** `id`
- **Foreign Keys:**
    - `bankId` → Bank(id) [CASCADE on delete]
- **Unique Constraint:** `(bankId, branchCode)`
- **Referenced By:** BankDetails(branchId)

### Example Data Row

| id | branchCode | name | isActive | sortOrder | address | city | district | province | postalCode | phoneNumber | bankId | createdAt | updatedAt |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| boc-col001 | 1 | Colombo Main Branch | true | 1 | 123 Bank Street | Colombo | Colombo | Western | 00100 | +94112345678 | boc001 | 2024-01-01T00:00:00.000Z | 2024-01-01T00:00:00.000Z |

---

### Table: Country

**Purpose:** Countries master data with Sri Lanka focus

### Schema Structure

| Column Name | Data Type | Constraints | Description |
| --- | --- | --- | --- |
| id | String | PRIMARY KEY, cuid() | Unique country identifier |
| code | String | UNIQUE | ISO 3166-1 alpha-2 |
| iso3 | String | UNIQUE, NULL | ISO 3166-1 alpha-3 |
| numericCode | String | NULL | ISO 3166-1 numeric |
| name | String | NOT NULL | Country name |
| officialName | String | NULL | Official name |
| capital | String | NULL | Capital city |
| currency | String | NULL | Currency code |
| currencyName | String | NULL | Currency name |
| currencySymbol | String | NULL | Currency symbol |
| phoneCode | String | NULL | Phone code |
| region | String | NULL | Geographic region |
| subregion | String | NULL | Geographic subregion |
| flagEmoji | String | NULL | Flag emoji |
| flagUrl | String | NULL | Flag image URL |
| isActive | Boolean | DEFAULT true | Active status |
| sortOrder | Int | DEFAULT 0 | Display order |
| createdAt | DateTime | DEFAULT now() | Creation timestamp |
| updatedAt | DateTime | DEFAULT now(), UPDATED AT | Update timestamp |

### Keys & Relationships

- **Primary Key:** `id`
- **Unique Keys:** `code`, `iso3`
- **Referenced By:** Province(countryId), User(nationalityId), SellerAddressDetails (multiple)

### Example Data Row

| id | code | iso3 | numericCode | name | officialName | capital | currency | currencyName | currencySymbol | phoneCode | region | subregion | flagEmoji | flagUrl | isActive | sortOrder | createdAt | updatedAt |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| LK | LK | LKA | 144 | Sri Lanka | Democratic Socialist Republic of Sri Lanka | Sri Jayawardenepura Kotte | LKR | Sri Lankan Rupee | Rs | +94 | Asia | Southern Asia | 🇱🇰 | https://cdn.portal.lk/flags/lk.png | true | 1 | 2024-01-01T00:00:00.000Z | 2024-01-01T00:00:00.000Z |

---

### Table: Province

**Purpose:** Sri Lankan provinces master data

### Schema Structure

| Column Name | Data Type | Constraints | Description |
| --- | --- | --- | --- |
| id | String | PRIMARY KEY, cuid() | Unique province identifier |
| code | String | NOT NULL | Province code |
| name | String | NOT NULL | Province name |
| nameLocal | String | NULL | Local language name |
| nameTamil | String | NULL | Tamil name |
| isActive | Boolean | DEFAULT true | Active status |
| sortOrder | Int | DEFAULT 0 | Display order |
| countryId | String | NOT NULL | Country ID |
| createdAt | DateTime | DEFAULT now() | Creation timestamp |
| updatedAt | DateTime | DEFAULT now(), UPDATED AT | Update timestamp |

### Keys & Relationships

- **Primary Key:** `id`
- **Foreign Keys:**
    - `countryId` → Country(id) [CASCADE on delete]
- **Unique Constraint:** `(countryId, code)`
- **Referenced By:** District(provinceId), SellerAddressDetails (multiple)

### Example Data Row

| id | code | name | nameLocal | nameTamil | isActive | sortOrder | countryId | createdAt | updatedAt |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| WP | WP | Western | බස්නාහිර | மேல் மாகாணம் | true | 1 | LK | 2024-01-01T00:00:00.000Z | 2024-01-01T00:00:00.000Z |

---

### Table: District

**Purpose:** Sri Lankan districts master data

### Schema Structure

| Column Name | Data Type | Constraints | Description |
| --- | --- | --- | --- |
| id | String | PRIMARY KEY, cuid() | Unique district identifier |
| code | String | NOT NULL | District code |
| name | String | NOT NULL | District name |
| nameLocal | String | NULL | Local language name |
| nameTamil | String | NULL | Tamil name |
| isActive | Boolean | DEFAULT true | Active status |
| sortOrder | Int | DEFAULT 0 | Display order |
| provinceId | String | NOT NULL | Province ID |
| createdAt | DateTime | DEFAULT now() | Creation timestamp |
| updatedAt | DateTime | DEFAULT now(), UPDATED AT | Update timestamp |

### Keys & Relationships

- **Primary Key:** `id`
- **Foreign Keys:**
    - `provinceId` → Province(id) [CASCADE on delete]
- **Unique Constraint:** `(provinceId, code)`
- **Referenced By:** City(districtId), SellerAddressDetails (multiple)

### Example Data Row

| id | code | name | nameLocal | nameTamil | postalCode | latitude | longitude | isActive | sortOrder | districtId | createdAt | updatedAt |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| CMB | CMB | Colombo | කොළඹ | கொழும்பு | 00100 | 6.9271 | 79.8612 | true | 1 | CMB | 2024-01-01T00:00:00.000Z | 2024-01-01T00:00:00.000Z |

---

### Table: City

**Purpose:** Sri Lankan cities/towns master data

### Schema Structure

| Column Name | Data Type | Constraints | Description |
| --- | --- | --- | --- |
| id | String | PRIMARY KEY, cuid() | Unique city identifier |
| code | String | NULL | City/postal code |
| name | String | NOT NULL | City name |
| nameLocal | String | NULL | Local language name |
| nameTamil | String | NULL | Tamil name |
| postalCode | String | NULL | Postal/ZIP code |
| latitude | Float | NULL | GPS latitude |
| longitude | Float | NULL | GPS longitude |
| isActive | Boolean | DEFAULT true | Active status |
| sortOrder | Int | DEFAULT 0 | Display order |
| districtId | String | NOT NULL | District ID |
| createdAt | DateTime | DEFAULT now() | Creation timestamp |
| updatedAt | DateTime | DEFAULT now(), UPDATED AT | Update timestamp |

### Keys & Relationships

- **Primary Key:** `id`
- **Foreign Keys:**
    - `districtId` → District(id) [CASCADE on delete]
- **Unique Constraint:** `(districtId, name)`
- **Referenced By:** SellerAddressDetails (multiple)

### Example Data Row

| id | code | name | nameLocal | nameTamil | postalCode | latitude | longitude | isActive | sortOrder | districtId | createdAt | updatedAt |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| colombo-01 | COL01 | Colombo 01 - Fort | කොළඹ 01 - කොටුව | கொழும்பு 01 - கோட்டை | 00100 | 6.9271 | 79.8612 | true | 1 | CMB | 2024-01-01T00:00:00.000Z | 2024-01-01T00:00:00.000Z |

---

## 📊 Entity Relationship Diagram (ERD) Summary

```
┌─────────────────────────────────────────────────────────────────────────┐
│                    PORTAL E-COMMERCE PLATFORM ERD                       │
└─────────────────────────────────────────────────────────────────────────┘

AdminUser (1) ─────┬──────── (M) SellerReview
│
├──────── (M) SellerAccount ──────┬──── (1) Store ──── (M) StoreCategory ──── (1) Category
│ │ │ │ │
│ │ │ │ └──── (M) Category (hierarchical)
│ │ │ │
│ │ │ ├──── (1) BusinessDetails
│ │ │ │
│ │ │ ├──── (1) BankDetails ──── (1) Bank ──── (M) Branch
│ │ │ │
│ │ │ └──── (1) SellerAddressDetails ────┬──── (1) Country
│ │ │ │ │
│ │ │ │ ├──── (1) Province ──── (M) District ──── (M) City
│ │ │ │ │
│ │ │ │ └──── (M) [Warehouse & Return addresses]
│ │ │
│ │ ├──── (M) SellerOtp
│ │ │
│ │ └──── (M) SellerVerification
│
├──────── (M) User ─────┬──── (1) Country (nationality)
│ │
│ └──── (M) Otp
│
└──────── (M) Master Data:
           ├── Category (hierarchical)
           ├── Bank ──── Branch
           └── Country ─── Province ─── District ─── City
```