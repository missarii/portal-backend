import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../../prisma/prisma.service';

@Injectable()
export class SellerAccountSettingsService {
    constructor(private prisma: PrismaService) {}

    async getSettings(sellerId: string) {
        const seller = await this.prisma.sellerAccount.findUnique({
            where: { id: sellerId },
            select: {
                partnerId: true,
                email: true,
                emailVerified: true,
                mobile: true,
                mobileVerified: true,
                lastPasswordChangeAt: true,
                lastLoginAt: true,
                createdAt: true,
            },
        });

        if (!seller) throw new NotFoundException('Seller account not found');

        return {
            partnerId: seller.partnerId,
            email: seller.email,
            emailVerified: seller.emailVerified,
            mobile: seller.mobile,
            mobileVerified: seller.mobileVerified,
            lastPasswordChangeAt: seller.lastPasswordChangeAt,
            lastLoginAt: seller.lastLoginAt,
            createdAt: seller.createdAt,
        };
    }
}
