/**
 * One-time script: fix OrderItem.packageWeight and recalculate shipping fees
 * for SINGLE product orders placed before the packageWeight bug was fixed.
 *
 * DEPRECATED: This script targets the pre-migration shipment schema.
 * It is kept for reference only and should not be run in environments
 * that have already migrated to the purchase / order schema.
 */

import { PrismaClient, OrderItemStatus } from '@prisma/client';

const prisma = new PrismaClient();

const BASE_FEE       = 500;
const BASE_WEIGHT_KG = 1;
const PER_KG_FEE     = 125;

function computeShippingFee(items: { packageWeight: number; quantity: number }[]): number {
    const totalWeight = items.reduce((s, i) => s + i.packageWeight * i.quantity, 0);
    const extraKgs    = Math.ceil(Math.max(0, totalWeight - BASE_WEIGHT_KG));
    return BASE_FEE + extraKgs * PER_KG_FEE;
}

async function main() {
    console.log('This script is deprecated and does nothing on the current schema.');
    await prisma.$disconnect();
}

main().catch(e => { console.error(e); process.exit(1); });
