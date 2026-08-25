export function isOfferActive(validFrom: Date | null, validTo: Date | null, now: Date): boolean {
    if (validFrom !== null && validFrom > now) return false;
    if (validTo !== null && validTo < now) return false;
    return true;
}

export function isOfferExpired(validTo: Date | null, now: Date): boolean {
    return validTo !== null && validTo < now;
}
