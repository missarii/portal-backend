/**
 * One-time script: fix minimumOrderQuantity for carton-based wholesale products
 * created before the deriveMOQ bug was fixed.
 *
 * OLD behaviour: stored minCartons × unitsPerCarton  (e.g. 1 × 12 = 12)
 * CORRECT:       stores minCartons                   (e.g. 1)
 *
 * Run on server:
 *   npx ts-node --project tsconfig.json prisma/scripts/fix-carton-moq.ts
 */

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const CARTON_TYPES = [
    'CARTON_FIXED_PRICE',
    'CARTON_DISCOUNT_AMOUNT',
    'CARTON_DISCOUNT_PERCENTAGE',
];

async function fixWholesaleSingle() {
    const products = await prisma.wholesaleSingleProduct.findMany({
        where: { discountType: { in: CARTON_TYPES as any[] } },
        select: { productId: true, priceTiers: true, minimumOrderQuantity: true },
    });

    console.log(`\nWHOLESALE_SINGLE — found ${products.length} carton products`);
    let fixed = 0;

    for (const p of products) {
        const tiers = Array.isArray(p.priceTiers) ? (p.priceTiers as any[]) : [];
        if (!tiers.length || tiers[0].minCartons == null) {
            console.log(`  SKIP ${p.productId} — no tiers or missing minCartons`);
            continue;
        }
        const correct = Number(tiers[0].minCartons);
        if (p.minimumOrderQuantity === correct) {
            console.log(`  OK   ${p.productId} — already ${correct}`);
            continue;
        }
        await prisma.wholesaleSingleProduct.update({
            where: { productId: p.productId },
            data: { minimumOrderQuantity: correct },
        });
        console.log(`  FIX  ${p.productId} — ${p.minimumOrderQuantity} → ${correct}`);
        fixed++;
    }

    console.log(`  Fixed ${fixed} / ${products.length}`);
}

async function fixWholesaleVariable() {
    const products = await prisma.wholesaleVariableProduct.findMany({
        where: { discountType: { in: CARTON_TYPES as any[] } },
        select: { productId: true, priceTiers: true, minimumOrderQuantity: true },
    });

    console.log(`\nWHOLESALE_VARIABLE — found ${products.length} carton products`);
    let fixed = 0;

    for (const p of products) {
        const tiers = Array.isArray(p.priceTiers) ? (p.priceTiers as any[]) : [];
        if (!tiers.length || tiers[0].minCartons == null) {
            console.log(`  SKIP ${p.productId} — no tiers or missing minCartons`);
            continue;
        }
        const correct = Number(tiers[0].minCartons);
        if (p.minimumOrderQuantity === correct) {
            console.log(`  OK   ${p.productId} — already ${correct}`);
            continue;
        }
        await prisma.wholesaleVariableProduct.update({
            where: { productId: p.productId },
            data: { minimumOrderQuantity: correct },
        });
        console.log(`  FIX  ${p.productId} — ${p.minimumOrderQuantity} → ${correct}`);
        fixed++;
    }

    console.log(`  Fixed ${fixed} / ${products.length}`);
}

async function main() {
    console.log('Starting carton MOQ fix...');
    await fixWholesaleSingle();
    await fixWholesaleVariable();
    console.log('\nDone.');
}

main()
    .catch(e => { console.error(e); process.exit(1); })
    .finally(() => prisma.$disconnect());
