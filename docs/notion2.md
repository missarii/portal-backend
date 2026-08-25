# 📋 Portal E-commerce Platform Database Schema Documentation

## 💾 DATABASE SCHEMA

### Database Schemas

- **shared:** Cross-domain tables (users, auth, master data)
- **ecommerce:** Ecommerce-specific tables (sellers, stores, products)
- **portal_business:** Portal business tables (admin, reviews)

### Key Tables

### shared.users

```sql
id                    VARCHAR(25) PRIMARY KEY  -- CUID format
user_id               VARCHAR(20) UNIQUE       -- PL-USER-LK-XXXXXXX
full_name             VARCHAR(255)
username              VARCHAR(50) UNIQUE
email                 VARCHAR(255) UNIQUE
mobile                VARCHAR(20) UNIQUE
mobile_verified       BOOLEAN DEFAULT FALSE
whatsapp_number       VARCHAR(20) UNIQUE
whatsapp_verified     BOOLEAN DEFAULT FALSE
email_verified        BOOLEAN DEFAULT FALSE
password_hash         VARCHAR(255)
salt                  VARCHAR(255)
birthday              DATE
gender                VARCHAR(10)             -- 'MALE', 'FEMALE'
nationality_id        VARCHAR(25)             -- REFERENCES shared.countries
profile_picture_url   VARCHAR(500)
created_at            TIMESTAMP DEFAULT NOW()
last_login_at         TIMESTAMP
status                VARCHAR(20) DEFAULT 'ACTIVE'  -- 'ACTIVE', 'SUSPENDED', 'DELETED'
auth_method           VARCHAR(20) DEFAULT 'PASSWORD'  -- 'PASSWORD', 'GOOGLE', 'FACEBOOK'
social_login_id       VARCHAR(255)
preferences           JSONB                    -- User preferences
timezone              VARCHAR(50) DEFAULT 'Asia/Colombo'
terms_accepted        BOOLEAN DEFAULT FALSE
terms_accepted_at     TIMESTAMP
pending_email         VARCHAR(255)
pending_email_change_expires_at TIMESTAMP
pending_whatsapp      VARCHAR(20)
pending_whatsapp_change_expires_at TIMESTAMP
pending_mobile        VARCHAR(20)
pending_mobile_change_expires_at TIMESTAMP
```

### shared.countries

```sql
id                    VARCHAR(25) PRIMARY KEY  -- CUID format
code                  VARCHAR(5) UNIQUE        -- ISO 3166-1 alpha-2
iso3                  VARCHAR(5) UNIQUE        -- ISO 3166-1 alpha-3
numeric_code          VARCHAR(5)               -- ISO 3166-1 numeric
name                  VARCHAR(100) NOT NULL
official_name         VARCHAR(255)
capital               VARCHAR(100)
currency              VARCHAR(5)
currency_name         VARCHAR(100)
currency_symbol       VARCHAR(10)
phone_code            VARCHAR(10)
region                VARCHAR(50)
subregion             VARCHAR(50)
flag_emoji            VARCHAR(10)
flag_url              VARCHAR(500)
is_active             BOOLEAN DEFAULT TRUE
sort_order            INTEGER DEFAULT 0
created_at            TIMESTAMP DEFAULT NOW()
updated_at            TIMESTAMP DEFAULT NOW()
```

### shared.provinces

```sql
id                    VARCHAR(25) PRIMARY KEY  -- CUID format
code                  VARCHAR(10) NOT NULL
name                  VARCHAR(100) NOT NULL
name_local            VARCHAR(100)            -- Sinhala
name_tamil            VARCHAR(100)            -- Tamil
is_active             BOOLEAN DEFAULT TRUE
sort_order            INTEGER DEFAULT 0
country_id            VARCHAR(25) NOT NULL    -- REFERENCES shared.countries
created_at            TIMESTAMP DEFAULT NOW()
updated_at            TIMESTAMP DEFAULT NOW()

UNIQUE(country_id, code)
```

### shared.districts

```sql
id                    VARCHAR(25) PRIMARY KEY  -- CUID format
code                  VARCHAR(10) NOT NULL
name                  VARCHAR(100) NOT NULL
name_local            VARCHAR(100)            -- Sinhala
name_tamil            VARCHAR(100)            -- Tamil
is_active             BOOLEAN DEFAULT TRUE
sort_order            INTEGER DEFAULT 0
province_id           VARCHAR(25) NOT NULL    -- REFERENCES shared.provinces
created_at            TIMESTAMP DEFAULT NOW()
updated_at            TIMESTAMP DEFAULT NOW()

UNIQUE(province_id, code)
```

### shared.cities

```sql
id                    VARCHAR(25) PRIMARY KEY  -- CUID format
code                  VARCHAR(20)              -- City/postal code
name                  VARCHAR(100) NOT NULL
name_local            VARCHAR(100)            -- Sinhala
name_tamil            VARCHAR(100)            -- Tamil
postal_code           VARCHAR(10)
latitude              DECIMAL(10,8)
longitude             DECIMAL(11,8)
is_active             BOOLEAN DEFAULT TRUE
sort_order            INTEGER DEFAULT 0
district_id           VARCHAR(25) NOT NULL    -- REFERENCES shared.districts
created_at            TIMESTAMP DEFAULT NOW()
updated_at            TIMESTAMP DEFAULT NOW()

UNIQUE(district_id, name)
```

### shared.categories

```sql
id                    VARCHAR(25) PRIMARY KEY  -- CUID format
name                  VARCHAR(100) NOT NULL
slug                  VARCHAR(120) UNIQUE
description           TEXT
level                 INTEGER NOT NULL        -- 1, 2, 3, 4
sort_order            INTEGER DEFAULT 0
is_active             BOOLEAN DEFAULT TRUE
icon_url              VARCHAR(500)
parent_id             VARCHAR(25)             -- REFERENCES shared.categories
created_at            TIMESTAMP DEFAULT NOW()
updated_at            TIMESTAMP DEFAULT NOW()
```

### shared.banks

```sql
id                    VARCHAR(25) PRIMARY KEY  -- CUID format
bank_code             VARCHAR(10) UNIQUE
name                  VARCHAR(100) NOT NULL
short_name            VARCHAR(20)
swift_code            VARCHAR(20)
is_active             BOOLEAN DEFAULT TRUE
sort_order            INTEGER DEFAULT 0
logo_url              VARCHAR(500)
created_at            TIMESTAMP DEFAULT NOW()
updated_at            TIMESTAMP DEFAULT NOW()
```

### shared.branches

```sql
id                    VARCHAR(25) PRIMARY KEY  -- CUID format
branch_code           VARCHAR(10) NOT NULL
name                  VARCHAR(100) NOT NULL
is_active             BOOLEAN DEFAULT TRUE
sort_order            INTEGER DEFAULT 0
address               TEXT
city                  VARCHAR(100)
district              VARCHAR(100)
province              VARCHAR(100)
postal_code           VARCHAR(10)
phone_number          VARCHAR(20)
bank_id               VARCHAR(25) NOT NULL    -- REFERENCES shared.banks
created_at            TIMESTAMP DEFAULT NOW()
updated_at            TIMESTAMP DEFAULT NOW()

UNIQUE(bank_id, branch_code)
```

### ecommerce.seller_accounts

```sql
id                          VARCHAR(25) PRIMARY KEY  -- CUID format
partner_id                  VARCHAR(25) UNIQUE       -- PP-LK-EC-XXXXXXXX
email                       VARCHAR(255) UNIQUE
mobile                      VARCHAR(20) UNIQUE
mobile_verified             BOOLEAN DEFAULT FALSE
email_verified              BOOLEAN DEFAULT FALSE
password_hash               VARCHAR(255) NOT NULL
salt                        VARCHAR(255) NOT NULL
is_registration_complete    BOOLEAN DEFAULT FALSE
created_at                  TIMESTAMP DEFAULT NOW()
last_login_at               TIMESTAMP
status                      VARCHAR(20) DEFAULT 'ACTIVE'  -- 'ACTIVE', 'SUSPENDED', 'DELETED', 'PENDING_VERIFICATION'
auth_method                 VARCHAR(20) DEFAULT 'PASSWORD'  -- 'PASSWORD', 'GOOGLE', 'FACEBOOK'
social_login_id             VARCHAR(255)
terms_accepted              BOOLEAN DEFAULT FALSE
terms_accepted_at           TIMESTAMP
timezone                    VARCHAR(50) DEFAULT 'Asia/Colombo'
registration_status         VARCHAR(20) DEFAULT 'INCOMPLETE'  -- 'INCOMPLETE', 'PENDING', 'UNDER_REVIEW', 'REJECTED', 'RESUBMITTED', 'APPROVED'
claimed_by                  VARCHAR(25)              -- Admin ID claiming for review
claimed_by_name             VARCHAR(100)             -- Admin name
claimed_at                  TIMESTAMP
failed_login_attempts       INTEGER DEFAULT 0
locked_until                TIMESTAMP
last_password_change_at     TIMESTAMP
password_reset_required     BOOLEAN DEFAULT FALSE
pending_email               VARCHAR(255)
pending_email_change_expires_at TIMESTAMP
pending_mobile              VARCHAR(20)
pending_mobile_change_expires_at TIMESTAMP
```

### ecommerce.stores

```sql
id                          VARCHAR(25) PRIMARY KEY  -- CUID format
store_id                    VARCHAR(25) UNIQUE       -- PTS-LK-EC-XXXXXXXX
store_name                  VARCHAR(50)
store_name_lower            VARCHAR(50)
description                 TEXT
category_ids                TEXT[]                   -- Array of category IDs
logo                        VARCHAR(500)
banner                      VARCHAR(500)
url                         VARCHAR(120)
is_holiday_mode             BOOLEAN DEFAULT FALSE
holiday_mode_start_date     TIMESTAMP
holiday_mode_end_date       TIMESTAMP
status                      VARCHAR(20) DEFAULT 'ACTIVE'  -- 'ACTIVE', 'PENDING', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'RESUBMITTED', 'DISABLED'
store_name_review_status    VARCHAR(20)              -- 'PENDING', 'APPROVED', 'REJECTED'
store_name_review_reasons   TEXT[]                   -- Array of reason codes
store_name_custom_reason    VARCHAR(500)
store_name_edited_value     VARCHAR(50)
admin_commands              JSONB
reviewed_by                 VARCHAR(25)              -- Admin ID
reviewed_at                 TIMESTAMP
review_notes                TEXT
seller_id                   VARCHAR(25) UNIQUE       -- REFERENCES ecommerce.seller_accounts
created_at                  TIMESTAMP DEFAULT NOW()
updated_at                  TIMESTAMP DEFAULT NOW()
submitted_at                TIMESTAMP
approved_at                 TIMESTAMP
rejected_at                 TIMESTAMP
resubmitted_at              TIMESTAMP
```

### ecommerce.business_details

```sql
id                                    VARCHAR(25) PRIMARY KEY  -- CUID format
partner_id                            VARCHAR(25) UNIQUE
store_id                              VARCHAR(25) UNIQUE
business_type                         VARCHAR(20)             -- 'LOCAL_SELLER', 'COMPANY'
seller_full_name                      VARCHAR(100)
seller_id_type                        VARCHAR(10)             -- 'NIC', 'PASSPORT'
seller_nic_number                     VARCHAR(20) UNIQUE
seller_passport_number                VARCHAR(20) UNIQUE
seller_nic_front_url                  VARCHAR(500)
seller_nic_back_url                   VARCHAR(500)
seller_passport_url                   VARCHAR(500)
seller_whatsapp_number                VARCHAR(20) UNIQUE
seller_whatsapp_verified              BOOLEAN DEFAULT FALSE
legal_name                            VARCHAR(255) UNIQUE
legal_form                            VARCHAR(100)
business_registration_number          VARCHAR(50) UNIQUE
business_registration_cert_url        VARCHAR(500)
pic_full_name                         VARCHAR(100)
pic_id_type                           VARCHAR(10)
pic_nic_number                        VARCHAR(20)
pic_passport_number                   VARCHAR(20)
pic_nic_front_url                     VARCHAR(500)
pic_nic_back_url                      VARCHAR(500)
pic_passport_url                      VARCHAR(500)
business_whatsapp_number              VARCHAR(20) UNIQUE
business_whatsapp_verified            BOOLEAN DEFAULT FALSE
status                                VARCHAR(20) DEFAULT 'DISABLED'  -- 'ACTIVE', 'DISABLED', 'PENDING', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'RESUBMITTED'
admin_commands                        JSONB
reviewed_by                           VARCHAR(25)
reviewed_at                           TIMESTAMP
review_notes                          TEXT
seller_id                             VARCHAR(25) UNIQUE
created_at                            TIMESTAMP DEFAULT NOW()
updated_at                            TIMESTAMP DEFAULT NOW()
submitted_at                          TIMESTAMP
approved_at                           TIMESTAMP
rejected_at                           TIMESTAMP
resubmitted_at                        TIMESTAMP
```

### ecommerce.bank_details

```sql
id                          VARCHAR(25) PRIMARY KEY  -- CUID format
partner_id                  VARCHAR(25) UNIQUE
store_id                    VARCHAR(25) UNIQUE
account_holder_name         VARCHAR(100)
account_number              VARCHAR(30) UNIQUE
bank_id                     VARCHAR(25)             -- REFERENCES shared.banks
branch_id                   VARCHAR(25)             -- REFERENCES shared.branches
bank_statement_url          VARCHAR(500)
status                      VARCHAR(20) DEFAULT 'DISABLED'  -- 'ACTIVE', 'DISABLED', 'PENDING', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'RESUBMITTED'
admin_commands              JSONB
reviewed_by                 VARCHAR(25)
reviewed_at                 TIMESTAMP
review_notes                TEXT
seller_id                   VARCHAR(25) UNIQUE
created_at                  TIMESTAMP DEFAULT NOW()
updated_at                  TIMESTAMP DEFAULT NOW()
submitted_at                TIMESTAMP
approved_at                 TIMESTAMP
rejected_at                 TIMESTAMP
resubmitted_at              TIMESTAMP
```

### ecommerce.seller_address_details

```sql
id                                    VARCHAR(25) PRIMARY KEY  -- CUID format
partner_id                            VARCHAR(25) UNIQUE
store_id                              VARCHAR(25) UNIQUE
business_contact_name                 VARCHAR(100)
business_contact_number               VARCHAR(20)
business_address_line1                VARCHAR(255)
business_address_line2                VARCHAR(255)
business_country_id                   VARCHAR(25)             -- REFERENCES shared.countries
business_province_id                  VARCHAR(25)             -- REFERENCES shared.provinces
business_district_id                  VARCHAR(25)             -- REFERENCES shared.districts
business_city_id                      VARCHAR(25)             -- REFERENCES shared.cities
is_warehouse_same_as_business         BOOLEAN DEFAULT FALSE
warehouse_contact_name                VARCHAR(100)
warehouse_contact_number              VARCHAR(20)
warehouse_address_line1               VARCHAR(255)
warehouse_address_line2               VARCHAR(255)
warehouse_country_id                  VARCHAR(25)             -- REFERENCES shared.countries
warehouse_province_id                 VARCHAR(25)             -- REFERENCES shared.provinces
warehouse_district_id                 VARCHAR(25)             -- REFERENCES shared.districts
warehouse_city_id                     VARCHAR(25)             -- REFERENCES shared.cities
is_return_same_as_business            BOOLEAN DEFAULT FALSE
return_contact_name                   VARCHAR(100)
return_contact_number                 VARCHAR(20)
return_address_line1                  VARCHAR(255)
return_address_line2                  VARCHAR(255)
return_country_id                     VARCHAR(25)             -- REFERENCES shared.countries
return_province_id                    VARCHAR(25)             -- REFERENCES shared.provinces
return_district_id                    VARCHAR(25)             -- REFERENCES shared.districts
return_city_id                        VARCHAR(25)             -- REFERENCES shared.cities
status                                VARCHAR(20) DEFAULT 'DISABLED'  -- 'ACTIVE', 'DISABLED', 'PENDING', 'APPROVED', 'REJECTED'
admin_commands                        JSONB
seller_id                             VARCHAR(25) UNIQUE
created_at                            TIMESTAMP DEFAULT NOW()
updated_at                            TIMESTAMP DEFAULT NOW()
submitted_at                          TIMESTAMP
approved_at                           TIMESTAMP
rejected_at                           TIMESTAMP
```

### ecommerce.store_categories

```sql
id                          VARCHAR(25) PRIMARY KEY  -- CUID format
store_id                    VARCHAR(25) NOT NULL    -- REFERENCES ecommerce.stores
category_id                 VARCHAR(25) NOT NULL    -- REFERENCES shared.categories
created_at                  TIMESTAMP DEFAULT NOW()

UNIQUE(store_id, category_id)
```

### portal_business.admin_users

```sql
id                          VARCHAR(25) PRIMARY KEY  -- CUID format
admin_id                    VARCHAR(20) UNIQUE       -- AD-LK-XXXXXXXX
email                       VARCHAR(255) UNIQUE
mobile                      VARCHAR(20) UNIQUE
full_name                   VARCHAR(100) NOT NULL
password_hash               VARCHAR(255) NOT NULL
salt                        VARCHAR(255) NOT NULL
role                        VARCHAR(20) DEFAULT 'MODERATOR'  -- 'SUPER_ADMIN', 'ADMIN', 'MODERATOR', 'VIEWER'
permissions                 TEXT[] NOT NULL         -- Array of permission codes
is_active                   BOOLEAN DEFAULT TRUE
failed_login_attempts       INTEGER DEFAULT 0
locked_until                TIMESTAMP
last_login_at               TIMESTAMP
last_password_change_at     TIMESTAMP
password_reset_required     BOOLEAN DEFAULT FALSE
created_at                  TIMESTAMP DEFAULT NOW()
updated_at                  TIMESTAMP DEFAULT NOW()
created_by                  VARCHAR(25)             -- Admin who created this user
```

### portal_business.seller_reviews

```sql
id                          VARCHAR(25) PRIMARY KEY  -- CUID format
seller_id                   VARCHAR(25) NOT NULL    -- REFERENCES ecommerce.seller_accounts
admin_id                    VARCHAR(25) NOT NULL    -- REFERENCES portal_business.admin_users
review_type                 VARCHAR(20) NOT NULL    -- 'STORE', 'BUSINESS_DETAILS', 'BANK_DETAILS', 'ADDRESS_DETAILS'
review_action               VARCHAR(30) NOT NULL    -- 'APPROVED', 'REJECTED', 'EDITED_AND_APPROVED'
field_decisions             JSONB
overall_status              VARCHAR(10) NOT NULL    -- 'APPROVED', 'REJECTED'
admin_notes                 TEXT
created_at                  TIMESTAMP DEFAULT NOW()
```

### shared.otps

```sql
id                          VARCHAR(25) PRIMARY KEY  -- CUID format
mobile                      VARCHAR(20) NOT NULL
code                        VARCHAR(10) NOT NULL
expires_at                  TIMESTAMP NOT NULL
verified                    BOOLEAN DEFAULT FALSE
purpose                     VARCHAR(20) DEFAULT 'SIGNUP'  -- 'SIGNUP', 'LOGIN', 'PASSWORD_RESET', 'EMAIL_VERIFY', 'EMAIL_CHANGE', 'MOBILE_CHANGE', 'WHATSAPP_CHANGE', 'PASSWORD_CHANGE'
created_at                  TIMESTAMP DEFAULT NOW()
user_id                     VARCHAR(25)             -- REFERENCES shared.users
```

### ecommerce.seller_otps

```sql
id                          VARCHAR(25) PRIMARY KEY  -- CUID format
identifier                  VARCHAR(255) NOT NULL   -- Mobile or email
code                        VARCHAR(10) NOT NULL
expires_at                  TIMESTAMP NOT NULL
verified                    BOOLEAN DEFAULT FALSE
purpose                     VARCHAR(20) DEFAULT 'SIGNUP'  -- 'SIGNUP', 'LOGIN', 'PASSWORD_RESET', 'EMAIL_CHANGE', 'MOBILE_CHANGE', 'TWO_FACTOR', 'WHATSAPP_VERIFY'
created_at                  TIMESTAMP DEFAULT NOW()
seller_id                   VARCHAR(25)             -- REFERENCES ecommerce.seller_accounts
```

### ecommerce.seller_verifications

```sql
id                          VARCHAR(25) PRIMARY KEY  -- CUID format
seller_id                   VARCHAR(25) NOT NULL    -- REFERENCES ecommerce.seller_accounts
verification_type           VARCHAR(20) NOT NULL    -- 'EMAIL_OTP', 'SMS_OTP', 'PASSWORD', 'BIOMETRIC', 'TWO_FACTOR', 'GOOGLE_AUTH', 'FACEBOOK_AUTH'
verification_status         VARCHAR(10) DEFAULT 'PENDING'  -- 'SUCCESS', 'FAILED', 'PENDING', 'EXPIRED'
ip_address                  VARCHAR(45)
device_info                 JSONB
attempted_at                TIMESTAMP DEFAULT NOW()
completed_at                TIMESTAMP
failure_reason              VARCHAR(255)
is_suspicious_ip            BOOLEAN DEFAULT FALSE
geo_location                JSONB
```

## 📊 Entity Relationships

### Core Relationships

```
shared.users (1) ──── (M) shared.otps
shared.users (1) ──── (1) shared.countries (nationality)

shared.countries (1) ──── (M) shared.provinces
shared.provinces (1) ──── (M) shared.districts
shared.districts (1) ──── (M) shared.cities

shared.banks (1) ──── (M) shared.branches

ecommerce.seller_accounts (1) ──── (M) ecommerce.seller_otps
ecommerce.seller_accounts (1) ──── (M) ecommerce.seller_verifications
ecommerce.seller_accounts (1) ──── (1) ecommerce.stores
ecommerce.seller_accounts (1) ──── (1) ecommerce.business_details
ecommerce.seller_accounts (1) ──── (1) ecommerce.bank_details
ecommerce.seller_accounts (1) ──── (1) ecommerce.seller_address_details
ecommerce.seller_accounts (1) ──── (M) portal_business.seller_reviews

ecommerce.stores (1) ──── (M) ecommerce.store_categories
shared.categories (1) ──── (M) ecommerce.store_categories

portal_business.admin_users (1) ──── (M) portal_business.seller_reviews
```

## 🔄 Migration Commands

```bash
# Generate migration from entity changes
npm run migration:generate -- -n YourMigrationName

# Create blank migration
npm run migration:create -- -n YourMigrationName

# Run migrations
npm run migration:run

# Revert last migration
npm run migration:revert
```

## 📝 Notes

- All IDs use CUID format for global uniqueness
- Timestamps use UTC timezone
- Sri Lanka specific data (provinces, districts, cities) included
- Multi-step seller registration with admin review workflow
- Field-level review system for seller submissions
- OTP system for various verification purposes
- Master data tables for banks, branches, locations, categories</content>
</xai:function_call name="attempt_completion">
<parameter name="result">I've created notion2.md with your Portal e-commerce platform database schema documentation in the requested format. The document includes:

- **Schema organization** by database schemas (shared, ecommerce, portal_business)
- **SQL table definitions** with proper data types and constraints
- **Foreign key relationships** clearly indicated
- **Entity relationships diagram** showing the connections between tables
- **Migration commands** for database management
- **Comprehensive coverage** of all tables from your Prisma schema converted to SQL format

The documentation follows the template you provided and includes all the tables from your actual project, properly organized and formatted for easy reference.