import { Injectable } from '@nestjs/common';

/**
 * Service to generate unique Partner IDs in the format:
 * PP-<Country Code>-<Service Code>-<8-char Alphanumeric>
 * Example: PP-LK-EC-7G92KX34
 * 
 * PP = partner namespace
 * Country Code = ISO 2-letter (LK for Sri Lanka)
 * Service Code = 2-letter category (EC for ecommerce, RD for ride, GR for grocery, etc.)
 */
@Injectable()
export class PartnerIdGeneratorService {
    /**
     * Generates a random 8-character alphanumeric string
     */
    private generateAlphanumeric(length: number = 8): string {
        const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
        let result = '';
        for (let i = 0; i < length; i++) {
            result += chars.charAt(Math.floor(Math.random() * chars.length));
        }
        return result;
    }

    /**
     * Generates a unique partner ID
     * @param countryCode - ISO 2-letter country code (e.g., LK, US)
     * @param serviceCode - 2-letter service code (EC for ecommerce)
     * @returns Formatted partner ID
     */
    generatePartnerId(countryCode: string = 'LK', serviceCode: string = 'EC'): string {
        const alphanumeric = this.generateAlphanumeric(8);
        return `PP-${countryCode.toUpperCase()}-${serviceCode.toUpperCase()}-${alphanumeric}`;
    }
}
