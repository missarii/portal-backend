import { PrismaClient, ProductRejectionReasonSection } from '@prisma/client';

const prisma = new PrismaClient();

const reasons = [
    // ─── Violation ───────────────────────────────────────────────────────────────
    { section: ProductRejectionReasonSection.VIOLATION, fieldName: 'violation', code: 'ILLEGAL_ITEM', label: 'Item is illegal under Sri Lankan law or international rules' },
    { section: ProductRejectionReasonSection.VIOLATION, fieldName: 'violation', code: 'PROHIBITED_CATEGORY', label: 'Item belongs to a prohibited category such as weapons, drugs, or hazardous materials' },
    { section: ProductRejectionReasonSection.VIOLATION, fieldName: 'violation', code: 'ADULT_CONTENT', label: 'Item contains adult or obscene content not allowed by policy' },
    { section: ProductRejectionReasonSection.VIOLATION, fieldName: 'violation', code: 'MISSING_PERMITS', label: 'Item requires special permits or licenses that were not provided' },

    // ─── Product Title ────────────────────────────────────────────────────────────
    { section: ProductRejectionReasonSection.TITLE, fieldName: 'title', code: 'MISSING_KEY_INFO', label: 'Title must start with brand, model and key specification' },
    { section: ProductRejectionReasonSection.TITLE, fieldName: 'title', code: 'TOO_SHORT', label: 'Title is too short to identify the item' },
    { section: ProductRejectionReasonSection.TITLE, fieldName: 'title', code: 'KEYWORD_STUFFED', label: 'Title is unclear, keyword stuffed, or contains promotional, pricing, or contact information' },
    { section: ProductRejectionReasonSection.TITLE, fieldName: 'title', code: 'INVALID_CHARS', label: 'Title has invalid symbols, punctuation, or excessive capitalization' },

    // ─── Category ─────────────────────────────────────────────────────────────────
    { section: ProductRejectionReasonSection.CATEGORY, fieldName: 'category', code: 'WRONG_CATEGORY', label: 'Product placed in unrelated category that misleads buyers' },

    // ─── Brand ────────────────────────────────────────────────────────────────────
    { section: ProductRejectionReasonSection.BRAND, fieldName: 'brand', code: 'CONFLICTS_WITH_IMAGES', label: 'Brand name conflicts with the product images shown' },
    { section: ProductRejectionReasonSection.BRAND, fieldName: 'brand', code: 'UNVERIFIED', label: 'Brand name could not be verified from reliable sources' },
    { section: ProductRejectionReasonSection.BRAND, fieldName: 'brand', code: 'COUNTERFEIT', label: 'Brand appears to be counterfeit or misleading' },
    { section: ProductRejectionReasonSection.BRAND, fieldName: 'brand', code: 'CONFLICTS_WITH_REGISTERED', label: 'Brand name conflicts with an existing registered brand' },

    // ─── Item Condition ───────────────────────────────────────────────────────────
    { section: ProductRejectionReasonSection.CONDITION, fieldName: 'condition', code: 'MISMATCH_WITH_IMAGES', label: 'Item condition does not match the images or description' },

    // ─── Images ───────────────────────────────────────────────────────────────────
    { section: ProductRejectionReasonSection.IMAGE, fieldName: 'image', code: 'WATERMARK_OR_OVERLAY', label: 'Cover image has watermarks, text overlays, or logos' },
    { section: ProductRejectionReasonSection.IMAGE, fieldName: 'image', code: 'LOW_RESOLUTION', label: 'Images are low resolution or poorly cropped and do not show the item' },
    { section: ProductRejectionReasonSection.IMAGE, fieldName: 'image', code: 'UNRELATED_CONTENT', label: 'Images show unrelated products or misleading content' },
    { section: ProductRejectionReasonSection.IMAGE, fieldName: 'image', code: 'MISSING_REQUIRED', label: 'Required images such as box contents or alternate angles are missing' },
    { section: ProductRejectionReasonSection.IMAGE, fieldName: 'image', code: 'OFFENSIVE_CONTENT', label: 'Images contain offensive or restricted content' },
    { section: ProductRejectionReasonSection.IMAGE, fieldName: 'image', code: 'USED_ITEM_NO_WEAR', label: 'Used items have no clear images showing wear or defects' },
    { section: ProductRejectionReasonSection.IMAGE, fieldName: 'image', code: 'CONDITION_MISMATCH', label: 'Item condition does not match the images' },

    // ─── Video ────────────────────────────────────────────────────────────────────
    { section: ProductRejectionReasonSection.VIDEO, fieldName: 'video', code: 'DOES_NOT_PLAY', label: 'Video file does not play' },
    { section: ProductRejectionReasonSection.VIDEO, fieldName: 'video', code: 'STOCK_FOOTAGE', label: 'Video uses stock footage that does not show the actual product' },
    { section: ProductRejectionReasonSection.VIDEO, fieldName: 'video', code: 'PROMOTIONAL_OVERLAY', label: 'Video contains promotional overlays or watermarks' },
    { section: ProductRejectionReasonSection.VIDEO, fieldName: 'video', code: 'UNCLEAR_AUDIO', label: 'Video audio is unclear or subtitles are required for clarity' },
    { section: ProductRejectionReasonSection.VIDEO, fieldName: 'video', code: 'FORMAT_ISSUE', label: 'Video length or format does not meet upload rules' },
    { section: ProductRejectionReasonSection.VIDEO, fieldName: 'video', code: 'UNAVAILABLE', label: 'Video is unavailable or cannot be accessed' },
    { section: ProductRejectionReasonSection.VIDEO, fieldName: 'video', code: 'MISLEADING', label: 'Video does not clearly show the actual product or is misleading' },
    { section: ProductRejectionReasonSection.VIDEO, fieldName: 'video', code: 'POOR_QUALITY', label: 'Video or audio quality is too poor' },
    { section: ProductRejectionReasonSection.VIDEO, fieldName: 'video', code: 'RESTRICTED_CONTENT', label: 'Video contains restricted or inappropriate content' },

    // ─── Variants ─────────────────────────────────────────────────────────────────
    { section: ProductRejectionReasonSection.VARIANTS, fieldName: 'variants', code: 'INCONSISTENT_OPTIONS', label: 'Variant options are inconsistent' },
    { section: ProductRejectionReasonSection.VARIANTS, fieldName: 'variants', code: 'IMAGE_MAPPING_ERROR', label: 'Images are not mapped correctly to variant values' },

    // ─── Highlights ───────────────────────────────────────────────────────────────
    { section: ProductRejectionReasonSection.HIGHLIGHTS, fieldName: 'highlights', code: 'PROMOTIONAL_CLAIMS', label: 'Highlights contain promotional claims or unverified assertions' },
    { section: ProductRejectionReasonSection.HIGHLIGHTS, fieldName: 'highlights', code: 'REPEATS_SPECS', label: 'Highlights repeat full specifications rather than benefits' },
    { section: ProductRejectionReasonSection.HIGHLIGHTS, fieldName: 'highlights', code: 'UNCLEAR', label: 'Highlights are unclear or not buyer focused' },
    { section: ProductRejectionReasonSection.HIGHLIGHTS, fieldName: 'highlights', code: 'CONDITION_MISMATCH', label: 'Item condition does not match the description' },

    // ─── Specifications ───────────────────────────────────────────────────────────
    { section: ProductRejectionReasonSection.SPECIFICATIONS, fieldName: 'specifications', code: 'WRONG_UNITS', label: 'Numeric values use incorrect units or formatting' },
    { section: ProductRejectionReasonSection.SPECIFICATIONS, fieldName: 'specifications', code: 'CONTRADICTORY', label: 'Specifications contain contradictory values' },

    // ─── Overview ─────────────────────────────────────────────────────────────────
    { section: ProductRejectionReasonSection.OVERVIEW, fieldName: 'overview', code: 'UNSUPPORTED_CLAIMS', label: 'Overview contains unsupported health claims or promotional guarantees' },
    { section: ProductRejectionReasonSection.OVERVIEW, fieldName: 'overview', code: 'REPEATS_SPECS', label: 'Overview repeats raw specifications instead of describing benefits' },
    { section: ProductRejectionReasonSection.OVERVIEW, fieldName: 'overview', code: 'UNCLEAR_OR_MISLEADING', label: 'Overview language is unclear or misleading for buyers' },
    { section: ProductRejectionReasonSection.OVERVIEW, fieldName: 'overview', code: 'MISSING_REFURB_NOTES', label: 'Refurbished items lack clear cosmetic notes or refurbishment details' },
    { section: ProductRejectionReasonSection.OVERVIEW, fieldName: 'overview', code: 'MISSING_USED_NOTES', label: 'Missing note for used or refurbished items about absent accessories' },

    // ─── What's in the Box ────────────────────────────────────────────────────────
    { section: ProductRejectionReasonSection.WHATS_INTHEBOX, fieldName: 'whatsInTheBox', code: 'INCOMPLETE_LIST', label: 'Box contents list is incomplete or missing required items' },
    { section: ProductRejectionReasonSection.WHATS_INTHEBOX, fieldName: 'whatsInTheBox', code: 'MISMATCH_WITH_PHOTOS', label: 'Box contents do not match the photos provided' },

    // ─── Size Guide ───────────────────────────────────────────────────────────────
    { section: ProductRejectionReasonSection.SIZE_GUIDE, fieldName: 'sizeGuide', code: 'MISSING_MEASUREMENTS', label: 'Size guide is missing key measurements for the product type' },
    { section: ProductRejectionReasonSection.SIZE_GUIDE, fieldName: 'sizeGuide', code: 'NO_UNIT_CONVERSION', label: 'Size guide does not include cm and inch conversions where needed' },
    { section: ProductRejectionReasonSection.SIZE_GUIDE, fieldName: 'sizeGuide', code: 'UNCLEAR_DIAGRAM', label: 'Uploaded diagram or chart is unclear or unreadable' },
    { section: ProductRejectionReasonSection.SIZE_GUIDE, fieldName: 'sizeGuide', code: 'MISMATCH_WITH_PRODUCT', label: 'Size guide does not match actual product fit and may cause returns' },
    { section: ProductRejectionReasonSection.SIZE_GUIDE, fieldName: 'sizeGuide', code: 'NO_MEASUREMENT_INSTRUCTIONS', label: 'Measurement instructions for buyers are not provided' },

    // ─── Package ──────────────────────────────────────────────────────────────────
    { section: ProductRejectionReasonSection.PACKAGE, fieldName: 'package', code: 'INCONSISTENT_DIMENSIONS', label: 'Measured values appear inconsistent with product type and images' },

    // ─── Warranty ─────────────────────────────────────────────────────────────────
    { section: ProductRejectionReasonSection.WARRANTY, fieldName: 'warranty', code: 'POLICY_MISMATCH', label: "Seller warranty does not align with the platform's warranty policy" },
    { section: ProductRejectionReasonSection.WARRANTY, fieldName: 'warranty', code: 'MISSING_REFURB_WARRANTY', label: 'Refurbished items lack required warranty and condition notes' },
    { section: ProductRejectionReasonSection.WARRANTY, fieldName: 'warranty', code: 'UNCLEAR_COVERAGE', label: 'Warranty coverage or exclusions are unclear or missing' },
    { section: ProductRejectionReasonSection.WARRANTY, fieldName: 'warranty', code: 'MISSING_CLAIM_PROCESS', label: 'Claim process and contact details are not provided' },

    // ─── Price ────────────────────────────────────────────────────────────────────
    { section: ProductRejectionReasonSection.PRICE, fieldName: 'price', code: 'UNREASONABLE_PRICE', label: 'Price is unreasonably high or low compared to market standards' },
    { section: ProductRejectionReasonSection.PRICE, fieldName: 'price', code: 'MISLEADING_PRICE', label: 'Price entered is misleading compared to the actual product' },

    // ─── Free Items ───────────────────────────────────────────────────────────────
    { section: ProductRejectionReasonSection.FREE_ITEMS, fieldName: 'freeItems', code: 'UNRELATED_FREE_ITEM', label: 'Free item not related to the main product or creates misleading value' },
    { section: ProductRejectionReasonSection.FREE_ITEMS, fieldName: 'freeItems', code: 'PROHIBITED_FREE_ITEM', label: 'Free item violates prohibited or restricted products policy' },
    { section: ProductRejectionReasonSection.FREE_ITEMS, fieldName: 'freeItems', code: 'EXCEEDS_PROMO_LIMITS', label: 'Free item value exceeds platform limits for promotions' },
    { section: ProductRejectionReasonSection.FREE_ITEMS, fieldName: 'freeItems', code: 'MISSING_DETAILS', label: 'Free item details missing quantity, size, or variation' },
    { section: ProductRejectionReasonSection.FREE_ITEMS, fieldName: 'freeItems', code: 'NOT_A_FREE_ITEM', label: 'Free item is actually a required product part, not an additional giveaway' },

    // ─── Price Tier ───────────────────────────────────────────────────────────────
    { section: ProductRejectionReasonSection.PRICE_TIER, fieldName: 'priceTier', code: 'UNREASONABLE_PRICE', label: 'Price is unreasonably high or low compared to market standards' },
    { section: ProductRejectionReasonSection.PRICE_TIER, fieldName: 'priceTier', code: 'MISLEADING_PRICE', label: 'Price entered is misleading compared to the actual product' },
    { section: ProductRejectionReasonSection.PRICE_TIER, fieldName: 'priceTier', code: 'NO_MEANINGFUL_DISCOUNT', label: 'Tiered pricing does not provide a meaningful discount for bulk purchases' },
];

async function main() {
    console.log('Seeding product rejection reasons...');
    try {
        for (const r of reasons) {
            const existing = await prisma.productRejectionReason.findFirst({
                where: { section: r.section, fieldName: r.fieldName, code: r.code },
            });
            if (existing) {
                if (!existing.isActive || existing.label !== r.label) {
                    await prisma.productRejectionReason.update({ where: { id: existing.id }, data: { label: r.label, isActive: true } });
                    console.log(`Updated: ${r.section}.${r.fieldName}.${r.code}`);
                } else {
                    console.log(`Exists:  ${r.section}.${r.fieldName}.${r.code}`);
                }
                continue;
            }

            await prisma.productRejectionReason.create({ data: { id: undefined as any, section: r.section, fieldName: r.fieldName, code: r.code, label: r.label, isActive: true } });
            console.log(`Created: ${r.section}.${r.fieldName}.${r.code}`);
        }
        console.log(`\nDone. ${reasons.length} product rejection reasons processed.`);
    } catch (err) {
        console.error('Seeding failed:', err);
        throw err;
    } finally {
        await prisma.$disconnect();
    }
}

main();
