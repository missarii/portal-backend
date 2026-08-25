import { ArgumentMetadata, Injectable, PipeTransform, BadRequestException } from '@nestjs/common';

/**
 * Validation pipe for Sri Lankan mobile numbers (Seller)
 * Validates and transforms mobile numbers for seller registration
 * 
 * Accepts: 9 digits starting with 7 (e.g., 771234567)
 * Returns: International format with 94 prefix (e.g., 94771234567)
 */
@Injectable()
export class SellerMobilePipe implements PipeTransform<string> {
    transform(value: string, metadata: ArgumentMetadata): string {
        if (!value) {
            throw new BadRequestException('Phone number is required');
        }

        // Remove any non-digit characters
        const cleaned = value.replace(/\D/g, '');

        // Validate Sri Lankan mobile format (9 digits starting with 7)
        if (!/^7[0-9]{8}$/.test(cleaned)) {
            throw new BadRequestException(
                'Invalid Sri Lankan mobile number. Must be 9 digits starting with 7 (e.g., 77xxxxxxx)',
            );
        }

        // Return with international prefix for storage
        return '94' + cleaned;
    }
}
