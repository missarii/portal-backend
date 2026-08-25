/** Koombiyo district_id → our District.name (exact match). */
export const KOOMBIYO_DISTRICT_MAP: Record<number, string> = {
    1: 'Ampara',
    2: 'Anuradhapura',
    3: 'Badulla',
    4: 'Batticaloa',
    5: 'Colombo',
    6: 'Galle',
    7: 'Gampaha',
    8: 'Hambantota',
    9: 'Jaffna',
    10: 'Kalutara',
    11: 'Kandy',
    12: 'Kegalle',
    13: 'Kilinochchi',
    14: 'Kurunegala',
    15: 'Mannar',
    16: 'Matale',
    17: 'Matara',
    18: 'Monaragala',
    19: 'Mullaitivu',
    20: 'Nuwara Eliya',
    21: 'Polonnaruwa',
    22: 'Puttalam',
    23: 'Ratnapura',
    24: 'Trincomalee',
    25: 'Vavuniya',
};

export const OUR_DISTRICT_TO_KOOMBIYO_ID: Record<string, number> = Object.fromEntries(
    Object.entries(KOOMBIYO_DISTRICT_MAP).map(([k, v]) => [v, Number(k)]),
);
