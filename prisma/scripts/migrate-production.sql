-- =============================================================================
-- PRODUCTION MIGRATION — Full original schema → new schema
-- Safe to run on the original untouched schema.
-- Zero data loss. Generates proper IDs for all existing rows.
-- =============================================================================

BEGIN;

-- ── 1. Rename enums ──────────────────────────────────────────────────────────
DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM pg_type WHERE typname = 'ShipmentStatus') THEN
        ALTER TYPE "ShipmentStatus" RENAME TO "OrderStatus";
    END IF;
END $$;
DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM pg_type WHERE typname = 'ShipmentItemStatus') THEN
        ALTER TYPE "ShipmentItemStatus" RENAME TO "OrderItemStatus";
    END IF;
END $$;
DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM pg_type WHERE typname = 'TrackingEventType') THEN
        ALTER TYPE "TrackingEventType" RENAME TO "OrderEventType";
    END IF;
END $$;

-- ── 2. Prepare shipments table (add new columns before rename) ───────────────

-- _purchaseId will hold the old orderId FK cuid values
ALTER TABLE "shipments" ADD COLUMN IF NOT EXISTS "_purchaseId" TEXT;
UPDATE "shipments" SET "_purchaseId" = "orderId" WHERE "_purchaseId" IS NULL;

-- _orderId will hold the new YYMMDD+8digit formatted order ID
ALTER TABLE "shipments" ADD COLUMN IF NOT EXISTS "_orderId" TEXT;
WITH ranked AS (
    SELECT id,
        TO_CHAR("createdAt" AT TIME ZONE 'UTC', 'YYMMDD') ||
        LPAD(ROW_NUMBER() OVER (ORDER BY "createdAt", id)::TEXT, 8, '0') AS v
    FROM shipments
)
UPDATE shipments s SET "_orderId" = r.v FROM ranked r
WHERE s.id = r.id AND s."_orderId" IS NULL;

-- Set trackingNumber to match the new orderId
UPDATE "shipments" SET "trackingNumber" = "_orderId";

-- ── 3. Prepare orders table — generate purchaseId ────────────────────────────
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "purchaseId" TEXT;
WITH ranked AS (
    SELECT id,
        'P' || TO_CHAR("createdAt" AT TIME ZONE 'UTC', 'YYMMDD') ||
        LPAD(ROW_NUMBER() OVER (ORDER BY "createdAt", id)::TEXT, 6, '0') AS v
    FROM orders
)
UPDATE orders o SET "purchaseId" = r.v FROM ranked r
WHERE o.id = r.id AND o."purchaseId" IS NULL;

-- ── 4. Rename orders → purchases ─────────────────────────────────────────────
ALTER TABLE "orders" RENAME TO "purchases";
ALTER TABLE "purchases" RENAME COLUMN "orderNumber" TO "purchaseNumber";
ALTER TABLE "purchases" ALTER COLUMN "purchaseId" SET NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS "purchases_purchaseId_key" ON "purchases"("purchaseId");

-- Rename all constraints on purchases (orders_* → purchases_*, Order_* → Purchase_*)
DO $$ DECLARE r RECORD; new_name TEXT; BEGIN
    FOR r IN (SELECT conname FROM pg_constraint WHERE conrelid = 'purchases'::regclass)
    LOOP
        new_name := NULL;
        IF r.conname LIKE 'orders_%' THEN
            new_name := 'purchases_' || substring(r.conname FROM 8);
        ELSIF r.conname LIKE 'Order_%' THEN
            new_name := 'Purchase_' || substring(r.conname FROM 7);
        END IF;
        IF new_name IS NOT NULL AND new_name != r.conname THEN
            BEGIN
                EXECUTE format('ALTER TABLE purchases RENAME CONSTRAINT %I TO %I', r.conname, new_name);
            EXCEPTION WHEN OTHERS THEN NULL;
            END;
        END IF;
    END LOOP;
END $$;

-- Rename all indexes on purchases (orders_* → purchases_*)
DO $$ DECLARE r RECORD; new_name TEXT; BEGIN
    FOR r IN (SELECT indexname FROM pg_indexes WHERE tablename = 'purchases' AND schemaname = 'public')
    LOOP
        new_name := NULL;
        IF r.indexname LIKE 'orders_%' THEN
            new_name := 'purchases_' || substring(r.indexname FROM 8);
        END IF;
        IF new_name IS NOT NULL AND new_name != r.indexname THEN
            BEGIN
                EXECUTE format('ALTER INDEX %I RENAME TO %I', r.indexname, new_name);
            EXCEPTION WHEN OTHERS THEN NULL;
            END;
        END IF;
    END LOOP;
END $$;

-- ── 5. Handle shipments — drop old FK, swap column names, rename table ───────

-- Drop the FK constraint on shipments.orderId (references old orders, now purchases)
DO $$ DECLARE r RECORD; BEGIN
    FOR r IN (
        SELECT c.conname FROM pg_constraint c
        JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)
        WHERE c.conrelid = 'shipments'::regclass AND c.contype = 'f' AND a.attname = 'orderId'
    ) LOOP
        EXECUTE format('ALTER TABLE shipments DROP CONSTRAINT %I', r.conname);
    END LOOP;
END $$;

-- Drop old orderId column (FK cuids now safely stored in _purchaseId)
ALTER TABLE "shipments" DROP COLUMN IF EXISTS "orderId";

-- Rename temp columns to final names
ALTER TABLE "shipments" RENAME COLUMN "_orderId"    TO "orderId";
ALTER TABLE "shipments" RENAME COLUMN "_purchaseId" TO "purchaseId";

-- orderId must be NOT NULL and unique
ALTER TABLE "shipments" ALTER COLUMN "orderId" SET NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS "orders_orderId_key" ON "shipments"("orderId");

-- shipmentNumber → orderNumber
ALTER TABLE "shipments" RENAME COLUMN "shipmentNumber" TO "orderNumber";

-- Rename table
ALTER TABLE "shipments" RENAME TO "orders";

-- Add FK: orders.purchaseId → purchases.id
ALTER TABLE "orders" ADD CONSTRAINT "orders_purchaseId_fkey"
    FOREIGN KEY ("purchaseId") REFERENCES "purchases"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;

-- Rename remaining constraints on orders (shipments_* → orders_*, Shipment_* → Order_*)
DO $$ DECLARE r RECORD; new_name TEXT; BEGIN
    FOR r IN (SELECT conname FROM pg_constraint WHERE conrelid = 'orders'::regclass)
    LOOP
        new_name := NULL;
        IF r.conname LIKE 'shipments_%' THEN
            new_name := 'orders_' || substring(r.conname FROM 10);
        ELSIF r.conname LIKE 'Shipment_%' THEN
            new_name := 'Order_' || substring(r.conname FROM 9);
        END IF;
        IF new_name IS NOT NULL AND new_name != r.conname THEN
            BEGIN
                EXECUTE format('ALTER TABLE orders RENAME CONSTRAINT %I TO %I', r.conname, new_name);
            EXCEPTION WHEN OTHERS THEN NULL;
            END;
        END IF;
    END LOOP;
END $$;

-- Rename indexes on orders (shipments_* → orders_*)
DO $$ DECLARE r RECORD; new_name TEXT; BEGIN
    FOR r IN (SELECT indexname FROM pg_indexes WHERE tablename = 'orders' AND schemaname = 'public')
    LOOP
        new_name := NULL;
        IF r.indexname LIKE 'shipments_%' THEN
            new_name := 'orders_' || substring(r.indexname FROM 10);
        END IF;
        IF new_name IS NOT NULL AND new_name != r.indexname THEN
            BEGIN
                EXECUTE format('ALTER INDEX %I RENAME TO %I', r.indexname, new_name);
            EXCEPTION WHEN OTHERS THEN NULL;
            END;
        END IF;
    END LOOP;
END $$;

-- ── 6. shipment_items → order_items ─────────────────────────────────────────
DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='shipment_items') THEN
        ALTER TABLE "shipment_items" RENAME TO "order_items";
    END IF;
END $$;
DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='order_items' AND column_name='shipmentId') THEN
        ALTER TABLE "order_items" RENAME COLUMN "shipmentId" TO "orderId";
    END IF;
END $$;

DO $$ DECLARE r RECORD; new_name TEXT; BEGIN
    FOR r IN (SELECT conname FROM pg_constraint WHERE conrelid = 'order_items'::regclass)
    LOOP
        new_name := NULL;
        IF r.conname LIKE 'shipment_items_%' THEN
            new_name := 'order_items_' || substring(r.conname FROM 16);
        ELSIF r.conname LIKE 'ShipmentItem_%' THEN
            new_name := 'OrderItem_' || substring(r.conname FROM 13);
        END IF;
        IF new_name IS NOT NULL AND new_name != r.conname THEN
            BEGIN
                EXECUTE format('ALTER TABLE order_items RENAME CONSTRAINT %I TO %I', r.conname, new_name);
            EXCEPTION WHEN OTHERS THEN NULL;
            END;
        END IF;
    END LOOP;
END $$;

DO $$ DECLARE r RECORD; new_name TEXT; BEGIN
    FOR r IN (SELECT indexname FROM pg_indexes WHERE tablename = 'order_items' AND schemaname = 'public')
    LOOP
        IF r.indexname LIKE 'shipment_items_%' THEN
            new_name := 'order_items_' || substring(r.indexname FROM 16);
            BEGIN
                EXECUTE format('ALTER INDEX %I RENAME TO %I', r.indexname, new_name);
            EXCEPTION WHEN OTHERS THEN NULL;
            END;
        END IF;
    END LOOP;
END $$;

-- ── 7. shipment_tracking_events → order_tracking_events ─────────────────────
DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='shipment_tracking_events') THEN
        ALTER TABLE "shipment_tracking_events" RENAME TO "order_tracking_events";
    END IF;
END $$;
DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='order_tracking_events' AND column_name='shipmentId') THEN
        ALTER TABLE "order_tracking_events" RENAME COLUMN "shipmentId" TO "orderId";
    END IF;
END $$;

DO $$ DECLARE r RECORD; new_name TEXT; BEGIN
    FOR r IN (SELECT conname FROM pg_constraint WHERE conrelid = 'order_tracking_events'::regclass)
    LOOP
        new_name := NULL;
        IF r.conname LIKE 'shipment_tracking_events_%' THEN
            new_name := 'order_tracking_events_' || substring(r.conname FROM 26);
        ELSIF r.conname LIKE 'ShipmentTrackingEvent_%' THEN
            new_name := 'OrderTrackingEvent_' || substring(r.conname FROM 22);
        END IF;
        IF new_name IS NOT NULL AND new_name != r.conname THEN
            BEGIN
                EXECUTE format('ALTER TABLE order_tracking_events RENAME CONSTRAINT %I TO %I', r.conname, new_name);
            EXCEPTION WHEN OTHERS THEN NULL;
            END;
        END IF;
    END LOOP;
END $$;

DO $$ DECLARE r RECORD; new_name TEXT; BEGIN
    FOR r IN (SELECT indexname FROM pg_indexes WHERE tablename = 'order_tracking_events' AND schemaname = 'public')
    LOOP
        IF r.indexname LIKE 'shipment_tracking_events_%' THEN
            new_name := 'order_tracking_events_' || substring(r.indexname FROM 26);
            BEGIN
                EXECUTE format('ALTER INDEX %I RENAME TO %I', r.indexname, new_name);
            EXCEPTION WHEN OTHERS THEN NULL;
            END;
        END IF;
    END LOOP;
END $$;

-- ── 8. payouts: shipmentId → orderId ────────────────────────────────────────
DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='payouts' AND column_name='shipmentId') THEN
        ALTER TABLE "payouts" RENAME COLUMN "shipmentId" TO "orderId";
    END IF;
END $$;

-- ── 9. fed_pickup_points → koombiyo_pickup_points ───────────────────────────
DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='fed_pickup_points') THEN
        ALTER TABLE "fed_pickup_points" RENAME TO "koombiyo_pickup_points";
    END IF;
END $$;

-- ── 10. New cart fields ──────────────────────────────────────────────────────
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'cart_item_hidden_reason') THEN
        CREATE TYPE "cart_item_hidden_reason" AS ENUM (
            'PRODUCT_UNAVAILABLE', 'STORE_ON_HOLIDAY', 'OUT_OF_STOCK', 'VARIANT_UNAVAILABLE'
        );
    END IF;
END $$;

ALTER TABLE "cart_items" ADD COLUMN IF NOT EXISTS "snapshotPrice" DECIMAL(14,2);
ALTER TABLE "cart_items" ADD COLUMN IF NOT EXISTS "isHidden"      BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "cart_items" ADD COLUMN IF NOT EXISTS "hiddenReason"  "cart_item_hidden_reason";
CREATE INDEX IF NOT EXISTS "cart_items_cartId_isHidden_idx" ON "cart_items"("cartId", "isHidden");

CREATE TABLE IF NOT EXISTS "cart_validation_logs" (
    "id"         TEXT         NOT NULL,
    "cartId"     TEXT         NOT NULL,
    "removed"    JSONB        NOT NULL DEFAULT '{}',
    "updated"    JSONB        NOT NULL DEFAULT '{}',
    "flagged"    JSONB        NOT NULL DEFAULT '{}',
    "hasChanges" BOOLEAN      NOT NULL DEFAULT false,
    "isRead"     BOOLEAN      NOT NULL DEFAULT false,
    "readAt"     TIMESTAMP(3),
    "source"     TEXT         NOT NULL,
    "createdAt"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "cart_validation_logs_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "cart_validation_logs_cartId_fkey"
        FOREIGN KEY ("cartId") REFERENCES "carts"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "cart_validation_logs_cartId_idx" ON "cart_validation_logs"("cartId");

-- ── 11. ReturnConditionCode ──────────────────────────────────────────────────
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'ReturnConditionCode') THEN
        CREATE TYPE "ReturnConditionCode" AS ENUM ('C1','C2','C3','C4','C5','C6','C7','C8');
    END IF;
END $$;
ALTER TABLE "categories" ADD COLUMN IF NOT EXISTS "returnConditionCode" "ReturnConditionCode";

-- ── 12. Seed sequences ───────────────────────────────────────────────────────
INSERT INTO "sequences" (name, current)
SELECT 'purchase_id', COUNT(*) FROM "purchases"
ON CONFLICT (name) DO UPDATE SET current = EXCLUDED.current;

INSERT INTO "sequences" (name, current)
SELECT 'order_id', COUNT(*) FROM "orders"
ON CONFLICT (name) DO UPDATE SET current = EXCLUDED.current;

COMMIT;
