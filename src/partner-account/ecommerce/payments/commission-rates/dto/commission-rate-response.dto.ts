export interface L3RateNode {
    id: string;
    name: string;
    level: 3;
    rate: number | null;
}

export interface L2RateNode {
    id: string;
    name: string;
    level: 2;
    rateRange: { min: number; max: number } | null;
    children: L3RateNode[];
}

export interface L1RateNode {
    id: string;
    name: string;
    level: 1;
    iconUrl: string | null;
    rateRange: { min: number; max: number } | null;
    children: L2RateNode[];
}
