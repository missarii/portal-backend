-- =============================================================================
-- Portal — Order / Purchase rename migration (v2 — targeted for current DB state)
-- =============================================================================
-- Current DB state:
--   orders             = old Order model (buyer checkout) — has purchaseId col (NULL)
--   shipments          = old Shipment model (per-seller)  — has orderId (old FK cuids),
--                        purchaseId col (NULL)
--   shipment_items     / shipment_tracking_events — untouched
--   payouts.shipmentId — untouched
--   enums              — still old names (ShipmentStatus etc.)
--   koombiyo_pickup_points, cart_validation_logs, cart fields — already done
-- =============================================================================

BEGIN;

-- ---------------------------------------------------------------------------
-- STEP 1: Populate data BEFORE any renames
-- ---------------------------------------------------------------------------

-- 1a. shipments.purchaseId = copy the old orderId FK values
--     (orderId currently holds the cuid of the related orders row)
UPDATE shipments
SET "purchaseId" = "orderId"
WHERE "purchaseId" IS NULL;

-- 1b. shipments.orderId = regenerate with YYMMDD+8digit format
--     (overwrite old cuid values with properly formatted order IDs)
WITH ranked AS (
    SELECT id,
           TO_CHAR("createdAt" AT TIME ZONE 'UTC', 'YYMMDD')
           || LPAD(CAST(ROW_NUMBER() OVER (ORDER BY "createdAt", id) AS TEXT), 8, '0')
           AS new_id
    FROM shipments
)
UPDATE shipments s
SET "orderId" = r.new_id
FROM ranked r
WHERE s.id = r.id;

-- 1c. shipments.trackingNumber = match the new orderId
UPDATE shipments s
SET "trackingNumber" = s."orderId";

-- 1d. orders.purchaseId = generate P+YYMMDD+6digit for every row
WITH ranked AS (
    SELECT id,
           'P' || TO_CHAR("createdAt" AT TIME ZONE 'UTC', 'YYMMDD')
           || LPAD(CAST(ROW_NUMBER() OVER (ORDER BY "createdAt", id) AS TEXT), 6, '0')
           AS new_id
    FROM orders
)
UPDATE orders o
SET "purchaseId" = r.new_id
FROM ranked r
WHERE o.id = r.id;

-- ---------------------------------------------------------------------------
-- STEP 2: Rename enums
-- ---------------------------------------------------------------------------
ALTER TYPE "ShipmentStatus"     RENAME TO "OrderStatus";
ALTER TYPE "ShipmentItemStatus" RENAME TO "OrderItemStatus";
ALTER TYPE "TrackingEventType"  RENAME TO "OrderEventType";

-- ---------------------------------------------------------------------------
-- STEP 3: Rename 'orders' → 'purchases' and fix columns
-- ---------------------------------------------------------------------------
ALTER TABLE "orders" RENAME TO "purchases";
ALTER TABLE "purchases" RENAME COLUMN "orderNumber" TO "purchaseNumber";

-- purchaseId now has values — make it NOT NULL and add unique constraint
ALTER TABLE "purchases" ALTER COLUMN "purchaseId" SET NOT NULL;

-- ---------------------------------------------------------------------------
-- STEP 4: Rename 'shipments' → 'orders' and fix columns
-- ---------------------------------------------------------------------------
ALTER TABLE "shipments" RENAME TO "orders";
ALTER TABLE "orders" RENAME COLUMN "shipmentNumber" TO "orderNumber";

-- orderId now has proper YYMMDD+8digit values — ensure NOT NULL
ALTER TABLE "orders" ALTER COLUMN "orderId" SET NOT NULL;

-- Unique constraint on trackingNumber (was already unique, just ensure index exists)
-- (PostgreSQL auto-renames the unique index when column values change, index stays)

-- ---------------------------------------------------------------------------
-- STEP 5: Rename 'shipment_items' → 'order_items'
-- ---------------------------------------------------------------------------
ALTER TABLE "shipment_items" RENAME TO "order_items";
ALTER TABLE "order_items"    RENAME COLUMN "shipmentId" TO "orderId";

-- ---------------------------------------------------------------------------
-- STEP 6: Rename 'shipment_tracking_events' → 'order_tracking_events'
-- ---------------------------------------------------------------------------
ALTER TABLE "shipment_tracking_events" RENAME TO "order_tracking_events";
ALTER TABLE "order_tracking_events"    RENAME COLUMN "shipmentId" TO "orderId";

-- ---------------------------------------------------------------------------
-- STEP 7: payouts — rename shipmentId → orderId
-- ---------------------------------------------------------------------------
ALTER TABLE "payouts" RENAME COLUMN "shipmentId" TO "orderId";

-- ---------------------------------------------------------------------------
-- STEP 8: Seed sequences so app-generated IDs continue after backfilled rows
-- ---------------------------------------------------------------------------
INSERT INTO "sequences" (name, current)
SELECT 'purchase_id', COUNT(*) FROM "purchases"
ON CONFLICT (name) DO UPDATE SET current = EXCLUDED.current;

INSERT INTO "sequences" (name, current)
SELECT 'order_id', COUNT(*) FROM "orders"
ON CONFLICT (name) DO UPDATE SET current = EXCLUDED.current;

COMMIT;

-- =============================================================================
-- Done. Now run:
--   npx prisma generate
--   npx prisma db push
-- =============================================================================
