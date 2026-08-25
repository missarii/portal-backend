-- Fix all stale constraint names left over from table renames
BEGIN;

-- ── purchases table (was: orders) ─────────────────────────────────────────
ALTER TABLE "purchases" RENAME CONSTRAINT "orders_pkey"                   TO "purchases_pkey";
ALTER TABLE "purchases" RENAME CONSTRAINT "orders_userId_fkey"            TO "purchases_userId_fkey";
ALTER TABLE "purchases" RENAME CONSTRAINT "orders_deliveryAddressId_fkey" TO "purchases_deliveryAddressId_fkey";
ALTER TABLE "purchases" RENAME CONSTRAINT "orders_pickupPointId_fkey"     TO "purchases_pickupPointId_fkey";
ALTER TABLE "purchases" RENAME CONSTRAINT "orders_id_not_null"            TO "purchases_id_not_null";
ALTER TABLE "purchases" RENAME CONSTRAINT "orders_userId_not_null"        TO "purchases_userId_not_null";
ALTER TABLE "purchases" RENAME CONSTRAINT "orders_deliveryMode_not_null"  TO "purchases_deliveryMode_not_null";
ALTER TABLE "purchases" RENAME CONSTRAINT "orders_paymentMethod_not_null" TO "purchases_paymentMethod_not_null";
ALTER TABLE "purchases" RENAME CONSTRAINT "orders_paymentStatus_not_null" TO "purchases_paymentStatus_not_null";
ALTER TABLE "purchases" RENAME CONSTRAINT "orders_subtotal_not_null"      TO "purchases_subtotal_not_null";
ALTER TABLE "purchases" RENAME CONSTRAINT "orders_shippingTotal_not_null" TO "purchases_shippingTotal_not_null";
ALTER TABLE "purchases" RENAME CONSTRAINT "orders_grandTotal_not_null"    TO "purchases_grandTotal_not_null";
ALTER TABLE "purchases" RENAME CONSTRAINT "orders_createdAt_not_null"     TO "purchases_createdAt_not_null";
ALTER TABLE "purchases" RENAME CONSTRAINT "orders_updatedAt_not_null"     TO "purchases_updatedAt_not_null";

-- ── orders table (was: shipments) ─────────────────────────────────────────
ALTER TABLE "orders" RENAME CONSTRAINT "shipments_pkey"                     TO "orders_pkey";
ALTER TABLE "orders" RENAME CONSTRAINT "shipments_purchaseId_fkey"          TO "orders_purchaseId_fkey";
ALTER TABLE "orders" RENAME CONSTRAINT "shipments_sellerId_fkey"            TO "orders_sellerId_fkey";
ALTER TABLE "orders" RENAME CONSTRAINT "shipments_id_not_null"              TO "orders_id_not_null";
ALTER TABLE "orders" RENAME CONSTRAINT "shipments_sellerId_not_null"        TO "orders_sellerId_not_null";
ALTER TABLE "orders" RENAME CONSTRAINT "shipments_status_not_null"          TO "orders_status_not_null";
ALTER TABLE "orders" RENAME CONSTRAINT "shipments_orderId_not_null"         TO "orders_orderId_not_null";
ALTER TABLE "orders" RENAME CONSTRAINT "shipments_acceptDeadline_not_null"  TO "orders_acceptDeadline_not_null";
ALTER TABLE "orders" RENAME CONSTRAINT "shipments_subtotal_not_null"        TO "orders_subtotal_not_null";
ALTER TABLE "orders" RENAME CONSTRAINT "shipments_shippingFee_not_null"     TO "orders_shippingFee_not_null";
ALTER TABLE "orders" RENAME CONSTRAINT "shipments_total_not_null"           TO "orders_total_not_null";
ALTER TABLE "orders" RENAME CONSTRAINT "shipments_codCollected_not_null"    TO "orders_codCollected_not_null";
ALTER TABLE "orders" RENAME CONSTRAINT "shipments_statusUpdatedAt_not_null" TO "orders_statusUpdatedAt_not_null";
ALTER TABLE "orders" RENAME CONSTRAINT "shipments_createdAt_not_null"       TO "orders_createdAt_not_null";
ALTER TABLE "orders" RENAME CONSTRAINT "shipments_updatedAt_not_null"       TO "orders_updatedAt_not_null";

-- ── order_items table (was: shipment_items) ────────────────────────────────
ALTER TABLE "order_items" RENAME CONSTRAINT "shipment_items_shipmentId_fkey"          TO "order_items_orderId_fkey";
ALTER TABLE "order_items" RENAME CONSTRAINT "shipment_items_id_not_null"              TO "order_items_id_not_null";
ALTER TABLE "order_items" RENAME CONSTRAINT "shipment_items_shipmentId_not_null"      TO "order_items_orderId_not_null";
ALTER TABLE "order_items" RENAME CONSTRAINT "shipment_items_productId_not_null"       TO "order_items_productId_not_null";
ALTER TABLE "order_items" RENAME CONSTRAINT "shipment_items_productName_not_null"     TO "order_items_productName_not_null";
ALTER TABLE "order_items" RENAME CONSTRAINT "shipment_items_quantity_not_null"        TO "order_items_quantity_not_null";
ALTER TABLE "order_items" RENAME CONSTRAINT "shipment_items_unitPrice_not_null"       TO "order_items_unitPrice_not_null";
ALTER TABLE "order_items" RENAME CONSTRAINT "shipment_items_subtotal_not_null"        TO "order_items_subtotal_not_null";
ALTER TABLE "order_items" RENAME CONSTRAINT "shipment_items_status_not_null"          TO "order_items_status_not_null";
ALTER TABLE "order_items" RENAME CONSTRAINT "shipment_items_stockRestored_not_null"   TO "order_items_stockRestored_not_null";
ALTER TABLE "order_items" RENAME CONSTRAINT "shipment_items_packageWeight_not_null"   TO "order_items_packageWeight_not_null";
ALTER TABLE "order_items" RENAME CONSTRAINT "shipment_items_createdAt_not_null"       TO "order_items_createdAt_not_null";
ALTER TABLE "order_items" RENAME CONSTRAINT "shipment_items_updatedAt_not_null"       TO "order_items_updatedAt_not_null";

-- ── order_tracking_events table (was: shipment_tracking_events) ────────────
ALTER TABLE "order_tracking_events" RENAME CONSTRAINT "shipment_tracking_events_shipmentId_fkey"     TO "order_tracking_events_orderId_fkey";
ALTER TABLE "order_tracking_events" RENAME CONSTRAINT "shipment_tracking_events_id_not_null"         TO "order_tracking_events_id_not_null";
ALTER TABLE "order_tracking_events" RENAME CONSTRAINT "shipment_tracking_events_shipmentId_not_null" TO "order_tracking_events_orderId_not_null";
ALTER TABLE "order_tracking_events" RENAME CONSTRAINT "shipment_tracking_events_eventType_not_null"  TO "order_tracking_events_eventType_not_null";
ALTER TABLE "order_tracking_events" RENAME CONSTRAINT "shipment_tracking_events_happenedAt_not_null" TO "order_tracking_events_happenedAt_not_null";

COMMIT;
