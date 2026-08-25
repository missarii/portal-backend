BEGIN;

-- ── purchases table (was: orders) ─────────────────────────────────────────
ALTER INDEX "orders_createdAt_idx"     RENAME TO "purchases_createdAt_idx";
ALTER INDEX "orders_orderNumber_key"   RENAME TO "purchases_purchaseNumber_key";
ALTER INDEX "orders_purchaseId_key"    RENAME TO "purchases_purchaseId_key";
ALTER INDEX "orders_userId_idx"        RENAME TO "purchases_userId_idx";

-- ── orders table (was: shipments) ─────────────────────────────────────────
ALTER INDEX "shipments_shipmentNumber_key" RENAME TO "orders_orderNumber_key";
ALTER INDEX "shipments_status_idx"         RENAME TO "orders_status_idx";
ALTER INDEX "shipments_trackingNumber_key" RENAME TO "orders_trackingNumber_key";

COMMIT;
