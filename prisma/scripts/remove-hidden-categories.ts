import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

/**
 * Removes categories the current delivery partner cannot deliver.
 * Seeders only create/update — they never delete — so run this once per
 * environment (e.g. in Coolify) to clear these from a deployed DB.
 *
 *   npx ts-node prisma/scripts/remove-hidden-categories.ts
 *
 * Safe & idempotent: skips any category that has products (to avoid breaking
 * FK constraints), and does nothing if a category is already gone.
 */
const HIDDEN_SLUGS = [
    'electronic-devices-video-devices-qled-televisions',
    'electronic-devices-video-devices-oled-televisions',
    'electronic-devices-video-devices-led-televisions',
    'home-kitchen-kitchen-dining-dinnerware-sets',
    'home-kitchen-kitchen-dining-drinkware-glassware',
    'home-kitchen-home-improvement-paint-supplies',
];

async function main() {
    let removed = 0;
    let skippedMissing = 0;
    let skippedProducts = 0;

    for (const slug of HIDDEN_SLUGS) {
        const category = await prisma.category.findUnique({
            where: { slug },
            select: { id: true, name: true },
        });

        if (!category) {
            console.log(`  ↷ already gone: ${slug}`);
            skippedMissing++;
            continue;
        }

        const productCount = await prisma.product.count({
            where: { categoryLevel3Id: category.id },
        });

        if (productCount > 0) {
            console.warn(
                `  ⚠  SKIPPED ${category.name} — ${productCount} product(s) still reference it. Reassign/remove those first.`,
            );
            skippedProducts++;
            continue;
        }

        await prisma.$transaction(async (tx) => {
            // Deleting the commission rate cascades its history (onDelete: Cascade)
            await tx.commissionRate.deleteMany({ where: { categoryId: category.id } });
            await tx.category.delete({ where: { id: category.id } });
        });

        console.log(`  ✓ removed: ${category.name}`);
        removed++;
    }

    console.log(`\nDone. Removed: ${removed}, already gone: ${skippedMissing}, skipped (has products): ${skippedProducts}`);
}

main()
    .catch((e) => {
        console.error(e);
        process.exit(1);
    })
    .finally(() => prisma.$disconnect());
