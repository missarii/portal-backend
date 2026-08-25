import {
    ArgumentMetadata,
    BadRequestException,
    Injectable,
    PipeTransform,
} from '@nestjs/common';

/**
 * Validation pipe for seller password complexity
 * Ensures passwords meet security requirements for partner accounts
 * 
 * Requirements:
 * - Minimum 8 characters
 * - At least 1 uppercase letter (A-Z)
 * - At least 1 lowercase letter (a-z)
 * - At least 1 number (0-9)
 * - At least 1 special character
 */
@Injectable()
export class SellerPasswordPipe implements PipeTransform<string> {
    private readonly SPECIAL_CHARS = '@#&*!%^()_+=\\-{}[\\]:;"\'<>,.?/\\\\|`~';

    transform(value: string, metadata?: ArgumentMetadata): string {
        if (!value) {
            throw new BadRequestException('Password is required');
        }

        if (value.length < 8) {
            throw new BadRequestException('Password must be at least 8 characters');
        }

        const hasUppercase = /[A-Z]/.test(value);
        const hasLowercase = /[a-z]/.test(value);
        const hasNumber = /\d/.test(value);
        const hasSpecial = /[@#&*!%^()_+=\-{}[\]:;"'<>,.?/\\|`~]/.test(value);

        const errors: string[] = [];

        if (!hasUppercase) {
            errors.push('at least 1 uppercase letter');
        }
        if (!hasLowercase) {
            errors.push('at least 1 lowercase letter');
        }
        if (!hasNumber) {
            errors.push('at least 1 number');
        }
        if (!hasSpecial) {
            errors.push('at least 1 special character (@, #, &, *, etc.)');
        }

        if (errors.length > 0) {
            throw new BadRequestException(
                `Password must contain ${errors.join(', ')}`,
            );
        }

        return value;
    }
}
