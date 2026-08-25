import { ReturnConditionCode } from '@prisma/client';

/**
 * Return policy configuration — single source of truth for the buyer product view.
 *
 * Each L3 category stores ONE `returnConditionCode` (C1–C8). Everything shown on the
 * product page (tag, titles, condition text, valid reasons) is derived from that code
 * via this config — matching the "code system" in the no-returnables policy doc.
 *
 * Tag derivation: C6/C7/C8 → Tag A ("This Item Cannot Be Returned"); C1–C5 → Tag B
 * ("14 Days Return Window").
 */

export const RETURN_WINDOW_DAYS = 14;

export type ReturnTagType = 'A' | 'B';

export interface ReturnTag {
    type: ReturnTagType;
    title: string;
    description: string;
}

const TAG_A: ReturnTag = {
    type: 'A',
    title: 'This Item Cannot Be Returned',
    description:
        'Due to the nature of this product, it falls under our non-returnable category. ' +
        'Please check the product details carefully before making your purchase.',
};

const TAG_B: ReturnTag = {
    type: 'B',
    title: `${RETURN_WINDOW_DAYS} Days Return Window`,
    description:
        'Change of mind is not an accepted reason for returns. ' +
        'Please check the product details carefully before making your purchase.',
};

// The 9 base reasons that apply to every category (even non-returnable ones, as exceptions).
export const BASE_RETURN_REASONS: string[] = [
    'Wrong Item Received',
    'Damaged or Defective Product',
    'Product Does Not Match Its Listing',
    'Incomplete Product or Missing Parts',
    'Expired Products',
    'Empty Package Received',
    'One or More Items Missing from Your Order',
    'Counterfeit or Fake Products',
    'Order Not Received but Marked as Delivered',
];

// Returnable (Tag B) categories additionally allow this reason.
export const FASHION_SIZING_REASON = 'Sizing Issues with Fashion Products';

export interface ReturnConditionConfig {
    code: ReturnConditionCode;
    returnable: boolean; // true = Tag B (returnable category), false = Tag A (non-returnable category)
    tag: ReturnTag;
    conditionText: string;
    /**
     * Reasons shown on the return form for this category.
     * Tag B → full base list (+ fashion sizing). Tag A → the exception reasons that still qualify.
     */
    validReturnReasons: string[];
    /** Extra note for non-returnable categories (e.g. contact Customer Care). */
    exceptionNote: string | null;
}

const RETURNABLE_REASONS = [...BASE_RETURN_REASONS, FASHION_SIZING_REASON];

export const RETURN_CONDITIONS: Record<ReturnConditionCode, ReturnConditionConfig> = {
    C1: {
        code: 'C1',
        returnable: true,
        tag: TAG_B,
        conditionText:
            'The product must be unused, in its original packaging, with all parts and accessories included.',
        validReturnReasons: RETURNABLE_REASONS,
        exceptionNote: null,
    },
    C2: {
        code: 'C2',
        returnable: true,
        tag: TAG_B,
        conditionText:
            'The product must be unworn, unwashed, and unaltered, with all original tags still attached. ' +
            'Trying the item on to check fit counts as unworn.',
        validReturnReasons: RETURNABLE_REASONS,
        exceptionNote: null,
    },
    C3: {
        code: 'C3',
        returnable: true,
        tag: TAG_B,
        conditionText:
            'Returnable as long as the factory seal is intact. Once the product is opened or the seal is broken, ' +
            'the return path closes. A sealed product that arrives damaged, defective, or wrong can still be returned.',
        validReturnReasons: RETURNABLE_REASONS,
        exceptionNote: null,
    },
    C4: {
        code: 'C4',
        returnable: true,
        tag: TAG_B,
        conditionText:
            'Returnable if it is defective, damaged, wrong, or incomplete. A product that has been opened or used ' +
            'and works fine cannot be returned. For mobile phones, inserting a SIM or connecting to Wi-Fi counts as use. ' +
            'For laptops and desktops, activating the OS or creating a user account counts as use.',
        validReturnReasons: RETURNABLE_REASONS,
        exceptionNote: null,
    },
    C5: {
        code: 'C5',
        returnable: true,
        tag: TAG_B,
        conditionText:
            'Returnable only if it arrives damaged or defective at delivery. Once the product is assembled, ' +
            'installed, or used, it cannot be returned.',
        validReturnReasons: RETURNABLE_REASONS,
        exceptionNote: null,
    },
    C6: {
        code: 'C6',
        returnable: false,
        tag: TAG_A,
        conditionText:
            'Non-returnable through the standard process. If a product arrives expired or has fewer than 90 days of ' +
            'shelf life remaining, contact Portal Customer Care and Portal may issue a refund without requiring a return.',
        validReturnReasons: BASE_RETURN_REASONS,
        exceptionNote:
            'Expired or short-shelf-life items are handled by Portal Customer Care, not the standard return form.',
    },
    C7: {
        code: 'C7',
        returnable: false,
        tag: TAG_A,
        conditionText:
            'Non-returnable with no exceptions. Once the product is delivered, downloaded, accessed, or the code is ' +
            'revealed, the transaction is final.',
        validReturnReasons: [],
        exceptionNote: 'Digital goods and gift cards cannot be returned once delivered.',
    },
    C8: {
        code: 'C8',
        returnable: false,
        tag: TAG_A,
        conditionText:
            'Non-returnable through the standard process. If you receive the wrong item (for example, wrong size or ' +
            'wrong product entirely), you can submit a return request, but the product must be unworn and in its ' +
            'original packaging.',
        validReturnReasons: BASE_RETURN_REASONS,
        exceptionNote:
            'Only wrong-item returns are accepted, and the product must be unworn and in original packaging.',
    },
};

// Default when a category has no code assigned yet — treat as standard returnable.
export const DEFAULT_RETURN_CODE: ReturnConditionCode = 'C1';

export function getReturnConfig(
    code: ReturnConditionCode | null | undefined,
): ReturnConditionConfig {
    return RETURN_CONDITIONS[code ?? DEFAULT_RETURN_CODE];
}
