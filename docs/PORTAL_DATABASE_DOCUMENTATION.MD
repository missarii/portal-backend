# Portal Database Documentation

## Table of Contents

1. [User Management (Buyers/Consumers)](#user-management-buyersconsumers)
2. [Admin Management](#admin-management)
3. [Seller/Partner Management](#sellerpartner-management)
4. [Store Management](#store-management)
5. [Business Details](#business-details)
6. [Bank Details](#bank-details)
7. [Address Details](#address-details)
8. [Master Data](#master-data)
9. [Media Center](#media-center)
10. [Product Management](#product-management)

---

## **👥 User Management (Buyers/Consumers)**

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
| timezone | String | DEFAULT Asia/Colombo | User timezone |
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
- **Foreign Keys:** `nationalityId` → Country (`id`)
- **Referenced By:** Otp (`userId`)

### **Enums**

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
| abc123 | PL-USER-LK-000001 | Nimal Perera | nimal_p | [nimal@email.com](mailto:nimal@email.com) | +94771234567 | true | +94771234567 | true | true | $2b$10$... | $2b$10$... | 1990-05-15T00:00:00.000Z | MALE | LK | https://cdn.portal.lk/users/abc123.jpg | 2024-01-10T08:30:00.000Z | 2024-11-19T14:22:00.000Z | ACTIVE | PASSWORD | null | {"language": "si", "notifications": true, "darkMode": false} | Asia/Colombo | true | 2024-01-10T08:30:00.000Z | null | null | null | null | null | null |

---

### **Table: Otp**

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
    - `userId` → User(`id`) [CASCADE on delete]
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

## **🛡️ Admin Management**

### **Table: AdminUser**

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
- **Referenced By:** SellerReview(`adminId`)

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
| admin123 | AD-LK-000001 | [admin@portal.lk](mailto:admin@portal.lk) | +94770000000 | Portal Admin | $2b$10$... | $2b$10$... | SUPER_ADMIN | ["*"] | true | 0 | null | 2024-11-19T14:22:00.000Z | 2024-01-01T00:00:00.000Z | false | 2024-01-01T00:00:00.000Z | 2024-11-19T14:22:00.000Z | null |

---

### **Table: SellerReview**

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

### **Enums**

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

### **Table: RejectionReason**

**Purpose:** Stores configurable rejection reasons for admin reviews

### Schema Structure

| Column Name | Data Type | Constraints | Description |
| --- | --- | --- | --- |
| id | String | PRIMARY KEY, cuid() | Unique identifier |
| section | RejectionReasonSection | NOT NULL | Section this reason applies to |
| fieldName | String | NOT NULL | Field name (e.g., 'storeName', 'nicFront') |
| code | String | NULL | Reason code |
| label | String | NOT NULL | Human-readable label |
| isActive | Boolean | DEFAULT true | Active status |
| createdAt | DateTime | DEFAULT now() | Creation timestamp |
| createdByAdminId | String | NULL | Admin who created this reason |

### Keys & Relationships

- **Primary Key:** `id`
- **Unique Constraint:** (`section`, `fieldName`, `code`)
- **Indexes:** `section`, `fieldName`

### **Enums**

```prisma
enum RejectionReasonSection {
  STORE
  BUSINESS_DETAILS
  BANK_DETAILS
}
```

### Example Data Row

| id | section | fieldName | code | label | isActive | createdAt | createdByAdminId |
| --- | --- | --- | --- | --- | --- | --- | --- |
| rr123 | STORE | storeName | INAPPROPRIATE | "Contains inappropriate content" | true | 2024-01-01T00:00:00.000Z | admin123 |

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
| lastReminderSentAt | DateTime | NULL | When last reminder was sent (7-day cooldown) |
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
- **Referenced By:** SellerOtp(`sellerId`), SellerVerification(`sellerId`), Store(`sellerId`), BusinessDetails(`sellerId`), BankDetails(`sellerId`), SellerAddressDetails(`sellerId`), SellerReview(`sellerId`), MediaFolder(`sellerId`), MediaFile(`sellerId`), Product(`sellerId`)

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

| id | partnerId | email | mobile | mobileVerified | emailVerified | passwordHash | salt | isRegistrationComplete | createdAt | lastLoginAt | status | authMethod | socialLoginId | termsAccepted | termsAcceptedAt | timezone | registrationStatus | claimedBy | claimedByName | claimedAt | lastReminderSentAt | failedLoginAttempts | lockedUntil | lastPasswordChangeAt | passwordResetRequired | pendingEmail | pendingEmailChangeExpiresAt | pendingMobile | pendingMobileChangeExpiresAt |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| seller456 | PP-LK-EC-000001 | [seller@store.lk](mailto:seller@store.lk) | +94771234567 | true | true | $2b$10$... | $2b$10$... | false | 2024-11-15T10:00:00.000Z | 2024-11-19T14:22:00.000Z | ACTIVE | PASSWORD | null | true | 2024-11-15T10:00:00.000Z | Asia/Colombo | PENDING | admin123 | Portal Admin | 2024-11-19T14:00:00.000Z | null | 0 | null | 2024-11-15T10:00:00.000Z | false | null | null | null | null |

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
- **Foreign Keys:** `sellerId` → SellerAccount(`id`) [CASCADE on delete]
- **Indexes:** `identifier`, `verified`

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
- **Foreign Keys:** `sellerId` → SellerAccount(`id`) [CASCADE on delete]
- **Indexes:** `sellerId`, `verificationType`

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
| holidayModeAutoEnabled | Boolean | DEFAULT false | Auto-activated due to 180 days inactivity |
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
| storeNameLastUpdatedAt | DateTime | NULL | When store name was last updated (approved) |
| storeNameCanUpdateAfter | DateTime | NULL | Calculated: lastUpdatedAt + 180 days |
| pendingStoreName | String | NULL | Pending store name change |
| pendingStoreNameUrl | String | NULL | Pending store URL |
| pendingStoreNameOriginalName | String | NULL | Original name before change |
| pendingStoreNameSubmittedAt | DateTime | NULL | Pending change submitted timestamp |
| pendingStoreNameReviewStatus | FieldReviewStatus | NULL | Pending change review status |
| pendingStoreNameReviewReasons | String[] | DEFAULT [] | Pending change rejection reasons |
| pendingStoreNameCustomReason | String | NULL | Pending change custom reason |
| pendingStoreNameReviewedAt | DateTime | NULL | Pending change reviewed timestamp |
| pendingStoreNameReviewedBy | String | NULL | Admin ID who reviewed pending change |
| pendingStoreNameAutoRevertAt | DateTime | NULL | 48 hours after rejection |

### Keys & Relationships

- **Primary Key:** `id`
- **Unique Keys:** `storeId`, `sellerId`
- **Foreign Keys:** `sellerId` → SellerAccount(`id`) [CASCADE on delete]
- **Referenced By:** StoreCategory(`storeId`)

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

| id | storeId | storeName | storeNameLower | description | categoryIds | logo | banner | url | isHolidayMode | holidayModeStartDate | holidayModeEndDate | holidayModeAutoEnabled | status | storeNameReviewStatus | storeNameReviewReasons | storeNameCustomReason | storeNameEditedValue | adminCommands | reviewedBy | reviewedAt | reviewNotes | sellerId | createdAt | updatedAt | submittedAt | approvedAt | rejectedAt | resubmittedAt | storeNameLastUpdatedAt | storeNameCanUpdateAfter | pendingStoreName | pendingStoreNameUrl | pendingStoreNameOriginalName | pendingStoreNameSubmittedAt | pendingStoreNameReviewStatus | pendingStoreNameReviewReasons | pendingStoreNameCustomReason | pendingStoreNameReviewedAt | pendingStoreNameReviewedBy | pendingStoreNameAutoRevertAt |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| store789 | PTS-LK-EC-000001 | TechStore LK | techstore lk | Electronics and gadgets store | ["electronics", "gadgets"] | https://cdn.portal.lk/stores/logo789.jpg | https://cdn.portal.lk/stores/banner789.jpg | techstore-lk | false | null | null | false | APPROVED | APPROVED | [] | null | null | null | admin123 | 2024-11-19T14:30:00.000Z | "Store approved successfully" | seller456 | 2024-11-15T10:00:00.000Z | 2024-11-19T14:30:00.000Z | 2024-11-18T10:00:00.000Z | 2024-11-19T14:30:00.000Z | null | null | 2024-11-19T14:30:00.000Z | 2025-05-18T14:30:00.000Z | null | null | null | null | null | [] | null | null | null | null |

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
    - storeId → Store(`id`) [CASCADE on delete]
    - categoryId → Category(`id`) [RESTRICT on delete]
- **Unique Constraint:** (`storeId`, `categoryId`)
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
| sellerFullNameReviewStatus | FieldReviewStatus | NULL | Field review status |
| sellerFullNameReviewReasons | String[] | NOT NULL | Rejection reasons |
| sellerFullNameCustomReason | String | NULL | Custom rejection reason |
| sellerNicNumberReviewStatus | FieldReviewStatus | NULL | Field review status |
| sellerNicNumberReviewReasons | String[] | NOT NULL | Rejection reasons |
| sellerNicNumberCustomReason | String | NULL | Custom rejection reason |
| sellerPassportNumberReviewStatus | FieldReviewStatus | NULL | Field review status |
| sellerPassportNumberReviewReasons | String[] | NOT NULL | Rejection reasons |
| sellerPassportNumberCustomReason | String | NULL | Custom rejection reason |
| sellerNicFrontReviewStatus | FieldReviewStatus | NULL | Field review status |
| sellerNicFrontReviewReasons | String[] | NOT NULL | Rejection reasons |
| sellerNicFrontCustomReason | String | NULL | Custom rejection reason |
| sellerNicBackReviewStatus | FieldReviewStatus | NULL | Field review status |
| sellerNicBackReviewReasons | String[] | NOT NULL | Rejection reasons |
| sellerNicBackCustomReason | String | NULL | Custom rejection reason |
| sellerPassportReviewStatus | FieldReviewStatus | NULL | Field review status |
| sellerPassportReviewReasons | String[] | NOT NULL | Rejection reasons |
| sellerPassportCustomReason | String | NULL | Custom rejection reason |
| legalNameReviewStatus | FieldReviewStatus | NULL | Field review status |
| legalNameReviewReasons | String[] | NOT NULL | Rejection reasons |
| legalNameCustomReason | String | NULL | Custom rejection reason |
| legalFormReviewStatus | FieldReviewStatus | NULL | Field review status |
| legalFormReviewReasons | String[] | NOT NULL | Rejection reasons |
| legalFormCustomReason | String | NULL | Custom rejection reason |
| businessRegNumberReviewStatus | FieldReviewStatus | NULL | Field review status |
| businessRegNumberReviewReasons | String[] | NOT NULL | Rejection reasons |
| businessRegNumberCustomReason | String | NULL | Custom rejection reason |
| businessRegCertReviewStatus | FieldReviewStatus | NULL | Field review status |
| businessRegCertReviewReasons | String[] | NOT NULL | Rejection reasons |
| businessRegCertCustomReason | String | NULL | Custom rejection reason |
| picFullNameReviewStatus | FieldReviewStatus | NULL | Field review status |
| picFullNameReviewReasons | String[] | NOT NULL | Rejection reasons |
| picFullNameCustomReason | String | NULL | Custom rejection reason |
| picNicNumberReviewStatus | FieldReviewStatus | NULL | Field review status |
| picNicNumberReviewReasons | String[] | NOT NULL | Rejection reasons |
| picNicNumberCustomReason | String | NULL | Custom rejection reason |
| picPassportNumberReviewStatus | FieldReviewStatus | NULL | Field review status |
| picPassportNumberReviewReasons | String[] | NOT NULL | Rejection reasons |
| picPassportNumberCustomReason | String | NULL | Custom rejection reason |
| picNicFrontReviewStatus | FieldReviewStatus | NULL | Field review status |
| picNicFrontReviewReasons | String[] | NOT NULL | Rejection reasons |
| picNicFrontCustomReason | String | NULL | Custom rejection reason |
| picNicBackReviewStatus | FieldReviewStatus | NULL | Field review status |
| picNicBackReviewReasons | String[] | NOT NULL | Rejection reasons |
| picNicBackCustomReason | String | NULL | Custom rejection reason |
| picPassportReviewStatus | FieldReviewStatus | NULL | Field review status |
| picPassportReviewReasons | String[] | NOT NULL | Rejection reasons |
| picPassportCustomReason | String | NULL | Custom rejection reason |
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
| companyInfoLastUpdatedAt | DateTime | NULL | When company info was last updated |
| companyInfoCanUpdateAfter | DateTime | NULL | Calculated: lastUpdatedAt + 24 hours |
| picLastUpdatedAt | DateTime | NULL | When PIC was last updated |
| picCanUpdateAfter | DateTime | NULL | Calculated: lastUpdatedAt + 24 hours |
| sellerInfoLastUpdatedAt | DateTime | NULL | When seller info was last updated |
| sellerInfoCanUpdateAfter | DateTime | NULL | Calculated: lastUpdatedAt + 24 hours |
| businessTypeLastUpdatedAt | DateTime | NULL | When business type was last changed |
| businessTypeCanUpdateAfter | DateTime | NULL | Calculated: lastUpdatedAt + 24 hours |
| pendingLegalName | String | NULL | Pending company name change |
| pendingLegalForm | String | NULL | Pending legal form change |
| pendingBusinessRegistrationNumber | String | NULL | Pending BRN change |
| pendingBusinessRegistrationCertUrl | String | NULL | Pending cert URL change |
| pendingCompanyInfoSubmittedAt | DateTime | NULL | Pending company info submitted |
| pendingCompanyInfoReviewStatus | FieldReviewStatus | NULL | Pending company info review status |
| pendingCompanyInfoReviewReasons | String[] | DEFAULT [] | Pending company info rejection reasons |
| pendingCompanyInfoCustomReason | String | NULL | Pending company info custom reason |
| pendingCompanyInfoReviewedAt | DateTime | NULL | Pending company info reviewed timestamp |
| pendingCompanyInfoReviewedBy | String | NULL | Admin who reviewed pending company info |
| pendingCompanyInfoAutoRevertAt | DateTime | NULL | Auto-revert timestamp (48 hours) |
| pendingPicFullName | String | NULL | Pending PIC name change |
| pendingPicIdType | IdType | NULL | Pending PIC ID type change |
| pendingPicNicNumber | String | NULL | Pending PIC NIC change |
| pendingPicPassportNumber | String | NULL | Pending PIC passport change |
| pendingPicNicFrontUrl | String | NULL | Pending PIC NIC front URL |
| pendingPicNicBackUrl | String | NULL | Pending PIC NIC back URL |
| pendingPicPassportUrl | String | NULL | Pending PIC passport URL |
| pendingPicSubmittedAt | DateTime | NULL | Pending PIC submitted |
| pendingPicReviewStatus | FieldReviewStatus | NULL | Pending PIC review status |
| pendingPicReviewReasons | String[] | DEFAULT [] | Pending PIC rejection reasons |
| pendingPicCustomReason | String | NULL | Pending PIC custom reason |
| pendingPicReviewedAt | DateTime | NULL | Pending PIC reviewed timestamp |
| pendingPicReviewedBy | String | NULL | Admin who reviewed pending PIC |
| pendingPicAutoRevertAt | DateTime | NULL | Auto-revert timestamp (48 hours) |
| pendingSellerFullName | String | NULL | Pending seller name change |
| pendingSellerIdType | IdType | NULL | Pending seller ID type change |
| pendingSellerNicNumber | String | NULL | Pending seller NIC change |
| pendingSellerPassportNumber | String | NULL | Pending seller passport change |
| pendingSellerNicFrontUrl | String | NULL | Pending seller NIC front URL |
| pendingSellerNicBackUrl | String | NULL | Pending seller NIC back URL |
| pendingSellerPassportUrl | String | NULL | Pending seller passport URL |
| pendingSellerInfoSubmittedAt | DateTime | NULL | Pending seller info submitted |
| pendingSellerInfoReviewStatus | FieldReviewStatus | NULL | Pending seller info review status |
| pendingSellerInfoReviewReasons | String[] | DEFAULT [] | Pending seller info rejection reasons |
| pendingSellerInfoCustomReason | String | NULL | Pending seller info custom reason |
| pendingSellerInfoReviewedAt | DateTime | NULL | Pending seller info reviewed timestamp |
| pendingSellerInfoReviewedBy | String | NULL | Admin who reviewed pending seller info |
| pendingSellerInfoAutoRevertAt | DateTime | NULL | Auto-revert timestamp (48 hours) |
| pendingBusinessType | BusinessType | NULL | Pending business type change |
| pendingBusinessTypeSubmittedAt | DateTime | NULL | Pending business type submitted |
| pendingBusinessTypeReviewStatus | FieldReviewStatus | NULL | Pending business type review status |
| pendingBusinessTypeReviewReasons | String[] | DEFAULT [] | Pending business type rejection reasons |
| pendingBusinessTypeCustomReason | String | NULL | Pending business type custom reason |
| pendingBusinessTypeReviewedAt | DateTime | NULL | Pending business type reviewed timestamp |
| pendingBusinessTypeReviewedBy | String | NULL | Admin who reviewed pending business type |
| pendingBusinessTypeAutoRevertAt | DateTime | NULL | Auto-revert timestamp (48 hours) |

### Keys & Relationships

- **Primary Key:** `id`
- **Unique Keys:** `partnerId`, `storeId`, `sellerId`, `sellerNicNumber`, `sellerPassportNumber`, `businessRegistrationNumber`, `sellerWhatsappNumber`, `legalName`, `businessWhatsappNumber`
- **Foreign Keys:** `sellerId` → SellerAccount(`id`) [CASCADE on delete]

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

_Due to the extensive number of columns, please refer to the schema structure above. A typical row would contain all the fields with appropriate values based on business type (LOCAL_SELLER or COMPANY)._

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
| accountHolderNameReviewStatus | FieldReviewStatus | NULL | Field review status |
| accountHolderNameReviewReasons | String[] | NOT NULL | Rejection reasons |
| accountHolderNameCustomReason | String | NULL | Custom rejection reason |
| accountNumberReviewStatus | FieldReviewStatus | NULL | Field review status |
| accountNumberReviewReasons | String[] | NOT NULL | Rejection reasons |
| accountNumberCustomReason | String | NULL | Custom rejection reason |
| bankNameReviewStatus | FieldReviewStatus | NULL | Field review status |
| bankNameReviewReasons | String[] | NOT NULL | Rejection reasons |
| bankNameCustomReason | String | NULL | Custom rejection reason |
| branchNameReviewStatus | FieldReviewStatus | NULL | Field review status |
| branchNameReviewReasons | String[] | NOT NULL | Rejection reasons |
| branchNameCustomReason | String | NULL | Custom rejection reason |
| bankStatementReviewStatus | FieldReviewStatus | NULL | Field review status |
| bankStatementReviewReasons | String[] | NOT NULL | Rejection reasons |
| bankStatementCustomReason | String | NULL | Custom rejection reason |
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
| bankDetailsLastUpdatedAt | DateTime | NULL | When bank details were last updated |
| bankDetailsCanUpdateAfter | DateTime | NULL | Calculated: lastUpdatedAt + 24 hours |
| pendingAccountHolderName | String | NULL | Pending account holder name change |
| pendingAccountNumber | String | NULL | Pending account number change |
| pendingBankId | String | NULL | Pending bank change |
| pendingBranchId | String | NULL | Pending branch change |
| pendingBankStatementUrl | String | NULL | Pending statement URL change |
| pendingBankDetailsSubmittedAt | DateTime | NULL | Pending bank details submitted |
| pendingBankDetailsReviewStatus | FieldReviewStatus | NULL | Pending bank details review status |
| pendingBankDetailsReviewReasons | String[] | DEFAULT [] | Pending bank details rejection reasons |
| pendingBankDetailsCustomReason | String | NULL | Pending bank details custom reason |
| pendingBankDetailsReviewedAt | DateTime | NULL | Pending bank details reviewed timestamp |
| pendingBankDetailsReviewedBy | String | NULL | Admin who reviewed pending bank details |
| pendingBankDetailsAutoRevertAt | DateTime | NULL | Auto-revert timestamp (48 hours) |

### Keys & Relationships

- **Primary Key:** `id`
- **Unique Keys:** `partnerId`, `storeId`, `sellerId`, `accountNumber`
- **Foreign Keys:**
    - `bankId` → Bank(`id`) [RESTRICT on delete]
    - `branchId` → Branch(`id`) [RESTRICT on delete]
    - `sellerId` → SellerAccount(`id`) [CASCADE on delete]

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
    - Multiple fields → `Country`, `Province`, `District`, `City` (RESTRICT on delete)
    - `sellerId` → SellerAccount(`id`) [CASCADE on delete]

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
- **Foreign Keys:** `parentId` → Category(`id`) [CASCADE on delete]
- **Referenced By:** Category(`children`), StoreCategory(`categoryId`), Product (Level 1, 2, 3), CategorySpecification(`categoryId`)

### Example Data Row

| id | name | slug | description | level | sortOrder | isActive | iconUrl | parentId | createdAt | updatedAt |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| cat456 | Electronics | electronics | Electronic devices and accessories | 1 | 1 | true | https://cdn.portal.lk/icons/electronics.png | null | 2024-01-01T00:00:00.000Z | 2024-01-01T00:00:00.000Z |

---

### Table: CategorySpecification

**Purpose:** Stores specifications for Level 3 categories with suggested values

### Schema Structure

| Column Name | Data Type | Constraints | Description |
| --- | --- | --- | --- |
| id | String | PRIMARY KEY, cuid() | Unique specification identifier |
| categoryId | String | NOT NULL | Category ID (Level 3) |
| name | String | NOT NULL | Specification name (e.g., "Brand", "RAM") |
| values | String[] | NOT NULL | Suggested values (e.g., ["Apple", "Samsung"]) |
| sortOrder | Int | DEFAULT 0 | Display order |
| isActive | Boolean | DEFAULT true | Active status |
| createdAt | DateTime | DEFAULT now() | Creation timestamp |
| updatedAt | DateTime | DEFAULT now(), UPDATED AT | Update timestamp |

### Keys & Relationships

- **Primary Key:** `id`
- **Foreign Keys:** `categoryId` → Category(`id`) [CASCADE on delete]
- **Unique Constraint:** (`categoryId`, `name`)
- **Indexes:** `categoryId`

### Example Data Row

| id | categoryId | name | values | sortOrder | isActive | createdAt | updatedAt |
| --- | --- | --- | --- | --- | --- | --- | --- |
| spec123 | cat-smartphones | Brand | ["Apple", "Samsung", "Huawei", "Xiaomi"] | 1 | true | 2024-01-01T00:00:00.000Z | 2024-01-01T00:00:00.000Z |

---

### Table: Brand

**Purpose:** Product brands master data

### Schema Structure

| Column Name | Data Type | Constraints | Description |
| --- | --- | --- | --- |
| id | String | PRIMARY KEY, cuid() | Unique brand identifier |
| name | String | UNIQUE | Brand name |
| logoUrl | String | NULL | Brand logo URL |
| isActive | Boolean | DEFAULT true | Active status |
| sortOrder | Int | DEFAULT 0 | Display order |
| createdAt | DateTime | DEFAULT now() | Creation timestamp |
| updatedAt | DateTime | DEFAULT now(), UPDATED AT | Update timestamp |

### Keys & Relationships

- **Primary Key:** `id`
- **Unique Keys:** `name`
- **Referenced By:** Product(`brandId`)

### Example Data Row

| id | name | logoUrl | isActive | sortOrder | createdAt | updatedAt |
| --- | --- | --- | --- | --- | --- | --- |
| brand123 | Apple | https://cdn.portal.lk/brands/apple.png | true | 1 | 2024-01-01T00:00:00.000Z | 2024-01-01T00:00:00.000Z |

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
- **Referenced By:** Branch(`bankId`), BankDetails(`bankId`)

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
- **Foreign Keys:** `bankId` → Bank(`id`) [CASCADE on delete]
- **Unique Constraint:** (`bankId`, `branchCode`)
- **Referenced By:** BankDetails(`branchId`)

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
- **Referenced By:** Province(`countryId`), User(`nationalityId`), SellerAddressDetails (`multiple`), Product(`importCountryId`)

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
- **Foreign Keys:** `countryId` → Country(`id`) [CASCADE on delete]
- **Unique Constraint:** (`countryId`, `code`)
- **Referenced By:** District(`provinceId`), SellerAddressDetails (`multiple`)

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
- **Foreign Keys:** `provinceId` → Province(`id`) [CASCADE on delete]
- **Unique Constraint:** (`provinceId`, `code`)
- **Referenced By:** City(`districtId`), SellerAddressDetails (`multiple`)

### Example Data Row

| id | code | name | nameLocal | nameTamil | isActive | sortOrder | provinceId | createdAt | updatedAt |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| CMB | CMB | Colombo | කොළඹ | கொழும்பு | true | 1 | WP | 2024-01-01T00:00:00.000Z | 2024-01-01T00:00:00.000Z |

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
- **Foreign Keys:** `districtId` → District(`id`) [CASCADE on delete]
- **Unique Constraint:** (`districtId`, `name`)
- **Referenced By:** SellerAddressDetails (`multiple`)

### Example Data Row

| id | code | name | nameLocal | nameTamil | postalCode | latitude | longitude | isActive | sortOrder | districtId | createdAt | updatedAt |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| colombo-01 | COL01 | Colombo 01 - Fort | කොළඹ 01 - කොටුව | கொழும்பு 01 - கோட்டை | 00100 | 6.9271 | 79.8612 | true | 1 | CMB | 2024-01-01T00:00:00.000Z | 2024-01-01T00:00:00.000Z |

---

## 📁 Media Center

### Table: MediaFolder

**Purpose:** Hierarchical folder structure for seller media organization

### Schema Structure

| Column Name | Data Type | Constraints | Description |
| --- | --- | --- | --- |
| id | String | PRIMARY KEY, cuid() | Unique folder identifier |
| folderId | String | UNIQUE | Folder ID (MF-LK-EC-XXXXXXXX) |
| name | String | NOT NULL | Folder name (max 50 chars) |
| description | String | NULL | Optional folder description |
| parentId | String | NULL | Parent folder ID (for hierarchy) |
| sellerId | String | NOT NULL | Seller ID (owner) |
| isPublic | Boolean | DEFAULT false | If true, files can be used in products |
| sortOrder | Int | DEFAULT 0 | Display order |
| createdAt | DateTime | DEFAULT now() | Creation timestamp |
| updatedAt | DateTime | DEFAULT now(), UPDATED AT | Update timestamp |

### Keys & Relationships

- **Primary Key:** `id`
- **Unique Keys:** `folderId`
- **Foreign Keys:**
    - `parentId` → MediaFolder(`id`) [CASCADE on delete]
    - `sellerId` → SellerAccount(`id`) [CASCADE on delete]
- **Unique Constraint:** (`sellerId`, `name`, `parentId`)
- **Referenced By:** MediaFolder(`children`), MediaFile(`folderId`)

### Example Data Row

| id | folderId | name | description | parentId | sellerId | isPublic | sortOrder | createdAt | updatedAt |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| mf123 | MF-LK-EC-000001 | Product Images | Main product images folder | null | seller456 | true | 1 | 2024-01-01T00:00:00.000Z | 2024-01-01T00:00:00.000Z |

---

### Table: MediaFile

**Purpose:** Stores media files (images/videos) uploaded by sellers

### Schema Structure

| Column Name | Data Type | Constraints | Description |
| --- | --- | --- | --- |
| id | String | PRIMARY KEY, cuid() | Unique file identifier |
| fileId | String | UNIQUE | File ID (MFL-LK-EC-XXXXXXXX) |
| originalName | String | NOT NULL | Original filename |
| fileName | String | NOT NULL | Generated filename on S3 |
| fileSize | Int | NOT NULL | File size in bytes |
| mimeType | String | NOT NULL | MIME type (image/jpeg, video/mp4, etc.) |
| fileType | MediaFileType | NOT NULL | IMAGE or VIDEO |
| s3Key | String | NOT NULL | S3 object key |
| s3Url | String | NOT NULL | Full S3 URL |
| s3Region | String | DEFAULT "ap-southeast-1" | S3 region |
| s3Bucket | String | DEFAULT "portal-lk-bucket" | S3 bucket name |
| width | Int | NULL | Image/video width in pixels |
| height | Int | NULL | Image/video height in pixels |
| duration | Int | NULL | Video duration in seconds |
| sellerId | String | NOT NULL | Seller ID (owner) |
| folderId | String | NULL | Folder ID (can be null for root) |
| isPublic | Boolean | DEFAULT false | If true, can be used in products |
| isUsedInProducts | Boolean | DEFAULT false | Track if file is being used |
| usageCount | Int | DEFAULT 0 | How many times used in products |
| processingStatus | FileProcessingStatus | DEFAULT PENDING | File processing status |
| processingError | String | NULL | Error message if processing failed |
| thumbnailUrl | String | NULL | Thumbnail S3 URL |
| thumbnailS3Key | String | NULL | Thumbnail S3 key |
| tags | String[] | NOT NULL | Array of tags for search |
| altText | String | NULL | Alt text for accessibility |
| createdAt | DateTime | DEFAULT now() | Creation timestamp |
| updatedAt | DateTime | DEFAULT now(), UPDATED AT | Update timestamp |
| lastAccessedAt | DateTime | NULL | Track when file was last accessed |

### Keys & Relationships

- **Primary Key:** `id`
- **Unique Keys:** `fileId`
- **Foreign Keys:**
    - `sellerId` → SellerAccount(`id`) [CASCADE on delete]
    - `folderId` → MediaFolder(`id`) [SET NULL on delete]
- **Referenced By:** ProductImage(`mediaFileId`), Product(`videoFileId`), Product(`sizeGuideImageId`), VariantOptionImage(`mediaFileId`)

### **Enums**

```prisma
enum MediaFileType {
  IMAGE // JPEG, PNG, WEBP, GIF
  VIDEO // MP4 only
}

enum FileProcessingStatus {
  PENDING // File uploaded, processing not started
  PROCESSING // Currently being processed (thumbnails, etc.)
  COMPLETED // Processing completed successfully
  FAILED // Processing failed
}
```

### Example Data Row

| id | fileId | originalName | fileName | fileSize | mimeType | fileType | s3Key | s3Url | s3Region | s3Bucket | width | height | duration | sellerId | folderId | isPublic | isUsedInProducts | usageCount | processingStatus | processingError | thumbnailUrl | thumbnailS3Key | tags | altText | createdAt | updatedAt | lastAccessedAt |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| mfile123 | MFL-LK-EC-000001 | product-image.jpg | abc123.jpg | 245678 | image/jpeg | IMAGE | media/seller456/abc123.jpg | https://s3.amazonaws.com/... | ap-southeast-1 | portal-lk-bucket | 1920 | 1080 | null | seller456 | mf123 | true | true | 3 | COMPLETED | null | https://s3.amazonaws.com/.../thumb.jpg | media/seller456/abc123-thumb.jpg | ["electronics", "smartphone"] | "Smartphone front view" | 2024-01-01T00:00:00.000Z | 2024-01-01T00:00:00.000Z | 2024-01-15T00:00:00.000Z |

---

### Table: ProductImage

**Purpose:** Junction table linking products to media files for images

### Schema Structure

| Column Name | Data Type | Constraints | Description |
| --- | --- | --- | --- |
| id | String | PRIMARY KEY, cuid() | Unique identifier |
| productId | String | NOT NULL | Product ID |
| mediaFileId | String | NOT NULL | Media file ID |
| sortOrder | Int | DEFAULT 0 | Image order |
| isPrimary | Boolean | DEFAULT false | Primary/cover image flag |
| createdAt | DateTime | DEFAULT now() | Creation timestamp |

### Keys & Relationships

- **Primary Key:** `id`
- **Foreign Keys:**
    - `productId` → Product(`id`) [CASCADE on delete]
    - `mediaFileId` → MediaFile(`id`) [CASCADE on delete]
- **Unique Constraint:** (`productId`, `mediaFileId`)
- **Indexes:** `productId`, `mediaFileId`

### Example Data Row

| id | productId | mediaFileId | sortOrder | isPrimary | createdAt |
| --- | --- | --- | --- | --- | --- |
| pi123 | product123 | mfile123 | 1 | true | 2024-01-01T00:00:00.000Z |

---

## 🛍️ Product Management

### Table: Product

**Purpose:** Unified product table for all product types (single, variable, wholesale)

### Schema Structure

| Column Name | Data Type | Constraints | Description |
| --- | --- | --- | --- |
| id | String | PRIMARY KEY, cuid() | Unique product identifier |
| productId | String | UNIQUE, NULL | Product ID (PR0000000001) - null for drafts |
| productType | ProductType | NOT NULL | SINGLE, VARIABLE, WHOLESALE_SINGLE, WHOLESALE_VARIABLE |
| title | String | NOT NULL | Product title (10-200 chars) |
| titleLower | String | NULL | Lowercase for search |
| slug | String | NULL | URL-friendly slug |
| categoryLevel1Id | String | NULL | Electronics |
| categoryLevel2Id | String | NULL | Mobile Phones |
| categoryLevel3Id | String | NOT NULL | Smartphones (leaf node - required) |
| brandId | String | NULL | Brand ID (can be pending) |
| brandName | String | NULL | Brand name if brandId is pending |
| isBrandPending | Boolean | DEFAULT false | True if brand is awaiting approval |
| pendingBrandName | String | NULL | Submitted brand name pending approval |
| condition | ConditionType | NOT NULL | NEW, USED, REFURBISHED |
| videoUrl | String | NULL | YouTube URL (only when videoType=YOUTUBE) |
| videoType | VideoType | NULL | YOUTUBE or UPLOAD |
| videoFileId | String | NULL | MediaFile ID for uploaded videos |
| hasSizeGuide | Boolean | DEFAULT false | If true, sizeGuideImageId is required |
| sizeGuideImageId | String | NULL | MediaFile ID for size guide image |
| highlights | String[] | NOT NULL | 1-10 highlights, each 10-100 chars |
| specifications | Json | NULL | {"Screen Size": "6.7 inches", "RAM": "8GB"} |
| overview | String | NOT NULL | Rich text (markdown/quill format) |
| whatInBox | Json | NULL | [{ name: "Smartphone", quantity: 1 }] |
| freeItems | Json | NULL | [{ name: "Case", quantity: 1 }] |
| isImported | Boolean | DEFAULT false | Is product imported |
| importCountryId | String | NULL | Import country ID |
| estimatedShippingDays | Int | NULL | 1-30 days |
| warrantyType | WarrantyType | NOT NULL | NO_WARRANTY, SELLER_WARRANTY, MANUFACTURER_WARRANTY |
| warrantyPeriod | Int | NULL | Warranty duration (number) |
| warrantyUnit | WarrantyUnit | NULL | MONTHS or YEARS |
| warrantyPolicy | String | NULL | Rich text warranty policy |
| status | ProductStatus | DEFAULT DRAFT | Product status |
| availability | Boolean | DEFAULT true | Can be purchased or not |
| reviewedBy | String | NULL | Admin ID who reviewed |
| reviewedAt | DateTime | NULL | Review timestamp |
| reviewNotes | String | NULL | Admin review notes |
| rejectionReasons | String[] | NOT NULL | Array of rejection reason codes |
| rejectionCustomReason | String | NULL | Custom rejection reason |
| metaTitle | String | NULL | SEO meta title |
| metaDescription | String | NULL | SEO meta description |
| searchKeywords | String[] | NOT NULL | For search optimization |
| sellerId | String | NOT NULL | Seller ID (owner) |
| storeId | String | NOT NULL | Store ID |
| createdAt | DateTime | DEFAULT now() | Creation timestamp |
| updatedAt | DateTime | DEFAULT now(), UPDATED AT | Update timestamp |
| publishedAt | DateTime | NULL | When product was published |
| submittedAt | DateTime | NULL | When submitted for review |
| approvedAt | DateTime | NULL | When approved by admin |
| rejectedAt | DateTime | NULL | When rejected by admin |
| lastEditedAt | DateTime | NULL | When seller last edited |

### Keys & Relationships

- **Primary Key:** `id`
- **Unique Keys:** `productId`
- **Foreign Keys:**
    - `sellerId` → SellerAccount(`id`) [CASCADE on delete]
    - `categoryLevel1Id` → Category(`id`) [RESTRICT on delete]
    - `categoryLevel2Id` → Category(`id`) [RESTRICT on delete]
    - `categoryLevel3Id` → Category(`id`) [RESTRICT on delete]
    - `brandId` → Brand(`id`) [RESTRICT on delete]
    - `videoFileId` → MediaFile(`id`) [SET NULL on delete]
    - `sizeGuideImageId` → MediaFile(`id`) [SET NULL on delete]
    - `importCountryId` → Country(`id`) [RESTRICT on delete]
- **Referenced By:** SingleProduct, VariableProduct, WholesaleSingleProduct, WholesaleVariableProduct, ProductImage, ProductVersion

### **Enums**

```prisma
enum ProductType {
  SINGLE // Standard single product
  VARIABLE // Multi-variant product
  WHOLESALE_SINGLE // Wholesale single product
  WHOLESALE_VARIABLE // Wholesale variable product
}

enum ConditionType {
  NEW // Factory sealed, unused
  USED // Previously owned, functional
  REFURBISHED // Professionally restored
}

enum VideoType {
  YOUTUBE // YouTube URL
  UPLOAD // Uploaded video
}

enum WarrantyType {
  NO_WARRANTY // No warranty
  SELLER_WARRANTY // Warranty provided by seller
  MANUFACTURER_WARRANTY // Warranty provided by manufacturer
}

enum WarrantyUnit {
  MONTHS // Warranty in months
  YEARS // Warranty in years
}

enum ProductStatus {
  DRAFT // Seller saved as draft
  PENDING // Submitted for admin review
  UNDER_REVIEW // Admin is reviewing
  APPROVED // Admin approved (published)
  REJECTED // Admin rejected
  OUT_OF_STOCK // Stock depleted (auto-status)
  INACTIVE // Seller disabled availability
  DELETED // Soft delete
  VIOLATION // Product violates policies
}
```

### Example Data Row

_Due to the extensive number of columns, please refer to the schema structure above._

---

### Table: SingleProduct

**Purpose:** Specific fields for single product type (one SKU, no variants)

### Schema Structure

| Column Name | Data Type | Constraints | Description |
| --- | --- | --- | --- |
| id | String | PRIMARY KEY, cuid() | Unique identifier |
| productId | String | UNIQUE | Product ID (foreign key) |
| price | Decimal(10,2) | NOT NULL | Regular price |
| hasOfferPrice | Boolean | DEFAULT false | If true, offerPrice fields are required |
| offerPrice | Decimal(10,2) | NULL | Optional offer price |
| offerValidFrom | DateTime | NULL | Offer start date |
| offerValidTo | DateTime | NULL | Offer end date |
| stock | Int | NOT NULL | Available stock (minimum 1) |
| lowStockThreshold | Int | DEFAULT 5 | Alert threshold |
| hasPurchaseLimit | Boolean | DEFAULT false | If true, purchaseLimit is required |
| purchaseLimit | Int | NULL | Max units per order (optional) |
| hasSellerSku | Boolean | DEFAULT false | If true, sellerSku is required |
| sellerSku | String | NULL | Seller's SKU (max 50 chars) |
| packageWeight | Decimal(10,3) | NOT NULL | Weight in kg |
| packageLength | Decimal(10,2) | NOT NULL | Length in cm |
| packageWidth | Decimal(10,2) | NOT NULL | Width in cm |
| packageHeight | Decimal(10,2) | NOT NULL | Height in cm |
| volumetricWeight | Decimal(10,3) | NULL | (L × W × H) / 5000 |
| discountPercentage | Int | NULL | Calculated discount % |
| createdAt | DateTime | DEFAULT now() | Creation timestamp |
| updatedAt | DateTime | DEFAULT now(), UPDATED AT | Update timestamp |

### Keys & Relationships

- **Primary Key:** `id`
- **Unique Keys:** `productId`
- **Foreign Keys:** `productId` → Product(`id`) [CASCADE on delete]

### Example Data Row

| id | productId | price | hasOfferPrice | offerPrice | offerValidFrom | offerValidTo | stock | lowStockThreshold | hasPurchaseLimit | purchaseLimit | hasSellerSku | sellerSku | packageWeight | packageLength | packageWidth | packageHeight | volumetricWeight | discountPercentage | createdAt | updatedAt |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| sp123 | product123 | 45000.00 | true | 42000.00 | 2024-01-01T00:00:00.000Z | 2024-12-31T23:59:59.000Z | 25 | 5 | false | null | true | SKU-001 | 0.250 | 15.00 | 10.00 | 5.00 | 0.150 | 7 | 2024-01-01T00:00:00.000Z | 2024-01-01T00:00:00.000Z |

---

### Table: VariableProduct

**Purpose:** Multi-variant products (e.g., different colors, sizes, materials)

### Schema Structure

| Column Name | Data Type | Constraints | Description |
| --- | --- | --- | --- |
| id | String | PRIMARY KEY, cuid() | Unique identifier |
| productId | String | UNIQUE | Product ID (foreign key) |
| changeTitleWithVariant | Boolean | DEFAULT false | Append variant options to base title |
| defaultPrice | Decimal(10,2) | NULL | Default price for all variants |
| defaultOfferPrice | Decimal(10,2) | NULL | Default offer price |
| defaultOfferValidFrom | DateTime | NULL | Default offer start date |
| defaultOfferValidTo | DateTime | NULL | Default offer end date |
| defaultStock | Int | DEFAULT 0 | Default stock for all variants |
| defaultPurchaseLimit | Int | NULL | Default max units per order |
| defaultPackageWeight | Decimal(10,3) | NULL | Weight in kg |
| defaultPackageLength | Decimal(10,2) | NULL | Length in cm |
| defaultPackageWidth | Decimal(10,2) | NULL | Width in cm |
| defaultPackageHeight | Decimal(10,2) | NULL | Height in cm |
| imageBearingLevelId | String | NULL | References VariantLevel.id (only one level can have images) |
| createdAt | DateTime | DEFAULT now() | Creation timestamp |
| updatedAt | DateTime | DEFAULT now(), UPDATED AT | Update timestamp |

### Keys & Relationships

- **Primary Key:** `id`
- **Unique Keys:** `productId`
- **Foreign Keys:** `productId` → Product(`id`) [CASCADE on delete]
- **Referenced By:** VariantLevel, ProductVariant

### Example Data Row

| id | productId | changeTitleWithVariant | defaultPrice | defaultOfferPrice | defaultOfferValidFrom | defaultOfferValidTo | defaultStock | defaultPurchaseLimit | defaultPackageWeight | defaultPackageLength | defaultPackageWidth | defaultPackageHeight | imageBearingLevelId | createdAt | updatedAt |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| vp123 | product456 | true | 25000.00 | null | null | null | 10 | null | 0.500 | 20.00 | 15.00 | 10.00 | vl123 | 2024-01-01T00:00:00.000Z | 2024-01-01T00:00:00.000Z |

---

### Table: VariantLevel

**Purpose:** Dimension of variation (Color, Size, Material) - 1 to 3 levels allowed

### Schema Structure

| Column Name | Data Type | Constraints | Description |
| --- | --- | --- | --- |
| id | String | PRIMARY KEY, cuid() | Unique identifier |
| variableProductId | String | NOT NULL | Variable product ID |
| name | String | NOT NULL | Level name (e.g., "Color", "Size") - max 20 chars |
| sortOrder | Int | NOT NULL | Order of levels (1, 2, or 3) |
| hasImages | Boolean | DEFAULT false | Whether this level has images attached to options |
| createdAt | DateTime | DEFAULT now() | Creation timestamp |
| updatedAt | DateTime | DEFAULT now(), UPDATED AT | Update timestamp |

### Keys & Relationships

- **Primary Key:** `id`
- **Foreign Keys:** `variableProductId` → VariableProduct(`id`) [CASCADE on delete]
- **Unique Constraint:** (`variableProductId`, `sortOrder`)
- **Referenced By:** VariantOption

### Example Data Row

| id | variableProductId | name | sortOrder | hasImages | createdAt | updatedAt |
| --- | --- | --- | --- | --- | --- | --- |
| vl123 | vp123 | Color | 1 | true | 2024-01-01T00:00:00.000Z | 2024-01-01T00:00:00.000Z |

---

### Table: VariantOption

**Purpose:** Individual option within a level (Red, Blue, Small, Large)

### Schema Structure

| Column Name | Data Type | Constraints | Description |
| --- | --- | --- | --- |
| id | String | PRIMARY KEY, cuid() | Unique identifier |
| variantLevelId | String | NOT NULL | Variant level ID |
| name | String | NOT NULL | Option name (e.g., "Red", "Large") - max 20 chars |
| sortOrder | Int | NOT NULL | Order within level |
| createdAt | DateTime | DEFAULT now() | Creation timestamp |
| updatedAt | DateTime | DEFAULT now(), UPDATED AT | Update timestamp |

### Keys & Relationships

- **Primary Key:** `id`
- **Foreign Keys:** `variantLevelId` → VariantLevel(`id`) [CASCADE on delete]
- **Unique Constraint:** (`variantLevelId`, `name`)
- **Referenced By:** VariantOptionImage, ProductVariant (as level1Option, level2Option, level3Option)

### Example Data Row

| id | variantLevelId | name | sortOrder | createdAt | updatedAt |
| --- | --- | --- | --- | --- | --- |
| vo123 | vl123 | Red | 1 | 2024-01-01T00:00:00.000Z | 2024-01-01T00:00:00.000Z |

---

### Table: VariantOptionImage

**Purpose:** Images associated with a variant option

### Schema Structure

| Column Name | Data Type | Constraints | Description |
| --- | --- | --- | --- |
| id | String | PRIMARY KEY, cuid() | Unique identifier |
| variantOptionId | String | NOT NULL | Variant option ID |
| mediaFileId | String | NOT NULL | Media file ID |
| sortOrder | Int | DEFAULT 0 | Image order |
| isPrimary | Boolean | DEFAULT false | Primary image flag |
| createdAt | DateTime | DEFAULT now() | Creation timestamp |

### Keys & Relationships

- **Primary Key:** `id`
- **Foreign Keys:**
    - `variantOptionId` → VariantOption(`id`) [CASCADE on delete]
    - `mediaFileId` → MediaFile(`id`) [CASCADE on delete]
- **Unique Constraint:** (`variantOptionId`, `mediaFileId`)

### Example Data Row

| id | variantOptionId | mediaFileId | sortOrder | isPrimary | createdAt |
| --- | --- | --- | --- | --- | --- |
| voi123 | vo123 | mfile123 | 1 | true | 2024-01-01T00:00:00.000Z |

---

### Table: ProductVariant

**Purpose:** Individual variant combination (Red-Small, Red-Large, Blue-Small, etc.)

### Schema Structure

| Column Name | Data Type | Constraints | Description |
| --- | --- | --- | --- |
| id | String | PRIMARY KEY, cuid() | Unique identifier |
| variableProductId | String | NOT NULL | Variable product ID |
| level1OptionId | String | NULL | Level 1 option ID |
| level2OptionId | String | NULL | Level 2 option ID |
| level3OptionId | String | NULL | Level 3 option ID |
| variantName | String | NOT NULL | Combined name (e.g., "Red - Small - Cotton") |
| variantSlug | String | NULL | URL-friendly variant identifier |
| customTitle | String | NULL | Custom title (if changeTitleWithVariant=true) |
| price | Decimal(10,2) | NOT NULL | Variant price |
| offerPrice | Decimal(10,2) | NULL | Variant offer price |
| offerValidFrom | DateTime | NULL | Offer start date |
| offerValidTo | DateTime | NULL | Offer end date |
| stock | Int | NOT NULL | Available stock |
| lowStockThreshold | Int | DEFAULT 5 | Alert threshold |
| purchaseLimit | Int | NULL | Max units per order |
| sellerSku | String | NULL | Seller's SKU for this variant |
| packageWeight | Decimal(10,3) | NOT NULL | Weight in kg |
| packageLength | Decimal(10,2) | NOT NULL | Length in cm |
| packageWidth | Decimal(10,2) | NOT NULL | Width in cm |
| packageHeight | Decimal(10,2) | NOT NULL | Height in cm |
| volumetricWeight | Decimal(10,3) | NULL | (L × W × H) / 5000 |
| discountPercentage | Int | NULL | Calculated discount % |
| customHighlights | String[] | NOT NULL | Override product highlights |
| customSpecifications | Json | NULL | Override product specifications |
| customOverview | String | NULL | Override product overview |
| customWhatInBox | Json | NULL | Override what's in the box |
| customFreeItems | Json | NULL | Override free items |
| customWarrantyType | WarrantyType | NULL | Override warranty type |
| customWarrantyPeriod | Int | NULL | Override warranty period |
| customWarrantyUnit | WarrantyUnit | NULL | Override warranty unit |
| customWarrantyPolicy | String | NULL | Override warranty policy |
| hasCustomInfo | Boolean | DEFAULT false | Whether this variant has custom overrides |
| isEnabled | Boolean | DEFAULT true | Seller can disable specific variants |
| status | ProductVariantStatus | DEFAULT ACTIVE | Variant status |
| createdAt | DateTime | DEFAULT now() | Creation timestamp |
| updatedAt | DateTime | DEFAULT now(), UPDATED AT | Update timestamp |

### Keys & Relationships

- **Primary Key:** `id`
- **Foreign Keys:**
    - `variableProductId` → VariableProduct(`id`) [CASCADE on delete]
    - `level1OptionId` → VariantOption(`id`) [CASCADE on delete]
    - `level2OptionId` → VariantOption(`id`) [CASCADE on delete]
    - `level3OptionId` → VariantOption(`id`) [CASCADE on delete]
- **Unique Constraint:** (`variableProductId`, `level1OptionId`, `level2OptionId`, `level3OptionId`)

### **Enums**

```prisma
enum ProductVariantStatus {
  ACTIVE // Available for purchase
  OUT_OF_STOCK // Stock depleted
  DISABLED // Seller disabled
  PENDING // Incomplete configuration
}
```

### Example Data Row

_Due to the extensive number of columns, please refer to the schema structure above._

---

### Table: WholesaleSingleProduct

**Purpose:** Bulk pricing for single products (Future implementation)

### Schema Structure

| Column Name | Data Type | Constraints | Description |
| --- | --- | --- | --- |
| id | String | PRIMARY KEY, cuid() | Unique identifier |
| productId | String | UNIQUE | Product ID (foreign key) |
| minimumOrderQuantity | Int | NOT NULL | MOQ |
| priceTiers | Json | NOT NULL | [{ minQty: 10, maxQty: 50, price: 100 }] |
| createdAt | DateTime | DEFAULT now() | Creation timestamp |
| updatedAt | DateTime | DEFAULT now(), UPDATED AT | Update timestamp |

### Keys & Relationships

- **Primary Key:** `id`
- **Unique Keys:** `productId`
- **Foreign Keys:** `productId` → Product(`id`) [CASCADE on delete]

---

### Table: WholesaleVariableProduct

**Purpose:** Bulk pricing for variable products (Future implementation)

### Schema Structure

| Column Name | Data Type | Constraints | Description |
| --- | --- | --- | --- |
| id | String | PRIMARY KEY, cuid() | Unique identifier |
| productId | String | UNIQUE | Product ID (foreign key) |
| createdAt | DateTime | DEFAULT now() | Creation timestamp |
| updatedAt | DateTime | DEFAULT now(), UPDATED AT | Update timestamp |

### Keys & Relationships

- **Primary Key:** `id`
- **Unique Keys:** `productId`
- **Foreign Keys:** `productId` → Product(`id`) [CASCADE on delete]

---

### Table: ProductVersion

**Purpose:** Track all changes to products for audit and rollback

### Schema Structure

| Column Name | Data Type | Constraints | Description |
| --- | --- | --- | --- |
| id | String | PRIMARY KEY, cuid() | Unique identifier |
| versionId | String | UNIQUE | Version ID (PRD-VER-LK-EC-XXXXXXXX) |
| productId | String | NOT NULL | Product ID |
| versionNumber | Int | NOT NULL | Incremental version number |
| changeType | ProductChangeType | NOT NULL | Type of change |
| changeDescription | String | NULL | Description of what changed |
| dataSnapshot | Json | NOT NULL | Full product data snapshot |
| changedBy | String | NULL | Seller ID or Admin ID |
| changedByType | ChangedByType | NOT NULL | SELLER, ADMIN, SYSTEM |
| adminId | String | NULL | If changed by admin |
| adminNotes | String | NULL | Admin notes |
| createdAt | DateTime | DEFAULT now() | Creation timestamp |

### Keys & Relationships

- **Primary Key:** `id`
- **Unique Keys:** `versionId`
- **Foreign Keys:** `productId` → Product(`id`) [CASCADE on delete]

### **Enums**

```prisma
enum ProductChangeType {
  CREATED // Product created as draft
  SUBMITTED // Submitted for review
  APPROVED // Approved by admin
  REJECTED // Rejected by admin
  EDITED // Edited by seller
  RESUBMITTED // Resubmitted after rejection
  ACTIVATED // Availability turned on
  INACTIVATED // Availability turned off
  DELETED // Soft deleted
  RESTORED // Restored from deleted
  PRICE_CHANGED // Price updated
  STOCK_UPDATED // Stock updated
  BRAND_APPROVED // Brand approved (auto-transition)
}

enum ChangedByType {
  SELLER // Changed by seller
  ADMIN // Changed by admin
  SYSTEM // Automated system change
}
```

### Example Data Row

| id | versionId | productId | versionNumber | changeType | changeDescription | dataSnapshot | changedBy | changedByType | adminId | adminNotes | createdAt |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| pv123 | PRD-VER-LK-EC-000001 | product123 | 1 | CREATED | "Product created as draft" | {full product data} | seller456 | SELLER | null | null | 2024-01-01T00:00:00.000Z |

---

## Summary

This documentation covers all database models in the Portal system including:

- **User Management**: User accounts and OTP verification
- **Admin Management**: Admin users, seller reviews, and rejection reasons
- **Seller Management**: Seller accounts, OTP, and verification tracking
- **Store Setup**: Store details with admin review system
- **Business Details**: Seller business information (local seller or company)
- **Bank Details**: Bank account information with admin review
- **Address Details**: Business, warehouse, and return addresses
- **Master Data**: Categories, brands, banks, branches, countries, provinces, districts, cities, and specifications
- **Media Center**: Folder structure and file management for sellers
- **Product Management**: Comprehensive multi-vendor product listing system with single products, variable products, and wholesale support

All models follow consistent patterns for:
- Audit trails (createdAt, updatedAt timestamps)
- Admin review workflows (status, reviewedBy, reviewedAt)
- Field-level review systems for granular approval
- Account update tracking with time restrictions
- Pending changes system for approved accounts

---

*Last Updated: February 5, 2026*