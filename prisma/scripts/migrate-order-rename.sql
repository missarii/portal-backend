-- =============================================================================
-- Portal — Order / Purchase rename migration
-- =============================================================================
-- Run this ONCE directly against the database before the next deployment.
-- Zero data loss. All existing rows get properly formatted IDs.
--
-- Rename map:
--   orders table          →  purchases        (buyer checkout event)
--   shipments table       →  orders           (per-seller fulfillment)
--   shipment_items        →  order_items
--   shipment_tracking_events → order_tracking_events
--   fed_pickup_points     →  koombiyo_pickup_points
--   ShipmentStatus enum   →  OrderStatus
--   ShipmentItemStatus    →  OrderItemStatus
--   TrackingEventType     →  OrderEventType
--
-- After this script:
--   npx prisma generate
--   npx prisma db push
-- =============================================================================

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. Rename enums (values are identical, only type names change)
-- ---------------------------------------------------------------------------
ALTER TYPE "ShipmentStatus"     RENAME TO "OrderStatus";
ALTER TYPE "ShipmentItemStatus" RENAME TO "OrderItemStatus";
ALTER TYPE "TrackingEventType"  RENAME TO "OrderEventType";


-- ---------------------------------------------------------------------------
-- 2. 'orders' table  →  'purchases'
--    (old Order = buyer checkout event → now called Purchase)
-- ---------------------------------------------------------------------------
ALTER TABLE "orders" RENAME TO "purchases";

-- orderNumber becomes purchaseNumber (keep NOT NULL — existing values preserved)
ALTER TABLE "purchases" RENAME COLUMN "orderNumber" TO "purchaseNumber";

-- Add purchaseId column, generate a proper P+YYMMDD+6digit value for every row
ALTER TABLE "purchases" ADD COLUMN "purchaseId" TEXT;

UPDATE "purchases"
SET "purchaseId" = 'P'
    || TO_CHAR("createdAt" AT TIME ZONE 'UTC', 'YYMMDD')
    || LPAD(
           CAST(ROW_NUMBER() OVER (ORDER BY "createdAt", "id") AS TEXT),
           6, '0'
       );

ALTER TABLE "purchases" ALTER COLUMN "purchaseId" SET NOT NULL;
CREATE UNIQUE INDEX "purchases_purchaseId_key" ON "purchases"("purchaseId");

-- Seed the purchase_id sequence so the next app-generated ID continues after
-- all the IDs we just backfilled (avoids collisions)
INSERT INTO "sequences" (name, current)
SELECT 'purchase_id', COUNT(*) FROM "purchases"
ON CONFLICT (name) DO UPDATE SET current = EXCLUDED.current;


-- ---------------------------------------------------------------------------
-- 3. 'shipments' table  →  'orders'
--    (old Shipment = per-seller fulfillment → now called Order)
-- ---------------------------------------------------------------------------
ALTER TABLE "shipments" RENAME TO "orders";

-- orderId (FK to old 'orders', now 'purchases') → purchaseId
ALTER TABLE "orders" RENAME COLUMN "orderId" TO "purchaseId";

-- shipmentNumber → orderNumber (keep NOT NULL — existing values preserved)
ALTER TABLE "orders" RENAME COLUMN "shipmentNumber" TO "orderNumber";

-- Add orderId column, generate a proper YYMMDD+8digit value for every row
ALTER TABLE "orders" ADD COLUMN "orderId" TEXT;

UPDATE "orders"
SET "orderId" = TO_CHAR("createdAt" AT TIME ZONE 'UTC', 'YYMMDD')
    || LPAD(
           CAST(ROW_NUMBER() OVER (ORDER BY "createdAt", "id") AS TEXT),
           8, '0'
       );

ALTER TABLE "orders" ALTER COLUMN "orderId" SET NOT NULL;
CREATE UNIQUE INDEX "orders_orderId_key" ON "orders"("orderId");

-- Set trackingNumber = orderId for any rows where it is null
-- (existing rows already have a value from the old system; this is a safety net)
UPDATE "orders" SET "trackingNumber" = "orderId" WHERE "trackingNumber" IS NULL;

-- Seed the order_id sequence to continue after all backfilled IDs
INSERT INTO "sequences" (name, current)
SELECT 'order_id', COUNT(*) FROM "orders"
ON CONFLICT (name) DO UPDATE SET current = EXCLUDED.current;


-- ---------------------------------------------------------------------------
-- 4. 'shipment_items'  →  'order_items'
-- ---------------------------------------------------------------------------
ALTER TABLE "shipment_items" RENAME TO "order_items";
ALTER TABLE "order_items"    RENAME COLUMN "shipmentId" TO "orderId";


-- ---------------------------------------------------------------------------
-- 5. 'shipment_tracking_events'  →  'order_tracking_events'
-- ---------------------------------------------------------------------------
ALTER TABLE "shipment_tracking_events" RENAME TO "order_tracking_events";
ALTER TABLE "order_tracking_events"    RENAME COLUMN "shipmentId" TO "orderId";


-- ---------------------------------------------------------------------------
-- 6. payouts — shipmentId  →  orderId
-- ---------------------------------------------------------------------------
ALTER TABLE "payouts" RENAME COLUMN "shipmentId" TO "orderId";


-- ---------------------------------------------------------------------------
-- 7. 'fed_pickup_points'  →  'koombiyo_pickup_points'
-- ---------------------------------------------------------------------------
ALTER TABLE "fed_pickup_points" RENAME TO "koombiyo_pickup_points";


-- ---------------------------------------------------------------------------
-- 8. New Cart fields
-- ---------------------------------------------------------------------------
CREATE TYPE "cart_item_hidden_reason" AS ENUM (
    'PRODUCT_UNAVAILABLE',
    'STORE_ON_HOLIDAY',
    'OUT_OF_STOCK',
    'VARIANT_UNAVAILABLE'
);

ALTER TABLE "cart_items"
    ADD COLUMN IF NOT EXISTS "snapshotPrice" DECIMAL(14, 2),
    ADD COLUMN IF NOT EXISTS "isHidden"      BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS "hiddenReason"  "cart_item_hidden_reason";

CREATE INDEX IF NOT EXISTS "cart_items_cartId_isHidden_idx"
    ON "cart_items"("cartId", "isHidden");

CREATE TABLE IF NOT EXISTS "cart_validation_logs" (
    "id"         TEXT          NOT NULL,
    "cartId"     TEXT          NOT NULL,
    "removed"    JSONB         NOT NULL DEFAULT '{}',
    "updated"    JSONB         NOT NULL DEFAULT '{}',
    "flagged"    JSONB         NOT NULL DEFAULT '{}',
    "hasChanges" BOOLEAN       NOT NULL DEFAULT false,
    "isRead"     BOOLEAN       NOT NULL DEFAULT false,
    "readAt"     TIMESTAMP(3),
    "source"     TEXT          NOT NULL,
    "createdAt"  TIMESTAMP(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cart_validation_logs_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "cart_validation_logs_cartId_fkey"
        FOREIGN KEY ("cartId") REFERENCES "carts"("id")
        ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "cart_validation_logs_cartId_idx"
    ON "cart_validation_logs"("cartId");


-- ---------------------------------------------------------------------------
-- 9. ReturnConditionCode enum + column on categories
-- ---------------------------------------------------------------------------
CREATE TYPE "ReturnConditionCode" AS ENUM (
    'C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7', 'C8'
);

ALTER TABLE "categories"
    ADD COLUMN IF NOT EXISTS "returnConditionCode" "ReturnConditionCode";


-- ---------------------------------------------------------------------------
-- 10. New index on purchases.createdAt (added in new schema)
-- ---------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS "purchases_createdAt_idx" ON "purchases"("createdAt");


COMMIT;

-- =============================================================================
-- Done. Now run:
--   npx prisma generate
--   npx prisma db push
-- =============================================================================
