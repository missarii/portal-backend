import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/**
 * Delivery estimate for the buyer product view. Mirrors the shipping-fee and
 * estimated-delivery logic used at checkout (cart.service) so the pre-purchase
 * estimate matches the final charge.
 */
@Injectable()
export class DeliveryCalcService {
    constructor(private readonly config: ConfigService) {}

    private num(key: string, fallback: string): number {
        return Number(this.config.get<string>(key, fallback));
    }

    get baseFee() { return this.num('SHIPPING_BASE_FEE', '50'); }
    get perKgFee() { return this.num('SHIPPING_FEE_PER_KG', '30'); }
    get baseWeightKg() { return this.num('SHIPPING_BASE_WEIGHT_KG', '1'); }
    get sellerAcceptDays() { return this.num('SELLER_ACCEPT_DAYS', '1'); }
    get sellerShipDays() { return this.num('SELLER_SHIP_DAYS', '3'); }
    get deliveryDays() { return this.num('DELIVERY_DAYS', '3'); }

    /** Max order value at/below which Cash on Delivery is offered. */
    get codMaxValue() { return this.num('COD_MAX_VALUE', '100000'); }

    /** Fallback "Deliver To" location shown to guests / addressless buyers. */
    get defaultLocation(): string {
        return this.config.get<string>('DEFAULT_DELIVERY_LOCATION', 'Colombo Fort');
    }

    /** Weight-based delivery fee (same formula as checkout). */
    computeDeliveryFee(weightKg: number): number {
        const extraKgs = Math.ceil(Math.max(0, weightKg - this.baseWeightKg));
        return this.baseFee + extraKgs * this.perKgFee;
    }

    /** COD available when the (single-unit) order value is at or below the configured max. */
    isCodAvailable(orderValue: number): boolean {
        return orderValue <= this.codMaxValue;
    }

    computeEstimatedDelivery(): { earliest: string; latest: string } {
        const today = new Date();
        const earliest = this.addBusinessDays(today, this.sellerAcceptDays + this.deliveryDays);
        const latest = this.addBusinessDays(today, this.sellerAcceptDays + this.sellerShipDays + this.deliveryDays);
        const fmt = (d: Date) => d.toISOString().slice(0, 10);
        return { earliest: fmt(earliest), latest: fmt(latest) };
    }

    private addBusinessDays(date: Date, days: number): Date {
        const result = new Date(date);
        let added = 0;
        while (added < days) {
            result.setDate(result.getDate() + 1);
            if (result.getDay() !== 0) added++; // skip Sunday only
        }
        return result;
    }
}
