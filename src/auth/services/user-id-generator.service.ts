import { Injectable } from '@nestjs/common';

/**
 * Service to generate unique user IDs in the format:
 * PL-USER-<Country Code>-<8-char Alphanumeric>
 * Example: PL-USER-LK-7G92KX34
 */
@Injectable()
export class UserIdGeneratorService {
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
   * Generates a unique user ID
   * @param countryCode - ISO 2-letter country code (e.g., LK, US)
   * @returns Formatted user ID
   */
  generateUserId(countryCode: string = 'LK'): string {
    const alphanumeric = this.generateAlphanumeric(8);
    return `PL-USER-${countryCode.toUpperCase()}-${alphanumeric}`;
  }
}
