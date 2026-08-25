# Portal Business Logic Documentation

**Purpose:** This document explains the business logic, workflows, data relationships, and dependencies of the Portal ecommerce platform. It helps developers understand the existing system before modifying, adding, or removing features.

---

## Table of Contents

1. [System Architecture Overview](#system-architecture-overview)
2. [User & Account Management](#user--account-management)
3. [Seller Registration & KYC Process](#seller-registration--kyc-process)
4. [Product Management](#product-management)
5. [Shopping Experience](#shopping-experience)
6. [Order Management](#order-management)
7. [Seller Fulfillment](#seller-fulfillment)
8. [Payouts & Financials](#payouts--financials)
9. [Administrative Controls](#administrative-controls)
10. [Logistics Integration](#logistics-integration)
11. [Account Deletion & Compliance](#account-deletion--compliance)
12. [Cross-Module Dependencies](#cross-module-dependencies)
13. [Impact Analysis Guide](#impact-analysis-guide)

---

## System Architecture Overview

### Core Platforms

The system serves **three distinct user types**, each with separate authentication and user models:

| Platform | User Type | Authentication | Entities | Key Features |
|----------|-----------|-----------------|----------|--------------|
| **Buyer Portal** | Consumers | JWT (7-day expiration) | User, Cart, Orders, Wishlist | Browse, purchase, track orders |
| **Seller Portal** (Ecommerce) | Merchants | JWT (separate token) | SellerAccount, Store, Products, Orders | List products, manage inventory, fulfill orders |
| **Admin Panel** | Moderators/Admins | JWT (separate token) | AdminUser, SellerReview, ProductRejections | Approve registrations, review products, manage commissions |
| **Control Panel** | Super Admins | JWT (separate token) | ControlPanelUser | Manage payouts, payment records |

### Database Architecture

- **PostgreSQL** for core transactional data
- **Redis** for caching (wishlists, real-time data)
- **S3** for file storage (media, documents)
- **BullMQ** for async job processing (deletions, validations, payouts)

### Request Flow

```
Request → App Module (ConfigModule, Sentry, Logger, Redis)
  ↓
Authentication (JWT Guard)
  ↓
Controller (Route Handler)
  ↓
Service (Business Logic)
  ↓
Prisma (Database Operations)
  ↓
Event/Queue (Async Processing)
```

---

## User & Account Management

### Buyer Account Lifecycle

#### 1. **Authentication Module** (`src/auth/`)

**Purpose:** Handles buyer signup, login, and social authentication.

**Key Business Rules:**

- **3-Step Signup Process:**
  1. User enters mobile + password
  2. System sends OTP to mobile (via SMS gateway)
  3. User verifies OTP within **2 minutes** (OTP expires after)
  4. System creates User account with `ACTIVE` status
  
- **OTP Management:**
  - OTP code valid for **2 minutes** by default
  - **60-second cooldown** between resend attempts
  - Max **5 attempts** to prevent brute force
  - Mobile number must be unique across all users
  
- **Password Requirements:**
  - Minimum 8 characters
  - Must contain uppercase, lowercase, numbers, symbols
  - Stored as hash + salt (not plain text)
  
- **Social Authentication:**
  - Supports Google, Facebook OAuth
  - Social ID linked in `UserSocialProvider` table (one provider per user max)
  - If social provider exists → auto login
  - If new provider → auto signup

- **Session Management:**
  - JWT token expires in **7 days**
  - Token includes user ID, email, mobile
  - Optional JWT for unauthenticated browse (no auth required for product listing)

**Critical Tables:**
- `User` - Mobile, email, password hash, status, auth method
- `Otp` - Mobile + purpose + code + expiration
- `UserSocialProvider` - Links social platform IDs to users

**Affected When Changed:**
- Signup/login flow changes → impacts all user creation workflows
- OTP timing changes → affects email verification, password reset, mobile verification
- JWT expiration changes → affects session duration across all platforms

---

#### 2. **User Personal Information** (`src/user-personal-info/`)

**Purpose:** Manages buyer profile (name, email, mobile, address, preferences).

**Key Services:**

1. **UserProfileService** - CRUD operations on buyer profile
   - Full name, gender, birthday, nationality
   - Profile picture URL (stored in S3)
   - Preferences (language, notifications, timezone)

2. **EmailService & EmailChangeService** - Email management
   - Email can be changed through **2-step verification:**
     1. User initiates change → new email OTP sent
     2. User verifies OTP → email updated
   - Email must be unique
   - Email verification tracked in `User.emailVerified`

3. **WhatsAppService & WhatsappChangeService** - WhatsApp number management
   - Similar to email: change requires OTP verification
   - Separate verification status from mobile
   - Used for notifications/support

4. **MobileChangeService** - Mobile number update
   - Mobile must be unique
   - Old mobile verified + OTP verification on new mobile

**Business Rules:**
- Profile picture stored in S3, URL saved in DB
- One profile per user (no duplicates)
- Email change has 24-hour pending window before activation
- Timezone affects delivery estimates and notifications

**Affected When Changed:**
- Profile field changes → impacts user identification in orders
- Email verification changes → affects order confirmation delivery
- Address updates → affects delivery cost calculation

---

#### 3. **User Account Security** (`src/user-account-security/`)

**Purpose:** Password and security management.

**Key Service: ChangePasswordService**

**Password Change Workflow:**
1. User provides old password + new password
2. System verifies old password against stored hash
3. If valid → OTP sent to registered mobile
4. User verifies OTP (10-minute window)
5. Password updated + salt regenerated

**Business Rules:**
- Old password must be verified first (security gate)
- OTP provides second factor of authentication
- Password history NOT tracked (no reuse prevention)
- Account lockout NOT implemented (no attempt throttling)

---

#### 4. **User Addresses** (`src/user-addresses/`)

**Purpose:** Manages buyer delivery addresses.

**Key Entity: UserAddress**
- Type: HOME or WORK
- Linked to geographic hierarchy (Country → Province → District → City)
- Default address tracked per user
- Coordinates stored for map display

**Business Rules:**
- User can have multiple addresses
- Only one default address per user
- Addresses linked to purchases (denormalized for order receipts)
- Delivery cost calculated based on city/area
- Coordinates used for map pinning

**Affected When Changed:**
- Address validation changes → impacts checkout process
- City/area masterdata changes → affects delivery cost calculation
- Default address changes → impacts order creation default

---

### Buyer Account Deletion (`src/account-deletion/`)

**Purpose:** GDPR-compliant account deletion with recovery window.

**Deletion Workflow:**

```
1. User Requests Deletion
   ↓
2. OTP Verification (Mobile or Email) - 10 min window
   ↓
3. Status: PENDING_DELETION (7-day recovery window)
   ↓
4. User Can Recover (Login within 7 days = cancellation)
   ↓
5. After 7 Days: Async Job Executes
   ↓
6. Anonymization Process (Hash identifiers, clear personal data)
   ↓
7. Final Status: COMPLETED
```

**Anonymization Details:**
- Personal fields set to NULL:
  - `fullName`, `email`, `mobile`, `whatsappNumber`, `profilePictureUrl`
  - `birthday`, `gender`, `nationality`
- Identifiers hashed using HMAC:
  - `emailHashHmac` - for duplicate detection
  - `mobileHashHmac` - for duplicate detection
- Email + mobile marked as deleted in `DeletedEmailRegistry`
- **7-day recovery window** allows users to login and restore account
- Orders preserved (for compliance/refund tracking)
- Wishlist + cart deleted after 7 days

**Eligibility Checks:**
- Cannot delete if active orders exist
- Cannot delete if pending refunds exist
- Cannot delete if within payment processing

**BullMQ Jobs Involved:**
- `buyer-account-deletion` queue - async anonymization
- Cron job runs periodically to process expired requests

**Affected When Changed:**
- Recovery window duration → impacts user recovery ability
- Anonymization fields → affects GDPR compliance
- Deletion eligibility rules → impacts refund/order interactions

---

## Seller Registration & KYC Process

### Seller Account Model (`src/partners-auth/ecommerce/`)

**Purpose:** Separate authentication system for sellers/merchants.

**Seller Account Entity: SellerAccount**

```
Email + Mobile (unique) → SellerAccount
   ↓
4-Step Registration (Sequential, Order-Dependent)
   1. Store Details (Step 1)
   2. Business Details (Step 2)
   3. Bank Details (Step 3)
   4. Address Details (Step 4)
   ↓
Admin Reviews Each Step
   ↓
On Full Approval: isRegistrationComplete = true → Seller Can List Products
```

**Key Status Tracking:**
- `SellerAccount.registrationStatus` - Overall status (INCOMPLETE → PENDING → APPROVED)
- `Store.status` - Individual step status
- `BusinessDetails.status` - Field-level review
- `BankDetails.status` - Field-level review
- `SellerAddressDetails.status` - Field-level review

---

### Step 1: Store Details Registration (`src/partner-registration/ecommerce/store-details/`)

**Purpose:** Seller creates their store profile.

**Required Fields:**
- Store Name (2-50 chars, unique, lowercased for uniqueness check)
- Store Description (optional)
- Category Selection (Level 1 categories - seller can select multiple)
- Logo URL (optional, S3 link)
- Banner URL (optional, S3 link)
- Store URL/slug (optional)

**Business Rules:**
- Store name can only be updated every **180 days** after approval
  - Tracked via `Store.storeNameCanUpdateAfter`
  - Prevents brand confusion
- Holiday mode can be enabled by seller
  - When active: store appears offline, carts cannot proceed to checkout
  - Used for vacations or inventory shortages
  - Auto-disables after 180 days of no activity
- Store has **one-to-one** relationship with SellerAccount
- Initial status: DISABLED (not accessible until store details submitted)

**Admin Review Process (Field-Level):**
- Admin can approve or reject store name
- If rejected: seller must resubmit with different name
- Admin notes support optional edit mode ("Edit & Approve")

**Status Transitions:**
- DISABLED (initial) → ACTIVE (when seller submits) → PENDING (submitted for review)
  → UNDER_REVIEW (claimed by admin) → APPROVED/REJECTED
  → RESUBMITTED (if rejected, seller resubmits) → APPROVED

**Side Effects of Store Changes:**
- Store name change → affects display in marketplace
- Category changes → affects commission rate applied
- Holiday mode → prevents checkout for all seller's products

---

### Step 2: Business Details Registration (`src/partner-registration/ecommerce/business-details/`)

**Purpose:** KYC information - seller must choose business type (Individual or Company).

**Business Type Options:**

#### **Type 1: Local Seller (Individual)**
Required Fields:
- Seller Full Name
- ID Type: NIC (National ID) or Passport
  - If NIC: NIC number (unique), front + back images
  - If Passport: Passport number (unique), passport image
- WhatsApp Number (unique, required)

#### **Type 2: Company**
Required Fields:
- Legal Name (unique, company registration name)
- Legal Form (e.g., "Limited Company", "Partnership")
- Business Registration Number (unique, gov registration)
- Business Registration Certificate (document URL)
- Person in Charge (PIC) Information:
  - PIC Full Name
  - PIC ID Type: NIC or Passport
  - PIC NIC/Passport images (same as seller)
  - Business WhatsApp Number (unique, for official contact)

**Business Rules:**

1. **Business Type Lock:**
   - Once approved, seller CANNOT change from COMPANY back to LOCAL_SELLER
   - LOCAL_SELLER CAN upgrade to COMPANY (requires identity gate + re-review)

2. **Field-Level Approval:**
   - Each field reviewed independently by admin
   - Admin can approve/reject individual fields
   - If any field rejected → entire step rejected
   - Seller must resubmit only rejected fields

3. **Update Restrictions (Post-Approval):**
   - After approval, seller can request updates
   - Each update requires **24-hour cooldown** between submissions
   - Updates require re-approval by admin
   - If rejected: auto-reverts after **48 hours**

4. **Business Type Upgrade (LOCAL_SELLER → COMPANY):**
   - Requires identity verification gate (OTP on mobile + email)
   - Authorization window expires after mobile/email verification
   - Seller must verify new business WhatsApp within auth window
   - Requires admin approval (same as initial registration)

5. **WhatsApp Verification:**
   - For LOCAL_SELLER: seller WhatsApp + business WhatsApp can be verified
   - For COMPANY: business WhatsApp required
   - Verification via OTP send

**Stored Data:**
- Document URLs in S3 (NIC/Passport images, registration certificates)
- Review decisions stored field-by-field in `fieldDecisions` JSON
- Pending changes tracked separately (for post-approval updates)

**Critical Dependencies:**
- Cannot submit until Store Details approved
- Once approved, status changes affect commission rate application
- Changes to PIC or legal name require re-review (affects KYC compliance)

---

### Step 3: Bank Details Registration (`src/partner-registration/ecommerce/bank-details/`)

**Purpose:** Payout account setup - where seller receives payments.

**Required Fields:**
- Account Holder Name
- Account Number (unique)
- Bank (foreign key to Bank master data)
- Branch (foreign key to Branch within bank)
- Bank Statement Document (proof of ownership, max 10MB)

**Business Rules:**
- Account number must be unique (prevent duplicate registrations)
- Bank statement required for verification
- Documents stored in S3 with size limits
- 24-hour cooldown on updates (post-approval)
- If rejected: can resubmit immediately

**Payout Impact:**
- Bank details snapshot stored in `Payout` at processing time (for audit trail)
- Account number masked in UI (shown as ****XXXX)
- Changes to bank details trigger re-verification

---

### Step 4: Address Details Registration (`src/partner-registration/ecommerce/seller-address-details/`)

**Purpose:** Physical addresses for business operations.

**Three Address Types (All Required):**

1. **Business Address**
   - Primary contact address for seller
   - Coordinates stored for map integration
   - Address hierarchy: Country → Province → District → City
   
2. **Warehouse Address**
   - Can be same as business address (checkbox)
   - Required for inventory management
   - Used for Koombiyo shipment calculations

3. **Return Address**
   - Where customers return items to
   - Can be same as business address
   - Used for reverse logistics

**Business Rules:**
- Coordinates stored as latitude/longitude (decimal 10,7)
- Sri Lanka bounds validation: 5.9-7.7°N, 79.7-81.9°E
- Address changes impact:
  - Delivery cost calculations
  - Return shipment routing
  - Koombiyo integration

**Post-Approval Updates:**
- Cannot update addresses frequently (24-hour cooldown)
- Changes auto-revert if rejected (48-hour window)

---

### Admin Review Process (Cross-Step)

**Key Concepts:**

1. **Claim System (Soft Lock):**
   - Admin "claims" seller for review → `SellerAccount.claimedBy` set
   - Prevents multiple admins reviewing same seller
   - Claim expires if admin doesn't complete review

2. **Field-Level Decisions:**
   - Each field gets independent APPROVED/REJECTED status
   - Rejection reasons stored as codes + custom messages
   - Reasons fetched from `RejectionReason` table (admin-managed)

3. **Overall Status:**
   - Registration considered COMPLETE only when ALL steps APPROVED
   - If any step REJECTED → seller must resubmit
   - Resubmission can be partial (only rejected fields)

4. **Reminder System:**
   - 7-day cooldown on sending reminders to incomplete sellers
   - Tracked via `SellerAccount.lastReminderSentAt`
   - Helps prevent registration abandonment

**Impact on Platform:**
- Only APPROVED sellers can create products
- Only APPROVED sellers appear in marketplace
- Holiday mode only works if registration complete
- Commission rates applied based on approval status

---

## Product Management

### Product Lifecycle Overview

**All Products Follow This Status Flow:**

```
DRAFT (Seller saves locally)
  ↓
PENDING (Seller submits for admin review)
  ↓
UNDER_REVIEW (Admin claims for review)
  ↓
APPROVED (Published to marketplace) OR REJECTED (Seller must fix)
  ↓
OUT_OF_STOCK (Auto status when stock = 0)
  ↓
INACTIVE (Seller disables)
  ↓
DELETED (Soft delete - recoverable)
```

### Product Types

The system supports **4 product types**, each with different pricing/stock models:

#### **1. Single Product** (`src/products/single-product/`)

**Model:** One product = One price + One stock

**Key Fields:**
- Title (10-200 chars)
- Category (Level 1, 2, 3 hierarchy)
- Brand (linked to Brand master or pending approval)
- Condition: NEW, USED, REFURBISHED
- Price + Optional Offer Price (with validity dates)
- Stock (integer, minimum 1)

**Optional Fields:**
- Seller SKU (for seller's tracking)
- Purchase Limit (max units per order, e.g., "Max 5 per customer")
- Package Dimensions (L×W×H in cm, weight in kg)
- Free Items (bonus items with purchase)
- Warranty (NO_WARRANTY, SELLER_WARRANTY, MANUFACTURER_WARRANTY)
- Images (1-8 images, first is primary)
- Video (YouTube URL or upload)
- Size Guide Image

**Pricing Logic:**
- `price` = regular selling price
- `offerPrice` = discounted price (optional)
- If offer active (validated via dates) → use `offerPrice` in cart
- If offer expired → revert to `price`
- `discountPercentage` calculated: `((price - offerPrice) / price) * 100`

**Stock Management:**
- When product added to cart → stock NOT decremented
- When order placed → stock decremented by quantity
- When order cancelled → stock restored
- If stock reaches 0 → status auto-changes to OUT_OF_STOCK
- Seller can disable individual products (INACTIVE)

**Delivery Calculation:**
- Package weight + dimensions used to calculate volumetric weight
- Volumetric weight = (L × W × H) / 5000
- Delivery cost based on weight and destination city

---

#### **2. Variable Product** (`src/products/variable-product/`)

**Model:** One product = Multiple variant combinations (Color × Size × Material)

**Structure:**
```
Product (base)
  ↓
VariableProduct (configuration)
  ├─ VariantLevel 1 (e.g., "Color")
  │  ├─ Option 1 (e.g., "Red")
  │  ├─ Option 2 (e.g., "Blue")
  │  └─ Images (if hasImages=true for this level)
  ├─ VariantLevel 2 (e.g., "Size")
  │  ├─ Option 1 (e.g., "Small")
  │  └─ Option 2 (e.g., "Large")
  ├─ VariantLevel 3 (optional, e.g., "Material")
  │  └─ Options
  ↓
ProductVariant (combinations)
  - Red-Small: price, stock, images
  - Red-Large: price, stock
  - Blue-Small: price, stock
  - Blue-Large: price, stock
```

**Key Business Rules:**

1. **Variant Levels:**
   - Up to 3 levels of variation
   - Order matters (Level 1 → Level 2 → Level 3)
   - Each level has a name (max 20 chars) + options

2. **Images:**
   - Only ONE level can have images
   - Set `imageBearingLevelId` to specify which level
   - All options in that level can have 1-N images
   - Other levels cannot have images

3. **Pricing per Variant:**
   - Each variant has independent price
   - Can set default price, then override per variant
   - Bulk edit feature to apply prices to all at once

4. **Stock per Variant:**
   - Each variant has independent stock
   - Cart validates stock per variant
   - Purchase limit can be set per variant

5. **Custom Info per Variant:**
   - Each variant can override base product info:
     - Highlights
     - Specifications
     - Overview
     - Warranty terms
   - If not customized → use base product info

6. **Title Modification:**
   - `changeTitleWithVariant` flag determines if variant options appended
   - Example: "Nike Shoe Red-Size 10" (if enabled)

**Stored as JSON:**
- Specifications stored as JSON object (flexible fields)
- Free items + what's in box as JSON arrays

---

#### **3. Wholesale Single Product** (`src/products/wholesale-single-product/`)

**Model:** Bulk pricing with tiered discounts

**Pricing Tiers:**
```
Discount Type Options:
1. FIXED_PRICE: minQuantity → unitPrice
2. DISCOUNT_AMOUNT: minQuantity → unitPrice, discount amount → final price
3. DISCOUNT_PERCENTAGE: minQuantity → percentage off
4. CARTON_FIXED_PRICE: minCartons → carton price, units/carton
5. CARTON_DISCOUNT_AMOUNT: carton-based with discount
6. CARTON_DISCOUNT_PERCENTAGE: carton-based with % discount
```

**Example:**
```json
{
  "discountType": "DISCOUNT_PERCENTAGE",
  "priceTiers": [
    { "minQuantity": 1, "unitPrice": 100 },
    { "minQuantity": 10, "unitPrice": 100, "discountPercentage": 5, "finalUnitPrice": 95 },
    { "minQuantity": 50, "unitPrice": 100, "discountPercentage": 10, "finalUnitPrice": 90 }
  ]
}
```

**Business Rules:**
- `minimumOrderQuantity` = first tier's minimum (e.g., 1 or 10)
- Buyer must order at least MOQ quantity
- Bulk products NOT eligible for regular offers
- Bulk products often used for B2B sales

---

#### **4. Wholesale Variable Product** (`src/products/wholesale-variable-product/`)

**Model:** Variable products with wholesale tiers (one tier set for all variants)

**Structure:** Same as Variable Product, but:
- All variants share same wholesale tiers (product-level)
- Each variant still has independent stock
- Pricing tiers apply uniformly across all variants

**Business Logic:**
- Cannot mix wholesale variable with regular offers
- Minimum order quantity enforced per variant
- Carton-based pricing often used for bulk wholesale

---

### Product Review & Approval (`src/admin/product-management/`)

**Admin Review Workflow:**

```
Product Submitted for Review (PENDING)
  ↓
Admin Claims Product (claimedBy, claimedAt set)
  ↓
Admin Reviews Each Field:
  - Title (10-200 chars, no violations)
  - Category (valid L3 category)
  - Images (1-8, correct dimensions, no policy violations)
  - Price (reasonable, not extreme)
  - Specifications (complete, accurate)
  - Warranty (matches category policy)
  - Free Items (allowed for category)
  ↓
Field Decisions Stored:
  - Each field: APPROVED / REJECTED
  - Rejection reasons from ProductRejectionReason table
  ↓
Overall Decision:
  - All fields APPROVED → Product Status = APPROVED (Published)
  - Any field REJECTED → Product Status = REJECTED
  ↓
If Rejected:
  Seller sees reasons + custom admin notes
  Seller can edit + resubmit
```

**Rejection Reasons Table:**
- Admin manages rejection reason codes
- Organized by product section (Title, Category, Images, etc.)
- Seller receives reason codes + optional custom message

**Approval Tracking:**
- `Product.reviewedBy` - Admin ID
- `Product.reviewedAt` - Timestamp
- `Product.reviewNotes` - Admin notes
- `Product.fieldDecisions` - JSON of field-level decisions
- Version history tracked in `ProductVersion` table

---

### Brand Management

**Brand Workflow:**

1. **Existing Brand:** Seller selects from Brand master data
2. **New Brand:** Seller submits `pendingBrandName` at product creation
   - Product created with `isBrandPending = true`
   - Admin must approve as part of product review
   - On product approval: new Brand auto-created

**Brands Linked To:**
- Master data table `Brand` (name, logo)
- Referenced in Product via `brandId`
- Displayed in marketplace

**Impact of Brand Changes:**
- If brand deleted → products become "Unbranded"
- Bulk brand updates affect all products using that brand

---

### Return Policy Automation

**Business Rule:** Return policy determined by **category**, not product type.

**Stored in:** `ReturnConditionCode` enum linked to Category (L3 only)

**Categories Mapped to Return Tags:**

| Code | Category Type | Return Window | Condition |
|------|---------------|---------------|-----------|
| C1 | Standard | 14 days | Unused, original packaging, all parts |
| C2 | Fashion | 14 days | Unworn, unwashed, tags attached |
| C3 | Health/Beauty | 14 days | Sealed, seal must be intact |
| C4 | Electronics | 14 days | Defective/damaged/wrong/incomplete only |
| C5 | Furniture/Appliances | 14 days | Damaged at delivery only |
| C6 | Food/Perishable | Non-returnable | Refer to Customer Care if expired |
| C7 | Digital/Gift Cards | Non-returnable | No exceptions |
| C8 | Hygiene | Non-returnable | Wrong item exception only |

**Marketplace Display:**
- Return policy determined dynamically on product view
- Mapped to "Tag A" (non-returnable) or "Tag B" (14-day returnable)
- Shown to buyers before purchase

**Impact:**
- Changing category return code → changes return policy display
- Seller CANNOT override return policy
- Return eligibility checked at order time

---

## Shopping Experience

### Marketplace Discovery (`src/marketplace/`)

**Home Page Service:**
- Featured products (admin-curated)
- Category showcase
- Daily deals/offers
- Store highlights

**Product Listing & Search:**

1. **Search Service** - Full-text search with filters

**Filters Supported:**
- Category (drill-down from L1 → L2 → L3)
- Price range
- Brands
- Delivery type (Home / Pickup Point)
- Seller rating
- Product condition (New, Used, Refurbished)
- Availability (In Stock, Pre-order)

2. **Sort Options:**
- Relevance (default, based on search term + popularity)
- Newest first
- Price: Low to High
- Price: High to Low
- Best Rating
- Most Purchased

3. **Offer Cleanup Service (Cron Job):**
- Runs periodically (configurable)
- Finds offers with `offerValidTo` < now()
- Reverts product to regular price
- Logs in `OfferAuditLog` with reason: EXPIRED_ON_READ

**View Tracking:**
- `UserProductView` - one view per user per product per 24h
- `ProductViewSession` - guest views (session-based)
- Used for popularity ranking + analytics

---

### Offer Management (`src/marketplace/services/offer-cleanup.service.ts`)

**Purpose:** Manage product offer lifecycle and expiration.

**Offer Lifecycle:**
```
Seller Creates Offer
  ├─ Set offer price (< regular price)
  ├─ Set validFrom date
  ├─ Set validTo date
  ├─ Offer stored in SingleProduct or ProductVariant
  ↓
At Product View (Marketplace):
  └─ OfferCleanupService.runForProduct() runs
     ├─ Check offer expiration (validTo < now)
     ├─ If expired: clear offer fields + log in OfferAuditLog
     └─ Update in-memory response with cleared offer
  ↓
At Cart Add:
  └─ Offer validity checked again (defensive)
  └─ If expired: use regular price
  ├─ Log audit trail
  └─ Validate date ranges (from < to)
  ↓
At Product List:
  └─ OfferCleanupService.runForList() runs in parallel
     ├─ Fires all cleanups concurrently
     └─ No in-memory mutation (list view doesn't need updates)
```

**OfferAuditLog Record:**
- Tracks every offer expiration
- Records: productId, variantId, prices, dates, clearReason
- Reason: EXPIRED_ON_READ (when detected at view time)
- Used for seller analytics + compliance

**Business Rules:**
- Offer price must be < regular price
- offerValidFrom must be < offerValidTo
- Cannot offer on wholesale products (separate tier pricing)
- Offer validation happens at **read time** (lazy evaluation)
- Expired offers auto-cleared, not permanently stored

---

### View Tracking Analytics (`src/marketplace/services/view-tracking.service.ts` & `store-view-tracking.service.ts`)

**Purpose:** Track product/store views for analytics and popularity ranking.

**View Tracking Logic:**

```
User Views Product/Store
  ↓
Check Cooldown:
  └─ Has user viewed this product in last 24 hours?
     ├─ YES: Skip (don't count duplicate)
     └─ NO: Proceed to log
  ↓
Determine User Identity:
  ├─ Logged-in user → use User.id
  └─ Guest → use sessionId/guestId
  ↓
Find or Create View Record:
  ├─ UserProductView (if user logged in)
  ├─ ProductViewSession (if guest)
  └─ Try upsert (one view per user per product)
  ↓
Increment viewCount:
  └─ On successful upsert → productId.viewCount++
  ↓
Fire-and-Forget:
  └─ Never awaited by caller
  └─ Never throws (errors logged only)
```

**Cooldown Logic:**
- 24-hour window per user/device
- Prevents view bombing
- Resets daily
- Used for "trending" calculation

**Database Tables:**
- `UserProductView` - Logged-in user views
- `ProductViewSession` - Guest views  
- `UserStoreView` - Logged-in user store views
- `StoreViewSession` - Guest store views

**View Impact:**
- Affects product ranking (popularity signal)
- Used for "trending" products
- Used for seller popularity
- Analytics dashboards

**Tracking Data Captured:**
- Product ID
- User ID (if logged in) or Guest ID
- View timestamp
- Deduplicated by 24-hour window

---

### Delivery Cost Calculation (`src/marketplace/services/delivery-calc.service.ts`)

**Purpose:** Dynamic delivery cost based on destination + package dimensions.

**Calculation Inputs:**
- Package weight (from product)
- Package dimensions (L × W × H)
- Destination city/area
- Delivery mode (home vs pickup)
- Koombiyo base rates

**Formula:**
```
volumetricWeight = (length × width × height) / 5000

chargeableWeight = max(actualWeight, volumetricWeight)

baseCost = deliveryRatePerKg × chargeableWeight

areaMultiplier = getAreaMultiplier(destinationCity)
  ├─ Colombo: 1.0x
  ├─ Suburbs: 1.2x
  └─ Rural: 1.5x

finalCost = baseCost × areaMultiplier

Example:
  Weight: 2kg, Dimensions: 30×20×10cm
  Volumetric Weight: (30×20×10)/5000 = 1.2kg
  Chargeable: max(2, 1.2) = 2kg
  Base Rate: 50 LKR/kg → 100 LKR
  Area: Colombo (1.0x) → 100 LKR
  Final: 100 LKR
```

**Factors Affecting Delivery Cost:**
1. **Package Dimensions** - Volumetric weight calculation
2. **Weight** - Actual weight vs volumetric
3. **Destination City** - Area multiplier
4. **Delivery Mode** - Home delivery might have surcharge
5. **Pickup Point** - May have fixed cost

**Stored in Database:**
- `Product.singleProduct.packageWeight`, dimensions
- `ProductVariant.packageWeight`, dimensions
- `WholesaleSingleProduct.packageWeight`, dimensions
- `WholesaleProductVariant.packageWeight`, dimensions

---


- Base info (title, brand, category, images, videos)
- Current price (offer price if active, else regular price)
- Stock status (In Stock, Low Stock, Out of Stock)
- Return policy (auto-determined from category)
- Delivery info (estimated delivery, delivery cost calculation)
- Seller profile (store name, rating, reviews)
- Warranty details
- Specifications + Highlights

**Variable Product Detail:**
- All base info + variant selection UI
- Each variant selectable with:
  - Variant name (auto-generated from options)
  - Current price (per variant)
  - Stock status (per variant)
  - Images (if variant level has images)
  - Variant-specific details (if customized)

**Wholesale Product Detail:**
- Base product info
- Tiered pricing table displayed
- Minimum order quantity clearly shown
- Total price calculated at different quantities

---

### Wishlist Management (`src/wishlist/`)

**Operations:**
- Add product to wishlist
- Remove from wishlist
- View wishlist with product details
- Wishlist count

**Business Rules:**
- One wishlist per user
- Can add both single and variable products
- For variable products: adds the product, not specific variant
- Redis-cached for performance (fast list views)
- Wishlist items returned with current prices (real-time)

**Triggers:**
- When product deleted → wishlist item removed
- When product price changes → wishlist shows new price
- When product goes out of stock → wishlist still shows item (with OOS indicator)

---

### Cart Management (`src/cart/`)

**Cart Model:**
- One cart per user (auto-created)
- Multiple cart items in cart
- Items can be for different sellers

**Add to Cart:**
- Validate product exists
- Validate variant exists (if variable product)
- Validate stock available
- Check seller not in holiday mode
- Create/update CartItem

**Cart Item Fields:**
- `quantity` - number of units
- `snapshotPrice` - unit price at time of add (for single products)
- For wholesale: no snapshot (price depends on total quantity)
- `isHidden` - soft-hide flag
- `hiddenReason` - reason for hiding (CartItemHiddenReason enum)

**Cart Validation (Critical Business Logic):**

```
Validation Runs:
1. On Demand (when user views cart)
2. Async BullMQ Job (periodic validation)
3. At Checkout (before order creation)

Checks Performed:

A. AVAILABILITY CHECKS (Remove/Hide Items)
   ├─ Product availability = false → HIDDEN (CartItemHiddenReason.PRODUCT_UNAVAILABLE)
   ├─ Product status = DELETED → HIDDEN
   ├─ Seller holiday mode = true → HIDDEN (CartItemHiddenReason.STORE_ON_HOLIDAY)
   ├─ Variant status = DISABLED → HIDDEN (variable products)
   └─ Product stock = 0 → HIDDEN (CartItemHiddenReason.OUT_OF_STOCK)

B. QUANTITY ADJUSTMENTS (Reduce Quantity)
   └─ If cart quantity > product stock → reduce to available stock

C. PRICE UPDATES (Track Changes)
   ├─ If offer expired → revert to regular price (PRICE_DECREASED if was on offer)
   ├─ If offer added → apply offer price (PRICE_DECREASED or PRICE_INCREASED)
   ├─ Track previous vs. new price

D. WHOLESALE MINIMUM ORDER QUANTITY
   └─ If cart quantity < MOQ for wholesale → FLAG (not removed, just flagged)

Validation Log Created:
{
  removed: { unavailable[], holidayMode[], outOfStock[], variantUnavailable[] },
  updated: { quantityReduced[], priceIncreased[], priceDecreased[] },
  flagged: { belowMOQ[] },
  hasChanges: boolean,
  source: 'BULL_JOB' | 'PLACE_ORDER'
}

User Notification:
- Validation logs marked as unread
- UI shows alerts for each category
- Users must acknowledge before proceeding to checkout
```

**Hidden Items Behavior:**
- Not removed from cart (recoverable if stock replenishes)
- Cannot proceed to checkout with hidden items
- Can manually remove
- Auto-unhide when conditions change (stock replenished, seller holiday ends, offer expires)

**Checkout Flow:**
1. User initiates checkout
2. Cart validation runs (one final check)
3. If hidden items exist → show alert, require acknowledgment
4. If wholesale items below MOQ → show warning
5. If all valid → proceed to order creation

---

## Order Management

### Order Creation Flow (`src/orders/`)

**Place Order Endpoint:**
1. User selects cart items (or subset)
2. User selects delivery mode:
   - HOME_DELIVERY → select address
   - PICKUP_POINT → select pickup point
3. User selects payment method:
   - CASH_ON_DELIVERY (COD)
   - CARD (payment processing)
4. System validates:
   - Cart items still valid
   - Stock still available
   - Seller not in holiday mode
   - Delivery address exists (if HOME)
   - Pickup point exists (if PICKUP)

**Order Creation Process:**

```
Place Order Request
  ↓
Create Purchase Entity (groups all items for one buyer)
  - purchaseId generated (date + serial)
  - deliveryMode, paymentMethod stored
  - deliveryAddress or pickupPoint stored
  ↓
For Each Seller Group (items grouped by seller):
  Create Order Entity (one per seller)
    - orderId generated (date + serial)
    - Status: PENDING
    - Totals calculated
    - Items reference Purchase
    ↓
  For Each CartItem:
    Create OrderItem
      - Product + variant snapshot
      - Price snapshot
      - Quantity reserved (decremented from stock)
      - Free items snapshot
    ↓
  Create OrderTrackingEvent (ORDER_PLACED)
    - Timestamp recorded
    - Event chain starts
    ↓
Delete CartItems (cleared from cart)
  ↓
Send Confirmation Email/SMS
```

**Order Entity Structure:**

```
Purchase (1 per order session)
  ├─ purchaseId (P + YYMMDD + serial, e.g., P260511000001)
  ├─ userId (buyer)
  ├─ deliveryMode (HOME or PICKUP)
  ├─ paymentMethod (COD or CARD)
  ├─ paymentStatus (PENDING, PAID, FAILED, REFUNDED)
  ├─ deliveryAddress (if HOME)
  ├─ pickupPoint (if PICKUP)
  ├─ subtotal, shippingTotal, grandTotal
  └─ orders[] (one per seller)

Order (1 per seller in purchase)
  ├─ orderId (YYMMDD + serial, e.g., 26051100000001)
  ├─ trackingNumber (same as orderId)
  ├─ sellerId (seller)
  ├─ status (PENDING → PROCESSING → READY_TO_SHIP → SHIPPED → DELIVERED)
  ├─ acceptDeadline (24h from placement)
  ├─ shipByDeadline (set when status → READY_TO_SHIP)
  ├─ subtotal, shippingFee, total
  ├─ codCollected (false initially)
  ├─ items[] (OrderItems)
  ├─ trackingEvents[] (status history)
  └─ payout (if fulfilled)

OrderItem (line item in order)
  ├─ productId, variantId (references)
  ├─ productName, variantName (snapshot)
  ├─ quantity, unitPrice, subtotal
  ├─ status (PENDING → ACCEPTED/REJECTED/CANCELLED)
  ├─ freeItems (snapshot)
  └─ sku, imageUrl
```

**Order Status Flow (Seller → Buyer):**

```
PENDING (order placed, awaiting seller acceptance)
  ├─ Deadline: 24h to accept
  ├─ Seller Action: Accept → ACCEPTED or Reject → REJECTED
  │
├─ PROCESSING (accepted, preparing shipment)
├─ READY_TO_SHIP (packed, awaiting pickup)
├─ SHIPPED (picked up by courier)
├─ IN_TRANSIT (in delivery network)
├─ OUT_FOR_DELIVERY (with delivery agent)
├─ DELIVERED (delivered to buyer)
│
└─ Alternative Paths:
   ├─ REJECTED (seller rejects within 24h)
   ├─ CANCELLED (buyer or seller initiates cancellation)
   ├─ RETURNING (return initiated by buyer)
   └─ RETURNED (return completed)
```

**Order Item Status (Independent):**
- PENDING (same as order)
- ACCEPTED (seller accepted)
- REJECTED (seller rejected)
- CANCELLED (buyer or seller cancelled)

**Order Event Tracking:**
- OrderTrackingEvent records each status change
- Event type logged (ORDER_PLACED, SHIPPED, DELIVERED, etc.)
- Timestamp + optional description stored
- Used for buyer tracking + audit trail

---

### Stock Management During Order Flow

**Stock Reservation:**
1. When `PlaceOrderDto` submitted → stock validated (current snapshot)
2. Order created → stock decremented by quantity per item
3. If order rejected within 24h → stock **restored**
4. If order cancelled → stock restored
5. If order delivered → stock permanently decremented

**Tracking:**
- `OrderItem.stockRestored` boolean tracks if restoration happened
- Prevents double-restoration

**Low Stock Alerts:**
- Each product has `lowStockThreshold` (e.g., 5 units)
- Seller notified when stock < threshold
- Affects "Low Stock" indicator in marketplace

---

### Order Cancellation

**Buyer Initiated Cancellation:**
- Allowed if order status = PENDING or PROCESSING (before shipment)
- Reason tracked (OrderCancellation record)
- Stock restored after cancellation
- Refund processed (for card payments)

**Seller Initiated Rejection:**
- 24-hour window to reject pending order
- Reason required (cancellationNote)
- Stock restored

**System Cancellation:**
- If payment fails → order auto-cancelled
- If seller doesn't accept within 24h → order expires (EXPIRED status)

---

## Seller Fulfillment

### Seller Orders Portal (`src/seller-orders/`)

**Seller Dashboard Shows:**
- New pending orders (awaiting acceptance)
- Orders in fulfillment (PROCESSING, READY_TO_SHIP)
- Shipped orders (tracking available)
- Delivered orders

**Seller Actions:**

1. **Accept Order**
   - Seller reviews order details
   - Confirms can fulfill
   - Status changes to PROCESSING
   - Acceptance deadline passes

2. **Reject Order**
   - Must happen within 24h of order placement
   - Provide rejection reason
   - Stock restored
   - Buyer notified
   - Order status = REJECTED

3. **Update Order Status**
   - PROCESSING (packing)
   - READY_TO_SHIP (packed, ready for pickup)
   - Ship (integrate with Koombiyo, generate waybill)

4. **Dropoff Points**
   - Sellers can manage dropoff locations
   - Used for Koombiyo courier pickups
   - Addresses stored in `SellerDropoffPoint`

---

## Payouts & Financials

### Commission Structure (`src/admin/commission-rates/`)

**Commission Applied Per Order Item:**

```
Order Item Revenue = quantity × unitPrice

Commission Rate Determined By:
  └─ Product Category (L3)
     └─ CommissionRate.rate (e.g., 2.5% = 2.50)

Commission Amount = Order Item Revenue × (Commission Rate / 100)

Example:
  Product: Smartphone, Category: Electronics → Commission Rate: 2.5%
  Order: 2 units × 10,000 = 20,000
  Commission: 20,000 × 2.5% = 500 LKR
```

**Admin Panel Features:**
- Set commission rates per L3 category
- View commission rate history
- Change rates (effective immediately for new orders)
- Commission changes only affect future orders (existing orders use rate at order time)

**Stored in:**
- `CommissionRate` - Current rate
- `CommissionRateHistory` - Rate changes over time

---

### Payout Flow (`src/payouts/`)

**Payout Calculation:**

```
For Each Order Accepted by Seller:

1. Order Fulfillment
   └─ Order Status = DELIVERED (or return completed)

2. Payout Creation (Status: PENDING)
   └─ Gross Amount = order total
   └─ Commission = calculated from category rate
   └─ Net Amount = Gross - Commission (before discounts/adjustments)

3. Payout Calculation (if COD)
   └─ Card Fee = if payment method = CARD (2-3%, configurable)
   └─ Total Discounts = if seller offers discounts
   └─ Final Net Amount = Gross - Commission - Card Fee - Discounts

4. Payout Breakdown
   └─ ItemizedDetails:
      ├─ Line items (products, qty, price)
      ├─ Discounts applied
      ├─ Commissions (by category)
      ├─ Card fees
      ├─ Returns deducted
      ├─ Penalties applied (late delivery, complaints)
      └─ Manual adjustments (admin-added refunds/charges)

5. Payout Status Transitions:
   PENDING (created)
   → SCHEDULED (due date set, will process on date)
   → PROCESSING (bank transfer initiated)
   → PAID (confirmed payment)
   OR
   → ON_HOLD (seller issue, compliance hold, payment failed)
```

**Payout Eligibility:**
- Seller bank details APPROVED
- Seller registration COMPLETE
- Minimum balance threshold met (if configured)
- No compliance holds

**Payout Scheduling:**
- Can be scheduled daily, weekly, or monthly
- BullMQ job `payout-scheduling` handles async processing
- Batch payouts grouped by seller/date

**Bank Details Snapshot:**
- At PROCESSING status, bank details captured (for audit trail)
- Protects against mid-process changes to bank account
- Account number masked in UI responses

**Payout Breakdown Structure:**
```json
{
  "items": [
    { "productName": "Shoe", "qty": 2, "price": 5000, "subtotal": 10000 }
  ],
  "commissions": [
    { "categoryName": "Footwear", "rate": 2.5, "amount": 250 }
  ],
  "cardFee": { "rate": 2.5, "amount": 250 },
  "returns": [
    { "trackingNo": "RET001", "productName": "Shoe", "amount": 5000 }
  ],
  "adjustments": [
    { "description": "Complaint resolution", "amount": -500 }
  ]
}
```

---

### Payment Records & Control Panel Payout Management (`src/control-panel/payouts/`)

**Purpose:** Super-admin interface for managing seller payouts and recording bank transfers.

**Key Features:**

#### **1. Payout Listing & Filtering**
- Filter by status (PENDING, SCHEDULED, PROCESSING, PAID, ON_HOLD)
- Date range filtering (payment dates)
- Seller filtering
- Amount range filtering
- Sort by date, amount, status, seller

#### **2. Bulk Payout Operations**

**Bulk Process:**
- Select multiple payouts
- Set status to PROCESSING
- Snapshot bank details (immutable copy for audit)
- Record payment initiation timestamp
- Create PaymentRecord linking all payouts

**Bulk Hold:**
- Hold multiple payouts for compliance/verification
- Set onHoldReason (optional description)
- Notify sellers of holds
- Create audit log entry

**Bulk Reschedule:**
- Change scheduled payment date
- Keep status SCHEDULED
- Log reschedule reason

**Bulk Requeue:**
- Return failed payouts to pending queue
- Reset processing timestamps
- Allow retry after resolution

**Set Status Override:**
- Manually set payout status
- Requires reason for compliance
- Create audit trail

#### **3. Bank Transfer Payment Recording**

**Process:**
```
Super-admin Actions:
  1. Upload bank transfer proof (PDF/image/document)
  2. Enter payment date
  3. Enter total amount
  4. Select type: BATCH, ORDER, SELLER, BULK
  5. Select which payouts were included in transfer
  6. Add notes/reference number
  ↓
System Creates PaymentRecord:
  - Links to all selected payouts
  - Updates each payout status to PAID
  - Stores document reference (S3 URL)
  - Records timestamp + admin user
  ↓
Audit Trail Created:
  - PaymentRecord entry
  - PayoutStatusLog for each updated payout
  - Immutable proof of payment
```

**Record Types:**
- **ORDER** - Single order payout
- **SELLER** - Multiple orders for one seller  
- **BATCH** - Multiple sellers grouped
- **BULK** - Large batch (50+ payouts)

#### **4. Payout Status Display in Control Panel**

**Payout Status Lifecycle:**
```
PENDING (created by system)
  └─ Admin reviews calculation
     ├─ Approve/schedule
     └─ Hold if issues

SCHEDULED (scheduled payment date set)
  └─ Future payment pending
     ├─ Can reschedule
     └─ Can hold before payment

ON_HOLD (payment blocked)
  └─ Reason: compliance issue, verification, etc.
     ├─ Seller notified
     └─ Can requeue when resolved

PROCESSING (payment initiated)
  └─ Bank transfer initiated
     ├─ Bank details snapshotted
     ├─ Payment record linked
     └─ Awaiting bank confirmation

PAID (payment confirmed)
  └─ Bank transfer confirmed
     ├─ Payment proof recorded
     ├─ Seller notified
     └─ Final status - immutable
```

#### **5. Payout Breakdown Display**

**Shows Complete Calculation:**
```
Order Total: 100,000 LKR

Breakdown:
  Items Revenue: 100,000
    - Commission (2.5%): -2,500
    - Card Fee (2.5%): -2,500
  
  Adjustments:
    - Refunds: -10,000
    - Penalties: -1,000
    + Bonuses: +1,000
  
  Net Payout: 80,000 LKR
```

**Commission Calculation:**
- Based on product category L3
- Commission rate per category
- Applied at order creation (immutable)
- Recalculated if returns added

#### **6. Bank Details Snapshot**

**Captured at PROCESSING:**
```
Seller: ABC Store
Account Holder: Abdul Rahman
Bank: Commercial Bank
Branch: Colombo
Account Number: XXXX-XXXX-XXXX-5678
SWIFT: CBCILKLC
```

**Purpose:**
- Audit trail (prove which account paid)
- Prevents account changes during payment
- Compliance: proof of payment destination
- Dispute resolution

**Visibility:**
- Full details shown in Control Panel
- Masked in seller portal
- Only last 4 digits in notifications

---



## Logistics Integration

### Koombiyo Delivery Integration (`src/logistics/koombiyo/`)

**Purpose:** Manage shipments through Koombiyo courier service.

**Key Features:**

1. **Waybill Management**
   - Pre-allocated waybill numbers from Koombiyo
   - `KoombiyoWaybill` table stores allocation pool
   - When order shipped → waybill assigned
   - Waybill number used for tracking

2. **Shipment Creation**
   - Order status → READY_TO_SHIP
   - System creates Koombiyo shipment request
   - Shipment includes:
     - Order items + quantities
     - Package dimensions + weight
     - Delivery address (buyer address)
     - Seller address (return address)

3. **Shipment Types**
   - HOME_DELIVERY (to buyer's address)
   - PICKUP_POINT (to Koombiyo pickup point)

4. **Pickup Requests**
   - Seller initiates pickup request
   - Specifies pickup address, qty, vehicle type (bike/three-wheel/lorry)
   - Koombiyo assigns rider + time window
   - Tracking via `KoombiyoPickupRequest`

5. **Status Synchronization**
   - Koombiyo sends webhooks with delivery status updates
   - Webhook processor updates Order status:
     - SHIPPED
     - IN_TRANSIT
     - OUT_FOR_DELIVERY
     - DELIVERED
     - DELIVERY_FAILED
   - OrderTrackingEvent updated with each status

6. **Return Management**
   - Buyer initiates return
   - Return shipment created via Koombiyo
   - Return address used (from SellerAddressDetails)
   - Tracking linked to order

**Database Entities:**
- `KoombiyoWaybill` - Waybill allocation
- `KoombiyoOrder` - Order shipment info
- `KoombiyoPickupRequest` - Seller pickup requests
- `KoombiyoPickupPoint` - Pickup locations

**Integration Points:**
- Delivery cost calculated based on:
  - Package weight
  - Delivery mode (home vs pickup)
  - Destination city/area
- Estimated delivery time calculated from:
  - Delivery mode
  - City distance
  - Current workload

---

## Administrative Controls

### Admin Authentication & Roles (`src/admin/auth/`)

**Admin User Model:**
- Email + password auth (separate from buyer/seller)
- Roles: SUPER_ADMIN, ADMIN, MODERATOR, VIEWER
- Role-based permissions (stored as string array)

**Permission Types:**
- SELLER_REVIEW (review seller registrations)
- PRODUCT_REVIEW (review products)
- COMMISSION_RATES (manage commissions)
- PAYOUT_APPROVE (approve payouts)
- ADMIN_MANAGE (create/manage admins - SUPER_ADMIN only)

### Control Panel Auth (`src/control-panel/auth/`)

**Purpose:** Separate authentication system for super-admins/finance staff.

**Control Panel User Model:**
- Email + password authentication (SHA256 hashing)
- Separate from Admin users (different permission levels)
- User ID format: CP-LK-XXXXXXXX
- Active status tracking

**Key Features:**
- Login with email/password
- Password change workflow
- Last login timestamp tracking
- Account activation/deactivation
- Used by finance team to manage payouts

**Usage Context:**
- Recording payment batches (bank transfer proofs)
- Approving/rejecting payout requests
- Bulk payout operations
- Access to financial data only (no seller/admin controls)

---

### Master Data Management (`src/master-data/` & `src/admin/master-data/`)

**Categories:**
- Hierarchical structure (L1 → L2 → L3)
- L3 categories = leaf nodes (products mapped here)
- Each category has:
  - `slug` for URLs
  - `sortOrder` for display ordering
  - `ReturnConditionCode` (determines return policy)
  - Icon/image URL

**Brands:**
- Master list of product brands
- Linked to products
- Supports logo URL
- Can be marked inactive

**Banks & Branches:**
- Bank master data (code, name, SWIFT)
- Branches per bank (code, address)
- Used for seller bank details registration

**Locations (Geographic Hierarchy):**
- Country (e.g., Sri Lanka)
- Province/State (e.g., Western)
- District (e.g., Colombo) - Linked to Koombiyo districts
- City/Area (e.g., Colombo Fort) - Linked to Koombiyo cities
- Multi-language support (English, Sinhala, Tamil)

**Business Categories (Portal Business):**
- Separate from product categories
- Used for directory listings
- Supports L1/L2/L3 hierarchy
- Different use case (business directory vs ecommerce)

---

### Rejection Reasons Management

**Purpose:** Admin-managed list of reasons for rejections.

**Types:**
- `RejectionReason` - Seller registration rejection reasons
- `ProductRejectionReason` - Product rejection reasons

**Structure:**
- Section (STORE, BUSINESS_DETAILS, BANK_DETAILS, etc.)
- Field name (storeName, picNicNumber, etc.)
- Code (short identifier, e.g., "INVALID_FORMAT")
- Label (description shown to seller)
- isActive (can be deactivated)

**Usage:**
- When admin rejects: select reason codes
- Seller receives reason codes + optional custom message
- Admin can add custom rejection reasons on-the-fly

---

## Seller Account Management (Post-Registration)

### Seller Account Updates (`src/partner-account/ecommerce/seller-details/`)

**Purpose:** After seller registration is complete, sellers can update their account information through individual modules.

**Update Modules (Each with Independent Review Process):**

1. **Store Details Updates** (`store/`)
   - Update store name (restricted: 180-day cooldown)
   - Update banner/logo
   - Update categories
   - Status: `pendingStoreName*` fields track pending changes

2. **Business Details Updates** (`business-details/`, `company-info/`, `seller-info/`)
   - Update company info (legal name, registration number, certificate)
   - Update person in charge (PIC) details
   - Update seller info (for LOCAL_SELLER)
   - 24-hour cooldown between submissions

3. **Bank Details Updates** (`bank-details/`)
   - Change payout account holder name
   - Change account number
   - Change bank/branch
   - Update bank statement
   - 24-hour cooldown

4. **Address Details Updates** (`address-details/`)
   - Update business, warehouse, or return addresses
   - Change contact information
   - 24-hour cooldown

5. **Business Type Updates** (LOCAL_SELLER → COMPANY)
   - Seller can upgrade from individual to company
   - Requires mobile + email OTP verification
   - New business WhatsApp verification required
   - Cannot downgrade from COMPANY back to LOCAL_SELLER

**Key Business Rules for Post-Registration Updates:**
- All updates require **24-hour cooldown** between submissions
- Admin must approve each update
- If rejected: **48-hour auto-revert** window (seller can revert and try again)
- Some fields have longer restrictions (e.g., 180-day store name lock)
- `SellerAccountAutoRevertCron` runs every 6 hours to auto-revert expired rejections

**Affected Database Fields:**
- All pending fields prefixed with `pending*` (e.g., `pendingLegalName`, `pendingBankDetails*`)
- Review status tracked separately (`pending*ReviewStatus`)
- Rejection reasons in `pending*ReviewReasons[]`
- Auto-revert timestamps (`pending*AutoRevertAt`)

**Update Request Record:**
- `SellerReview` table tracks each review session
- `AccountUpdateReview` table tracks post-registration update reviews
- Field-level decisions stored as JSON
- Admin notes captured for feedback to seller

---

### Seller Account Security (`src/partner-account/ecommerce/account-security/`)

**Purpose:** Seller security settings (password management, two-factor auth).

**Features:**
- Seller password change workflow (similar to buyer)
- Security preference management
- Session management
- Account lock/unlock controls

---

### Seller Payments (`src/partner-account/ecommerce/payments/`)

**Purpose:** Seller payment method management.

**Features:**
- View confirmed bank details
- Payment status tracking
- Payout availability status

---

## Scheduled Jobs & Cron Services

### Overview

The system uses multiple scheduled jobs (NestJS `@Cron`) and BullMQ processors for async operations:

| Job | Frequency | Purpose | Impact |
|-----|-----------|---------|--------|
| **Order Expiry** | Every minute | Expire pending orders (24h deadline) + ready-to-ship orders (ship-by deadline) | Auto-cancels orders, restores stock |
| **Seller Account Auto-Revert** | Every 6 hours | Revert rejected seller changes after 48h window | Clears pending fields, allows resubmission |
| **Cart Cleanup** | Daily 3 AM | Purge stale validation logs (7+ days) and hidden cart items | DB maintenance |
| **Waybill Pool Refill** | Daily 6 AM | Refill Koombiyo waybill allocation pool | Ensures waybills available for shipments |
| **Koombiyo Return Sync** | Daily 2 AM | Synchronize return statuses with Koombiyo | Updates order tracking |
| **Cart Validation** | On-demand + Periodic | Validate cart items, update stock/prices | Ensures cart consistency |
| **Account Deletion** | On-demand (after 7 days) | Anonymize user/seller data | GDPR compliance |
| **Payout Scheduling** | Configurable | Process scheduled payouts to sellers | Payments to bank |

### Detailed Cron Jobs

#### **1. Order Expiry Cron** (`src/orders/cron/order-expiry.cron.ts`)

**Runs Every Minute**

**Job 1: Expire Overdue PENDING Orders**
```
Find Orders where:
  - status = PENDING
  - acceptDeadline < now()
  ↓
For each expired order:
  - Change status to EXPIRED
  - Set all items status to CANCELLED
  - Restore stock for all items
  - Create OrderTrackingEvent (ORDER_EXPIRED)
  - Notify buyer via email
```

**Job 2: Expire Unshipped READY_TO_SHIP Orders**
```
Find Orders where:
  - status = READY_TO_SHIP
  - shipByDeadline < now()
  ↓
For each expired order:
  - Change status to EXPIRED
  - Set all items status to CANCELLED
  - Restore stock for all items
  - Create OrderTrackingEvent (ORDER_EXPIRED)
  - Notify seller + buyer
```

**Business Logic:**
- 24-hour acceptance deadline starts when order placed
- Ship-by deadline set when status moves to READY_TO_SHIP
- Expired orders cannot be resumed
- Stock must be restored to prevent inventory loss

---

#### **2. Seller Account Auto-Revert Cron** (`src/admin/seller-account-changes/cron/seller-account-auto-revert.cron.ts`)

**Runs Every 6 Hours**

**Purpose:** Auto-revert rejected seller account changes after 48-hour rejection window expires.

**Logic:**
```
Find all BusinessDetails where:
  - pending*ReviewStatus = REJECTED
  - pending*AutoRevertAt < now()
  
For each:
  - Clear all pending fields (pending*)
  - Reset review status to null
  - Allow seller to resubmit

Also handles:
  - Store Name reversion
  - Bank Details reversion  
  - Address Details reversion
  - Business Type reversion
```

**Impact:**
- Prevents permanent lockout of sellers
- Allows multiple resubmission attempts
- Graceful failure recovery

---

#### **3. Cart Cleanup Cron** (`src/cart/services/cart-cleanup.service.ts`)

**Runs Daily at 3 AM**

**Operations:**
1. Delete `CartValidationLog` entries older than 7 days
2. Delete soft-hidden `CartItem` records older than 7 days
   - Items marked `isHidden = true` for 7+ days deleted permanently
   - Assumption: if hidden for week, user has abandoned

**Business Logic:**
- Prevents unbounded log table growth
- Cleans up stale cart data
- Preserves active carts indefinitely

---

#### **4. Waybill Pool Refill Cron** (`src/logistics/koombiyo/waybill/waybill-sync.cron.ts`)

**Runs Daily at 6 AM**

**Purpose:** Maintain pool of pre-allocated Koombiyo waybill numbers.

**Logic:**
```
Current Pool Check:
  └─ Count available waybills (isUsed = false)
  
If Count < Threshold (e.g., 100):
  └─ Call Koombiyo API to allocate more waybills
  └─ Store in KoombiyoWaybill table
  └─ Log allocation count

When Order Ships:
  └─ Assign next available waybill
  └─ Mark isUsed = true
```

**Business Logic:**
- Pre-allocation prevents shipment delays
- Ensures waybills always available
- Automatic top-up prevents pool exhaustion

---

#### **5. Koombiyo Return Sync Cron** (`src/logistics/koombiyo/returns/koombiyo-return.cron.ts`)

**Runs Daily at 2 AM**

**Purpose:** Synchronize return shipment statuses from Koombiyo API.

**Logic:**
```
For each return shipment:
  1. Query Koombiyo API for status
  2. Update KoombiyoOrder status
  3. Update Order.status if status changed
  4. Create OrderTrackingEvent with new status
  5. Notify buyer of return progress
```

**Statuses Synced:**
- RETURN_INITIATED
- RETURN_IN_TRANSIT
- RETURN_AT_WAREHOUSE
- RETURN_RECEIVED
- RETURN_PROCESSING
- REFUND_ISSUED

---

### BullMQ Async Processors

#### **1. Cart Validation Processor** (`src/cart/processors/cart-validation.processor.ts`)

**Queue:** `cart-validation`

**Purpose:** Async validation of cart items (stock, prices, seller status).

**Trigger:**
- On-demand via `cartValidationQueue.add()`
- Runs when cart accessed or before checkout

**Process:**
1. Validate stock availability
2. Check offer expiration
3. Verify seller not in holiday mode
4. Detect price changes
5. Check wholesale MOQ
6. Create CartValidationLog with changes
7. Hide unavailable items

---

#### **2. Buyer Account Deletion Processor** (`src/account-deletion/jobs/buyer-deletion.processor.ts`)

**Queue:** `buyer-account-deletion`

**Trigger:** After 7-day recovery window expires

**Process:**
1. Find AccountDeletionRequest with scheduledDeletionAt < now()
2. Load buyer account
3. Anonymize personal data
4. Hash email/mobile
5. Delete cart, wishlist
6. Create DeletionAuditLog
7. Mark status as COMPLETED

---

#### **3. Seller Deletion Processor** (`src/seller-account-deletion/jobs/seller-deletion.processor.ts`)

**Queue:** `seller-account-deletion`

**Trigger:** After 7-day recovery window expires

**Process:**
1. Find SellerDeletionRequest with scheduledDeletionAt < now()
2. Load seller account
3. Deactivate all products
4. Mark orders as final
5. Anonymize seller details
6. Hash email/mobile
7. Mark status as COMPLETED

---

#### **4. Payout Scheduling Processor** (`src/payouts/processors/payout-scheduling.processor.ts`)

**Queue:** `payout-scheduling`

**Purpose:** Async processing of scheduled seller payouts.

**Trigger:** Scheduled via admin control panel or automatic payouts

**Process:**
1. Aggregate orders by seller
2. Calculate net amount (commissions, fees, adjustments)
3. Create Payout records
4. Snapshot bank details
5. Queue for payment processing
6. Log payout initiation

---

## Monitoring & Observability

### Health Module (`src/health/`)

**Purpose:** Kubernetes/Docker health check endpoints.

**Endpoints:**
- `/health` - Liveness probe (app running)
- `/health/ready` - Readiness probe (ready for traffic)

**Checks:**
- Redis connectivity (`redis.health.ts`)
- Database connectivity
- Service dependencies

**Used By:** Kubernetes deployment config for pod health management.

---

### Metrics Module (`src/metrics/`)

**Purpose:** Prometheus metrics collection and exposure.

**Key Files:**
- `metrics.service.ts` - Metrics collection
- `metrics.interceptor.ts` - Request metrics (HTTP duration, status codes)
- `metrics.guard.ts` - Access control to /metrics endpoint
- `metrics.controller.ts` - Prometheus-formatted metrics endpoint

**Metrics Tracked:**
- HTTP request duration (histogram)
- HTTP request count (counter) by status code
- Database query times
- Business metrics (orders created, payouts processed, etc.)

**Endpoint:** `/metrics` (Prometheus format)

**Security:** Protected by API key guard (configurable).

---

## Portal Business Directory

### Overview

**Purpose:** Separate from ecommerce product listings. This is a **business directory** for B2B discovery.

**Key Difference:**
- **Products Module** - Ecommerce product listings (multi-vendor marketplace)
- **Portal Business** - Business directory (company profiles, hours, ratings)

### Portal Business Modules

#### **1. Business Registration** (`src/portal-business/registration/`)

**Purpose:** B2B business registration workflow.

**Registration Steps:**
1. ACCOUNT - Create buyer user account
2. BUSINESS_DETAILS - Enter business info
3. CONTACT_DETAILS - Add contact persons
4. ADDRESS_DETAILS - Business location
5. COMPLETE - Registration finished

**Business Entity:**
- One listing per buyer account (`ownerUserId` unique)
- Business ID: `PP-LK-BS-XXXXXXXX`
- Status: DRAFT → APPROVED → SUSPENDED

**Required Fields:**
- Business name
- Description
- Main category (L1/L2/L3)
- Contact person + designation
- Establishment year
- Employee range
- Registration type + number
- Contact channels (mobile, WhatsApp, landline, fax)
- Business hours (per day + time slots)
- Service area (all-island or specific areas)
- Address (coordinates for map)

**Contact Channels:**
- Each channel has E.164 format phone number
- Verification status tracked
- Multiple channels per business (e.g., 2 mobiles + 1 WhatsApp)

**Business Hours:**
- Per-day configuration (Mon-Sun)
- Can set 24-hour mode
- Multiple time slots per day (e.g., 9-12, 2-5)
- Or same hours for all days

**OTP Verification:**
- Contact verification for mobile/WhatsApp
- Prevents spam registrations
- E164 format enforcement

---

#### **2. Business Categories** (`src/portal-business/categories/`)

**Purpose:** Directory categories (different from product categories).

**Hierarchy:** L1 → L2 → L3 categories

**Examples:**
- L1: Restaurants
  - L2: Fast Food
    - L3: Burger Outlets
  - L2: Fine Dining
    - L3: Italian Restaurants

**Features:**
- Icon/image per category
- Sort order control
- Show on homepage (featured)
- Active/inactive status

**Business Links:**
- Business can select multiple sub-categories
- Main category + related links
- Used for discovery + filtering

---

#### **3. Business Media** (`src/portal-business/media/`)

**Purpose:** Business-specific media (separate from product media).

**Content Types:**
- Business logo
- Cover image
- Photo gallery
- Video gallery

---

### Portal Business Lookup

**Buyer Flow:**
1. Browse directory by category
2. Filter by ratings, hours, location
3. View business profile
4. See contact details + hours
5. Make inquiry/call/WhatsApp

**Seller Flow (Business Owner):**
1. Create or claim business listing
2. Add photos, hours, contact info
3. Manage ratings/reviews
4. Update status

---

## Internal Utilities

### Internal Module (`src/internal/`)

**Purpose:** Internal endpoints for development, testing, and maintenance.

**Endpoints:**

#### **1. Cleanup Service** (`services/cleanup.service.ts`)

**Endpoints:**
- `DELETE /internal/cleanup/buyer/:userId` - Completely erase buyer orders
- `DELETE /internal/cleanup/seller/:sellerId` - Completely erase seller orders

**Use Cases:**
- Test database cleanup
- Remove test data
- Development/staging environment maintenance

**Operations:**
- Delete OrderTrackingEvents
- Delete OrderItems
- Delete Orders
- Delete Purchases
- Cascade delete related data

**WARNING:** Permanent deletion (not soft delete like production).

---

#### **2. Simulate Service** (`services/simulate.service.ts`)

**Purpose:** Simulate real-world scenarios for testing.

**Scenarios:**
- Simulate order delivery (auto-progress status)
- Simulate payment processing
- Simulate delivery failures
- Simulate return flows

**Use Cases:**
- QA testing without manual Koombiyo integration
- End-to-end testing
- Demo/staging environment automation

---



### Buyer Account Deletion (`src/account-deletion/`)

**Compliance Requirements:**
- 7-day recovery window (GDPR right to be forgotten)
- User can cancel deletion within 7 days by logging in
- After 7 days: async job executes anonymization
- All personal data removed

**Anonymization Process:**
1. Hash identifiers:
   - `emailHashHmac` - preserve for duplicate detection
   - `mobileHashHmac` - preserve for duplicate detection
2. Clear personal fields:
   - `fullName`, `email`, `mobile` set to NULL
   - `profilePictureUrl`, `birthday`, `gender` set to NULL
3. Mark in registry:
   - Add to `DeletedEmailRegistry` (prevent re-registration with same email within period)
4. Keep order records (for refund tracking)
5. Delete wishlist + cart

**Deletion Audit Trail:**
- `DeletionAuditLog` records each event:
  - REQUEST_INITIATED
  - OTP_SENT
  - OTP_VERIFIED
  - PENDING_DELETION_STARTED
  - RECOVERED_VIA_LOGIN
  - DELETION_JOB_STARTED
  - DELETION_JOB_COMPLETED
- accountIdHash preserved (HMAC of user ID, survives anonymization)

---

### Seller Account Deletion (`src/seller-account-deletion/`)

**Same flow as buyer deletion with seller-specific eligibility checks:**
- No active orders
- No pending payouts
- No payment processing
- Commission calculations completed

---

## Cross-Module Dependencies

### Dependency Matrix

| Module | Depends On | Critical Impact |
|--------|-----------|-----------------|
| **Orders** | Products, Cart, Stock, Seller, User | Any product/seller change affects order creation |
| **Cart** | Products, Marketplace, Seller | Product changes trigger cart validation |
| **Products** | Categories, Brands, Media, Admin Review | Product rejection/approval affects marketplace |
| **Marketplace** | Products, Categories, Offers, Delivery | Search/filtering depends on product data |
| **Seller Hub** | Orders, Products, Payouts | Dashboard aggregates cross-module data |
| **Payouts** | Orders, Commission Rates, Bank Details | Payout calculation requires all three |
| **Logistics** | Orders, Products, Addresses | Shipment creation needs complete order data |
| **Admin** | Sellers, Products, Categories, Brands | Admin approvals unlock seller/product actions |
| **Auth** | Users, Sellers | Login/signup gates all other features |

### Data Flow Examples

**Example 1: Product Price Change**
```
Seller Updates Product Price
  ↓
CartValidationService runs
  ├─ Detects price change
  ├─ Records in CartValidationLog (priceIncreased/priceDecreased)
  ├─ Marks cart as dirty
  └─ Notifies user of changes
  ↓
At Checkout:
  ├─ Validate price hasn't changed again
  ├─ Use current price at order time
  └─ If price decreased → benefit buyer; if increased → buyer must re-confirm
```

**Example 2: Seller Holiday Mode Enabled**
```
Seller Sets Holiday Mode
  ↓
CartValidationService runs
  ├─ Finds all cart items from this seller
  ├─ Marks as HIDDEN (CartItemHiddenReason.STORE_ON_HOLIDAY)
  ├─ User cannot checkout
  └─ Notifies user of unavailability
  ↓
When Holiday Mode Disabled:
  ├─ Cart items auto-unhide
  ├─ Prices re-validated
  └─ User can proceed to checkout
```

**Example 3: Product Rejection After Seller Approval**
```
Admin Rejects Product
  ↓
Product Status = REJECTED
  ↓
If Product Was Published:
  ├─ Marketplace listing removed
  ├─ Carts with this product notified
  ├─ Cart items hidden (PRODUCT_UNAVAILABLE)
  └─ Cannot add new cart items
  ↓
Seller Must Fix Issues:
  ├─ Edit product
  ├─ Resubmit for review
  └─ Admin reviews again
```

**Example 4: Category Return Code Changes**
```
Admin Changes Category Return Policy (C1 → C6)
  ↓
Existing Products in Category:
  ├─ Return policy auto-updates on next view
  ├─ Existing orders unaffected
  └─ New orders show new return policy
  ↓
Marketplace Display:
  └─ Product cards update return tag (next refresh)
```

---

## Impact Analysis Guide

### When Adding a Feature

**Questions to Ask:**

1. **Does it involve seller registration?**
   - Impact: Store, BusinessDetails, BankDetails, SellerAddressDetails
   - Consider: Admin approval flow, field validations, account update restrictions

2. **Does it involve products?**
   - Impact: Product lifecycle, cart validation, marketplace search
   - Consider: Product types (single/variable/wholesale), offer management, review flow

3. **Does it involve orders?**
   - Impact: Stock management, delivery calculation, payout calculation
   - Consider: Order status flow, item-level status, cancellation logic

4. **Does it involve pricing/commissions?**
   - Impact: Payout calculation, marketplace display, cart totals
   - Consider: Commission rate timing, offer date validation, wholesale tiers

5. **Does it involve seller account changes?**
   - Impact: SellerAccount status, registration flow, account update reviews
   - Consider: 24-hour cooldown restrictions, field-level approvals, auto-revert timers

### When Removing a Feature

**Areas to Review:**

1. **Backward Compatibility:** Are existing orders/products depending on this?
2. **Data Cleanup:** What happens to orphaned data?
3. **Seller Impact:** Can sellers still use platform without this feature?
4. **Admin Impact:** Does admin workflow rely on this?
5. **Payment Impact:** Does payout calculation use this data?

### When Modifying Business Rules

**Examples & Impacts:**

**Scenario 1: Change OTP Expiration from 2 mins to 5 mins**
- Impact: Auth module, all OTP-based flows (email verification, mobile change, password reset)
- Affected: signup time, account deletion recovery, security settings
- No data migration needed (runtime change)

**Scenario 2: Change Commission Rate Calculation**
- Impact: Payout calculation, payout breakdown display, margin calculations
- Affected: All new orders, payout processing
- Existing payouts unaffected (commission captured at order time)
- Migration: None required if only changing commission rate master data

**Scenario 3: Change Return Policy Categories**
- Impact: Marketplace display, return eligibility at order time
- Affected: Product view pages, return request validation
- Existing orders unaffected (return policy determined at order creation)
- Migration: Consider showing return policy change on affected product listings

**Scenario 4: Change Holiday Mode Duration Limit**
- Impact: CartValidationService, order creation, seller notifications
- Affected: Sellers with active holiday mode, buyers attempting checkout
- No data migration (runtime logic)

**Scenario 5: Change Seller Registration Step Order or Lock**
- Impact: Partner registration flow, seller eligibility checks
- Affected: New seller registrations, existing incomplete registrations
- Migration: Need to decide on existing incomplete registrations (auto-complete, lock, or notify)

### Checklist for Feature Changes

- [ ] Identify all tables/entities affected
- [ ] Check for foreign key constraints
- [ ] Review business rule validations that depend on this feature
- [ ] Identify async jobs (BullMQ) that need updates
- [ ] Check caching layers (Redis) for invalidation logic
- [ ] Review admin panel features that use this data
- [ ] Check test coverage for affected flows
- [ ] Plan data migration if schema changes required
- [ ] Verify impact on seller/buyer experience
- [ ] Test full workflows (signup → product → order → payout)
- [ ] Validate backward compatibility with existing data

---

## Critical Validations & Business Rules Summary

### Stock Management Rules
- Stock reserved on order placement (not on cart add)
- Stock restored on order cancellation/rejection within 24h
- Out of stock → product status auto-changes to OUT_OF_STOCK
- Low stock threshold triggers seller alerts (configurable per product)

### Offer Management Rules
- Offer price must be lower than regular price
- Offer dates must be valid (from < to)
- Expired offers reverted to regular price (via cleanup cron)
- Wholesale products cannot have regular offers

### Cart Validation Rules
- Stock validated at checkout (snapshot only, final check at order time)
- Holiday mode prevents checkout entirely
- Hidden items prevent checkout completion
- Wholesale items must meet minimum order quantity

### Order Eligibility Rules
- Seller must be APPROVED (registration complete)
- Seller must not be in holiday mode
- Product must be available (not deleted, status = APPROVED)
- Buyer must have delivery address (for home delivery)
- Buyer must select valid pickup point (for pickup delivery)

### Payout Eligibility Rules
- Bank details must be APPROVED
- Order must be DELIVERED or return completed
- Seller must not have compliance holds
- Commission rate applied from category at order time

### Seller Registration Rules
- 4 steps sequential: Store → Business → Bank → Address
- Each step must be APPROVED before next step unlocked
- Field-level approval: all fields must pass for step approval
- 180-day restriction on store name changes (post-approval)
- 24-hour cooldown on account update submissions (post-approval)
- 48-hour auto-revert if update rejected (post-approval)

### Return Policy Rules
- Determined by category, not product type
- Non-returnable categories (C6, C7, C8) have no return window
- Returnable categories (C1-C5) have 14-day return window
- Return eligibility validated at order time (category lookup)
- Seller cannot override return policy

---

**Document Version:** 1.0
**Last Updated:** 2026-08-11
**Scope:** All modules in `src/` directory
**Audience:** Backend developers, product managers, QA engineers

