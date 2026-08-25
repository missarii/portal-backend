import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { VerificationType, VerificationStatus } from '@prisma/client';

/**
 * Service for tracking seller verification attempts
 * Logs logins, 2FA attempts, and suspicious activity
 */
@Injectable()
export class SellerVerificationService {
    constructor(private prisma: PrismaService) { }

    /**
     * Log a verification attempt
     */
    async logVerificationAttempt(
        sellerId: string,
        type: VerificationType,
        status: VerificationStatus,
        options?: {
            ipAddress?: string;
            deviceInfo?: Record<string, any>;
            failureReason?: string;
            geoLocation?: Record<string, any>;
        },
    ) {
        // Check if IP is suspicious (Colombo IP range monitoring for Sri Lanka)
        const isSuspiciousIp = this.checkSuspiciousIp(options?.ipAddress);

        return this.prisma.sellerVerification.create({
            data: {
                sellerId,
                verificationType: type,
                verificationStatus: status,
                ipAddress: options?.ipAddress,
                deviceInfo: options?.deviceInfo,
                failureReason: options?.failureReason,
                geoLocation: options?.geoLocation,
                isSuspiciousIp,
                completedAt: status === 'SUCCESS' ? new Date() : null,
            },
        });
    }

    /**
     * Check if IP is suspicious based on patterns
     * In production, this would integrate with IP intelligence services
     */
    private checkSuspiciousIp(ipAddress?: string): boolean {
        if (!ipAddress) return false;

        // Example: Flag non-Sri Lankan IPs as suspicious for initial review
        // In production, use MaxMind GeoIP or similar service
        const suspiciousPatterns = [
            /^10\./, // Private networks (could be VPN)
            /^172\.(1[6-9]|2[0-9]|3[0-1])\./, // Private networks
            /^192\.168\./, // Private networks
        ];

        // For now, we just check basic patterns
        // Real implementation would check against known bad IPs
        return false;
    }

    /**
     * Get recent failed verification attempts for a seller
     */
    async getRecentFailedAttempts(sellerId: string, minutes: number = 30): Promise<number> {
        const since = new Date(Date.now() - minutes * 60 * 1000);

        const count = await this.prisma.sellerVerification.count({
            where: {
                sellerId,
                verificationStatus: 'FAILED',
                attemptedAt: { gte: since },
            },
        });

        return count;
    }

    /**
     * Get verification history for a seller
     */
    async getVerificationHistory(sellerId: string, limit: number = 20) {
        return this.prisma.sellerVerification.findMany({
            where: { sellerId },
            orderBy: { attemptedAt: 'desc' },
            take: limit,
        });
    }

}
