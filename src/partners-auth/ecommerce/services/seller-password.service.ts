import { Injectable } from '@nestjs/common';
import * as bcrypt from 'bcrypt';

/**
 * Password Service for Seller/Partner accounts
 * Handles password hashing, validation, and comparison
 * 
 * This is a separate service from the buyer password service to allow:
 * - Different password policies for sellers (potentially stricter)
 * - Separate security configurations
 * - Future: Different hashing algorithms if needed
 */
@Injectable()
export class SellerPasswordService {
    private readonly saltRounds = 10;

    /**
     * Validates password against seller-specific requirements:
     * - Minimum 8 characters
     * - At least 1 uppercase letter
     * - At least 1 lowercase letter
     * - At least 1 number
     * - At least 1 special character
     */
    validatePasswordStrength(password: string): {
        isValid: boolean;
        errors: string[];
        score: number;
    } {
        const errors: string[] = [];
        let score = 0;

        if (password.length < 8) {
            errors.push('Password must be at least 8 characters long');
        } else {
            score += 1;
            if (password.length >= 12) score += 1;
            if (password.length >= 16) score += 1;
        }

        if (!/[A-Z]/.test(password)) {
            errors.push('Password must contain at least 1 uppercase letter');
        } else {
            score += 1;
        }

        if (!/[a-z]/.test(password)) {
            errors.push('Password must contain at least 1 lowercase letter');
        } else {
            score += 1;
        }

        if (!/\d/.test(password)) {
            errors.push('Password must contain at least 1 number');
        } else {
            score += 1;
        }

        if (!/[@#&*!%^()_+=\-{}[\]:;"'<>,.?/\\|`~]/.test(password)) {
            errors.push('Password must contain at least 1 special character (@, #, &, *, etc.)');
        } else {
            score += 1;
        }

        return {
            isValid: errors.length === 0,
            errors,
            score: Math.min(score, 7), // Max score of 7
        };
    }

    /**
     * Get password strength label
     */
    getPasswordStrengthLabel(score: number): string {
        if (score <= 2) return 'Weak';
        if (score <= 4) return 'Moderate';
        if (score <= 6) return 'Strong';
        return 'Very Strong';
    }

    /**
     * Hashes a password with bcrypt
     * @param password - Plain text password
     * @returns Object containing hash and salt
     */
    async hashPassword(password: string): Promise<{ hash: string; salt: string }> {
        const salt = await bcrypt.genSalt(this.saltRounds);
        const hash = await bcrypt.hash(password, salt);
        return { hash, salt };
    }

    /**
     * Compares a plain text password with a hashed password
     */
    async comparePassword(password: string, hash: string): Promise<boolean> {
        return bcrypt.compare(password, hash);
    }

    /**
     * Check if password has been compromised (placeholder for HaveIBeenPwned integration)
     * In production, integrate with https://haveibeenpwned.com/API/v3
     */
    async isPasswordCompromised(password: string): Promise<boolean> {
        // TODO: Implement HaveIBeenPwned API check for seller accounts
        // This is more critical for business accounts
        return false;
    }

    /**
     * Generate a secure temporary password
     * Useful for password resets or initial account creation
     */
    generateTemporaryPassword(length: number = 12): string {
        const uppercase = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
        const lowercase = 'abcdefghijklmnopqrstuvwxyz';
        const numbers = '0123456789';
        const special = '@#&*!%^()_+-=';
        const all = uppercase + lowercase + numbers + special;

        let password = '';

        // Ensure at least one of each type
        password += uppercase.charAt(Math.floor(Math.random() * uppercase.length));
        password += lowercase.charAt(Math.floor(Math.random() * lowercase.length));
        password += numbers.charAt(Math.floor(Math.random() * numbers.length));
        password += special.charAt(Math.floor(Math.random() * special.length));

        // Fill the rest randomly
        for (let i = password.length; i < length; i++) {
            password += all.charAt(Math.floor(Math.random() * all.length));
        }

        // Shuffle the password
        return password.split('').sort(() => Math.random() - 0.5).join('');
    }
}
