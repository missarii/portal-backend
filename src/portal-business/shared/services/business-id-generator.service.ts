import { Injectable } from '@nestjs/common';
import * as crypto from 'crypto';

/**
 * PP-<Country Code>-BS-<8-char Alphanumeric>
 * Example: PP-LK-BS-7G92KX34
 *
 * PP = partner namespace
 * Country Code = ISO 2-letter (LK for Sri Lanka)
 * BS = business service code
 */
@Injectable()
export class BusinessIdGeneratorService {
  generateBusinessId(countryCode: string = 'LK'): string {
    const alphanumeric = crypto
      .randomBytes(6)
      .toString('base64url')
      .slice(0, 8)
      .toUpperCase();
    return `PP-${countryCode.toUpperCase()}-BS-${alphanumeric}`;
  }
}
