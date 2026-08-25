import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';

/**
 * Service for generating product-related IDs
 *
 * ID Format:
 * - Product ID: PR + 10-digit serial (e.g., PR0000000001)
 *   Only generated when product is published, not for drafts
 */
@Injectable()
export class ProductIdGeneratorService {
    constructor(private prisma: PrismaService) {}

    /**
     * Generate a unique product ID
     * Format: PR + 10-digit serial (zero-padded, continuous, never resets)
     * Example: PR0000000001, PR0000000002, etc.
     *
     * Note: This should only be called when publishing a product, not for drafts
     *
     * @returns Generated product ID
     */
    async generateProductId(): Promise<string> {
        // Get the highest product ID from the database
        const lastProduct = await this.prisma.product.findFirst({
            where: {
                productId: {
                    startsWith: 'PR',
                    not: null,
                },
            },
            orderBy: {
                productId: 'desc',
            },
            select: {
                productId: true,
            },
        });

        let nextSerial = 1;

        if (lastProduct?.productId) {
            // Extract the numeric part from the last product ID (e.g., "PR0000000001" -> 1)
            const lastSerial = parseInt(lastProduct.productId.substring(2), 10);
            if (!isNaN(lastSerial)) {
                nextSerial = lastSerial + 1;
            }
        }

        // Format: PR + 10-digit zero-padded serial
        return `PR${nextSerial.toString().padStart(10, '0')}`;
    }

    /**
     * Generate a URL-friendly slug from product title
     *
     * @param title - Product title
     * @param productId - Product ID to ensure uniqueness (optional for drafts)
     * @returns URL-friendly slug
     */
    generateSlug(title: string, productId?: string | null): string {
        const slug = title
            .toLowerCase()
            .trim()
            .replace(/[^\w\s-]/g, '') // Remove special characters
            .replace(/\s+/g, '-') // Replace spaces with hyphens
            .replace(/-+/g, '-') // Replace multiple hyphens with single hyphen
            .substring(0, 100); // Limit length

        // If productId is provided, append last 8 chars for uniqueness
        // For drafts without productId, generate a random suffix
        if (productId) {
            const uniqueId = productId.slice(-8).toLowerCase();
            return `${slug}-${uniqueId}`;
        } else {
            // For drafts, use a random suffix (will be updated when published)
            const randomSuffix = Math.random().toString(36).substring(2, 10);
            return `${slug}-draft-${randomSuffix}`;
        }
    }
}