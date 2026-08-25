import { PrismaClient, ReturnConditionCode } from '@prisma/client';

const prisma = new PrismaClient();

/**
 * Assigns a return condition code (C1–C8) to every active L3 category.
 * Source of truth: the no-returnables policy doc.
 *
 *   npx ts-node prisma/seeds/seed-return-conditions.ts
 *
 * Idempotent: only updates categories whose code changed.
 *
 * Rules are expressed as L2-level defaults (by full L2 slug) plus L3-level
 * overrides (by full L3 slug). Tag A ⟺ code ∈ {C6,C7,C8}; Tag B otherwise.
 */

// Default code per L2 category (keyed by full L2 slug).
const L2_DEFAULTS: Record<string, ReturnConditionCode> = {
    // Electronic Devices & Accessories → C4
    'electronic-devices-mobiles-tablets': 'C4',
    'electronic-devices-laptops-desktops': 'C4',
    'electronic-devices-gaming-consoles': 'C4',
    'electronic-devices-monitors-printers': 'C4',
    'electronic-devices-cameras': 'C4',
    'electronic-devices-video-devices': 'C4',
    'electronic-devices-audio-devices': 'C4',
    'electronic-accessories-mobile-tablet-accessories': 'C4',
    'electronic-accessories-audio-accessories': 'C4',
    'electronic-accessories-tv-accessories': 'C4',
    'electronic-accessories-smartwatches-wearable': 'C4',
    'electronic-accessories-gaming-accessories': 'C4',
    'electronic-accessories-printer-accessories': 'C4',
    'electronic-accessories-camera-accessories': 'C4',
    'electronic-accessories-computer-accessories': 'C4',
    'electronic-accessories-storage': 'C4',
    'electronic-accessories-computer-components': 'C4',
    'electronic-accessories-networking-equipments': 'C4',
    'electronic-accessories-smart-gadgets': 'C4',
    'electronic-accessories-electronic-tools': 'C4',
    'electronic-accessories-power-electrical': 'C4',

    // Fashion
    'fashion-mens-clothing': 'C2',
    'fashion-womens-clothing': 'C2',
    'fashion-mens-shoes': 'C1',
    'fashion-womens-shoes': 'C1',
    'fashion-bags-luggage': 'C1',
    'fashion-watches': 'C1',
    'fashion-eyewear': 'C1',
    'fashion-fashion-accessories': 'C1',

    // Food & Groceries → C6
    'food-groceries-food-staples': 'C6',
    'food-groceries-beverages': 'C6',
    'food-groceries-canned-jarred-goods': 'C6',
    'food-groceries-instant-ready-to-eat': 'C6',
    'food-groceries-biscuits-breakfast': 'C6',
    'food-groceries-chocolate-snacks': 'C6',

    // Health & Beauty → C3
    'health-beauty-body-care': 'C3',
    'health-beauty-hair-care': 'C3',
    'health-beauty-fragrances': 'C3',
    'health-beauty-makeup': 'C3',
    'health-beauty-mens-grooming': 'C3',
    'health-beauty-skin-care': 'C3',
    'health-beauty-personal-care': 'C3',
    'health-beauty-supplements-health-foods': 'C3',
    'health-beauty-health-medical-accessories': 'C3',

    // Baby & Kids
    'baby-kids-clothing-shoes': 'C2',
    'baby-kids-feeding-nursing': 'C3',
    'baby-kids-baby-food-formula': 'C6',
    'baby-kids-diapering-potty': 'C3',
    'baby-kids-bath-skin-care': 'C3',
    'baby-kids-nursery': 'C1',
    'baby-kids-travel-safety': 'C1',
    'baby-kids-health-care': 'C3',
    'baby-kids-gifts': 'C1',

    // Appliances → C4 (large-appliance L3 overrides to C5)
    'appliances-home-appliances': 'C4',
    'appliances-kitchen-appliances': 'C4',
    'appliances-personal-care-appliances': 'C4',

    // Home & Kitchen
    'home-kitchen-bath': 'C1',
    'home-kitchen-bedding': 'C3',
    'home-kitchen-dcor': 'C1',
    'home-kitchen-furniture': 'C5',
    'home-kitchen-kitchen-dining': 'C1',
    'home-kitchen-lighting': 'C1',
    'home-kitchen-laundry-cleaning': 'C1',
    'home-kitchen-tools-garden-outdoor': 'C1',
    'home-kitchen-home-improvement': 'C1',
    'home-kitchen-home-safety-security': 'C1',
    'home-kitchen-storage-organization': 'C1',
    'home-kitchen-traditional-decor-kitchenware': 'C1',
    'home-kitchen-festive-decor': 'C1',

    // Sports & Outdoor → C1 (swimming apparel overrides to C8)
    'sports-outdoor-team-sports': 'C1',
    'sports-outdoor-racket-games': 'C1',
    'sports-outdoor-water-sports': 'C1',
    'sports-outdoor-combat-sports-martial-arts': 'C1',
    'sports-outdoor-skate-urban-sports': 'C1',
    'sports-outdoor-exercise-fitness': 'C1',
    'sports-outdoor-outdoor-recreation': 'C1',
    'sports-outdoor-cycling-micro-mobility': 'C1',

    // Toys & Games → C4
    'toys-games-baby-toddler-0-3-years': 'C4',
    'toys-games-preschool-3-5-years': 'C4',
    'toys-games-kids-6-12-years': 'C4',
    'toys-games-teens-adults': 'C4',
    'toys-games-outdoor-toys-play-equipment': 'C4',

    // Stationery & Digital Goods
    'stationery-digital-goods-writing-correction': 'C1',
    'stationery-digital-goods-paper-notebooks': 'C1',
    'stationery-digital-goods-office-school-supplies': 'C1',
    'stationery-digital-goods-art-craft': 'C1',
    'stationery-digital-goods-digital-goods': 'C7',
    'stationery-digital-goods-gift-cards-vouchers': 'C7',

    // Automotive
    'automotive-tires-wheels': 'C1',
    'automotive-parts-spares': 'C1',
    'automotive-accessories-styling': 'C1',
    'automotive-care-maintenance': 'C1',
    'automotive-oils-fluids': 'C3',
    'automotive-batteries-electrical': 'C1',
    'automotive-tools-equipment': 'C1',
    'automotive-electronics-infotainment': 'C4',
    'automotive-safety-security': 'C1',
};

// L3-level overrides (keyed by full L3 slug).
const L3_OVERRIDES: Record<string, ReturnConditionCode> = {
    // Fashion — hygiene-restricted intimate/swim/socks/contact lenses → C8
    'fashion-mens-clothing-activewear-swimwear': 'C8',
    'fashion-mens-clothing-underwear-socks': 'C8',
    'fashion-womens-clothing-activewear-swimwear': 'C8',
    'fashion-womens-clothing-bras': 'C8',
    'fashion-womens-clothing-panties': 'C8',
    'fashion-womens-clothing-lingerie-sets': 'C8',
    'fashion-womens-clothing-shapewear': 'C8',
    'fashion-eyewear-contact-lenses': 'C8',
    'fashion-fashion-accessories-socks-hosiery': 'C8',

    // Appliances — large appliances → C5
    'appliances-home-appliances-washing-machines': 'C5',
    'appliances-home-appliances-refrigerators': 'C5',
    'appliances-home-appliances-dryers': 'C5',
    'appliances-home-appliances-dishwashers': 'C5',
    'appliances-home-appliances-air-conditioner': 'C5',

    // Baby & Kids — mixed overrides
    'baby-kids-feeding-nursing-high-chairs-boosters': 'C1',
    'baby-kids-bath-skin-care-bath-toys-accessories': 'C4',
    'baby-kids-bath-skin-care-bathing-tubs-seats': 'C1',
    'baby-kids-bath-skin-care-towels-washcloths': 'C1',
    'baby-kids-nursery-furniture-bedding': 'C5',
    'baby-kids-nursery-baby-monitors': 'C4',
    'baby-kids-nursery-playmats-playards': 'C4',

    // Sports — swimwear hygiene restriction
    'sports-outdoor-water-sports-swimming-apparel-goggles': 'C8',
};

const TAG_A_CODES = new Set<ReturnConditionCode>(['C6', 'C7', 'C8']);

function resolveCode(l3Slug: string, l2Slug: string): ReturnConditionCode | null {
    if (L3_OVERRIDES[l3Slug]) return L3_OVERRIDES[l3Slug];
    if (L2_DEFAULTS[l2Slug]) return L2_DEFAULTS[l2Slug];
    return null;
}

async function main() {
    const categories = await prisma.category.findMany({
        where: { level: 3, isActive: true },
        select: { id: true, slug: true, name: true, returnConditionCode: true, parent: { select: { slug: true } } },
    });

    let updated = 0;
    let unchanged = 0;
    const unresolved: string[] = [];
    const codeCounts: Record<string, number> = {};
    const tagACategories: string[] = [];

    for (const cat of categories) {
        const l2Slug = cat.parent?.slug ?? '';
        const code = resolveCode(cat.slug, l2Slug);

        if (!code) {
            unresolved.push(cat.slug);
            continue;
        }

        codeCounts[code] = (codeCounts[code] ?? 0) + 1;
        if (TAG_A_CODES.has(code)) tagACategories.push(`${cat.name} (${code})`);

        if (cat.returnConditionCode === code) {
            unchanged++;
            continue;
        }

        await prisma.category.update({
            where: { id: cat.id },
            data: { returnConditionCode: code },
        });
        updated++;
    }

    console.log('\n=== Return condition codes ===');
    console.log(`Updated: ${updated} | Unchanged: ${unchanged} | Unresolved: ${unresolved.length}`);
    console.log('\nCode distribution:');
    Object.keys(codeCounts).sort().forEach((c) => console.log(`  ${c}: ${codeCounts[c]}`));

    console.log(`\nTag A (non-returnable) categories — ${tagACategories.length}:`);
    tagACategories.sort().forEach((c) => console.log(`  ${c}`));

    if (unresolved.length > 0) {
        console.log('\n⚠  UNRESOLVED (no rule matched — assign a code):');
        unresolved.forEach((s) => console.log(`  ${s}`));
    }
}

main()
    .catch((e) => {
        console.error(e);
        process.exit(1);
    })
    .finally(() => prisma.$disconnect());
