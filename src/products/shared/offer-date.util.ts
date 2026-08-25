import { BadRequestException } from '@nestjs/common';

/**
 * Validates an offer date range.
 *
 * Rules:
 *  - `from` must be strictly before `to`
 *  - `from` must not be in the past — today's date (UTC calendar day) is always allowed
 *
 * Skips silently when either value is null / undefined (caller handles required checks).
 *
 * @param from   offerValidFrom as a string ("2026-07-21") or Date
 * @param to     offerValidTo   as a string or Date
 * @param label  Optional prefix for error messages, e.g. "Variant SKU-001"
 */
export function validateOfferDates(
    from: string | Date | null | undefined,
    to: string | Date | null | undefined,
    label?: string,
): void {
    if (!from || !to) return;

    const fromDate = new Date(from);
    const toDate = new Date(to);
    const prefix = label ? `${label}: ` : '';

    if (fromDate >= toDate) {
        throw new BadRequestException(
            `${prefix}Offer valid from date must be before valid to date`,
        );
    }

    // Strip time component so today's calendar date is always a valid start date,
    // regardless of what hour the request arrives.
    const now = new Date();
    const todayUTC = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

    if (fromDate < todayUTC) {
        throw new BadRequestException(
            `${prefix}Offer valid from date cannot be in the past`,
        );
    }
}
