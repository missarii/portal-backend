# Environment Variables Guide

## Admin Configuration Variables

### Reminder Cooldown
**Variable:** `REMINDER_COOLDOWN_DAYS`  
**Default:** `7` (days)  
**Purpose:** Controls how many days must pass before admin can send another reminder to the same seller

**Usage:**
```bash
# Production (recommended)
REMINDER_COOLDOWN_DAYS=7

# Testing (no cooldown)
REMINDER_COOLDOWN_DAYS=0

# Development (1 day cooldown)
REMINDER_COOLDOWN_DAYS=1
```

### Delete Account Age Restriction
**Variable:** `MIN_ACCOUNT_AGE_FOR_DELETE_DAYS`  
**Default:** `90` (days)  
**Purpose:** Controls how old a seller account must be before admin can delete it

**Usage:**
```bash
# Production (recommended)
MIN_ACCOUNT_AGE_FOR_DELETE_DAYS=90

# Testing (no age restriction)
MIN_ACCOUNT_AGE_FOR_DELETE_DAYS=0

# Development (1 day minimum)
MIN_ACCOUNT_AGE_FOR_DELETE_DAYS=1
```

---

## Payment Configuration

### Card Payment Fee Rate
**Variable:** `CARD_PAYMENT_FEE_RATE`
**Default:** `2.5` (percent)
**Purpose:** Platform fee charged on card transactions. Applied on top of the category commission rate in the Commission Calculator. Not applied to Cash on Delivery orders.

**Usage:**
```bash
# Production
CARD_PAYMENT_FEE_RATE=2.5

# Testing (no card fee)
CARD_PAYMENT_FEE_RATE=0
```

---

## Payout Configuration

### Payout Hold Period
**Variable:** `PAYOUT_HOLD_DAYS`
**Default:** `5` (days)
**Purpose:** Number of days a payout stays in `PENDING` after ORDER delivery before it auto-advances to `SCHEDULED`. During this window, returns/refunds can still adjust the final amount. Implemented via a BullMQ delayed job.

```bash
# Production
PAYOUT_HOLD_DAYS=5

# Testing (advance almost immediately â€” clamped to 60s minimum by BullMQ delay if 0)
PAYOUT_HOLD_DAYS=0
```

### Control Panel JWT
**Variables:** `CONTROL_PANEL_JWT_SECRET`, `CONTROL_PANEL_JWT_EXPIRES_IN`
**Purpose:** The control panel is a **separate auth context** from the admin panel â€” different users (`ControlPanelUser`), different JWT secret. A token issued for one will not validate against the other (the strategy checks `payload.type === 'control-panel'`).

```bash
CONTROL_PANEL_JWT_SECRET=<strong-random-secret>   # REQUIRED â€” must differ from JWT_SECRET
CONTROL_PANEL_JWT_EXPIRES_IN=8h                    # default 8h
```

> âš ï¸ In production, `CONTROL_PANEL_JWT_SECRET` must be set to a strong, unique value distinct from the admin/seller `JWT_SECRET`.

---

## Product View â€” Delivery & Return Policy

### Cash on Delivery threshold
**Variable:** `COD_MAX_VALUE`
**Default:** `100000`
**Purpose:** Maximum product price (LKR) for which Cash on Delivery is offered on the buyer product view. Above this, `delivery.codAvailable` is `false`.

### Default delivery location
**Variable:** `DEFAULT_DELIVERY_LOCATION`
**Default:** `Colombo Fort`
**Purpose:** Fallback "Deliver To" label shown to guests / buyers without a saved address (`delivery.defaultLocation`).

> The delivery fee and estimate reuse the existing checkout variables: `SHIPPING_BASE_FEE`, `SHIPPING_FEE_PER_KG`, `SHIPPING_BASE_WEIGHT_KG`, `SELLER_ACCEPT_DAYS`, `SELLER_SHIP_DAYS`, `DELIVERY_DAYS`. See [PRODUCT_RETURN_POLICY_API_DOCUMENTATION.md](PRODUCT_RETURN_POLICY_API_DOCUMENTATION.md).

---

## Configuration Files

### For Testing
Create `.env` file with:
```bash
REMINDER_COOLDOWN_DAYS=0
MIN_ACCOUNT_AGE_FOR_DELETE_DAYS=0
```

### For Development
Create `.env` file with:
```bash
REMINDER_COOLDOWN_DAYS=1
MIN_ACCOUNT_AGE_FOR_DELETE_DAYS=1
```

### For Production
Create `.env` file with:
```bash
REMINDER_COOLDOWN_DAYS=7
MIN_ACCOUNT_AGE_FOR_DELETE_DAYS=90
```

---

## How to Change for Testing

1. **Open your `.env` file**
2. **Add or modify these lines:**
   ```bash
   REMINDER_COOLDOWN_DAYS=0
   MIN_ACCOUNT_AGE_FOR_DELETE_DAYS=0
   ```
3. **Restart your application**
4. **Test the APIs**

---

## API Behavior Changes

### Reminder API
- **With `REMINDER_COOLDOWN_DAYS=0`:** No cooldown, can send reminders immediately
- **With `REMINDER_COOLDOWN_DAYS=1`:** 1 day cooldown between reminders
- **With `REMINDER_COOLDOWN_DAYS=7`:** 7 day cooldown (production default)

### Delete API
- **With `MIN_ACCOUNT_AGE_FOR_DELETE_DAYS=0`:** Can delete accounts immediately after creation
- **With `MIN_ACCOUNT_AGE_FOR_DELETE_DAYS=1`:** Account must be at least 1 day old
- **With `MIN_ACCOUNT_AGE_FOR_DELETE_DAYS=90`:** Account must be at least 90 days old (production default)

---

## Error Messages

The error messages will automatically reflect the configured values:

**Reminder Cooldown:**
```
"Reminder can only be sent once every {REMINDER_COOLDOWN_DAYS} days. Please wait {X} more day(s)."
```

**Delete Age Restriction:**
```
"Cannot delete seller: Account must be at least {MIN_ACCOUNT_AGE_FOR_DELETE_DAYS} days old. Please wait {X} more day(s)."
```

---

## Quick Testing Setup

To test both APIs without restrictions:

1. **Add to `.env`:**
   ```bash
   REMINDER_COOLDOWN_DAYS=0
   MIN_ACCOUNT_AGE_FOR_DELETE_DAYS=0
   ```

2. **Restart server:**
   ```bash
   npm run start:dev
   ```

3. **Test reminder API:** Can send multiple reminders immediately
4. **Test delete API:** Can delete newly created accounts immediately

---

## Monitoring Variables

See [.env.monitoring.example](../.env.monitoring.example) for the full template.

| Variable | Default | Purpose |
|----------|---------|---------|
| `SENTRY_DSN` | *(empty)* | GlitchTip/Sentry DSN â€” enables error tracking when set |
| `LOG_LEVEL` | `info` (prod) / `debug` (dev) | Pino log verbosity |
| `ENABLE_SENTRY_TEST` | `false` | Enables `GET /health/sentry-test` for GlitchTip validation |
| `METRICS_ENABLED` | `false` | Enables `/metrics` endpoint and HTTP metrics collection |
| `METRICS_TOKEN` | *(empty)* | Bearer token required to access `/metrics` |

