import { Injectable } from '@nestjs/common';

/**
 * Service to generate unique Store IDs from Partner IDs
 * 
 * Partner ID format: PP-<Country Code>-<Service Code>-<8-char Alphanumeric>
 * Example: PP-LK-EC-7G92KX34
 * 
 * Store ID format: PTS-<Country Code>-<Service Code>-<8-char Alphanumeric>
 * Example: PTS-LK-EC-7G92KX34
 * 
 * The alphanumeric portion is derived from the Partner ID
 */
@Injectable()
export class StoreIdGeneratorService {
    /**
     * Generates a Store ID from a Partner ID
     * Converts PP-XX-XX-XXXXXXXX to PTS-XX-XX-XXXXXXXX
     * 
     * @param partnerId - Partner ID in format PP-LK-EC-XXXXXXXX
     * @returns Store ID in format PTS-LK-EC-XXXXXXXX
     * @throws Error if partner ID format is invalid
     */
    generateStoreIdFromPartnerId(partnerId: string): string {
        // Validate partner ID format
        const partnerIdRegex = /^PP-([A-Z]{2})-([A-Z]{2})-([A-Z0-9]{8})$/;
        const match = partnerId.match(partnerIdRegex);

        if (!match) {
            throw new Error(`Invalid Partner ID format: ${partnerId}. Expected format: PP-XX-XX-XXXXXXXX`);
        }

        const [, countryCode, serviceCode, alphanumeric] = match;

        // Generate Store ID with PTS prefix
        return `PTS-${countryCode}-${serviceCode}-${alphanumeric}`;
    }

    /**
     * Validates a Store ID format
     * @param storeId - Store ID to validate
     * @returns true if valid format
     */
    isValidStoreId(storeId: string): boolean {
        const storeIdRegex = /^PTS-[A-Z]{2}-[A-Z]{2}-[A-Z0-9]{8}$/;
        return storeIdRegex.test(storeId);
    }

    /**
     * Extracts components from a Store ID
     * @param storeId - Store ID in format PTS-LK-EC-XXXXXXXX
     * @returns Object with countryCode, serviceCode, and alphanumeric
     */
    parseStoreId(storeId: string): {
        countryCode: string;
        serviceCode: string;
        alphanumeric: string;
    } | null {
        const storeIdRegex = /^PTS-([A-Z]{2})-([A-Z]{2})-([A-Z0-9]{8})$/;
        const match = storeId.match(storeIdRegex);

        if (!match) {
            return null;
        }

        return {
            countryCode: match[1],
            serviceCode: match[2],
            alphanumeric: match[3],
        };
    }
}
