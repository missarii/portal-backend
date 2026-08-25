import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class TestUtilsService {
  constructor(private readonly prisma: PrismaService) {}

  async getBuyerByEmail(email: string) {
    const user = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true, userId: true, email: true, mobile: true },
    });

    if (!user) {
      throw new NotFoundException(`Buyer with email "${email}" not found`);
    }

    return {
      message: 'Buyer fetched successfully',
      buyer: user,
    };
  }

  async getBuyerByPhone(mobile: string) {
    const user = await this.prisma.user.findUnique({
      where: { mobile },
      select: { id: true, userId: true, email: true, mobile: true },
    });

    if (!user) {
      throw new NotFoundException(`Buyer with phone "${mobile}" not found`);
    }

    return {
      message: 'Buyer fetched successfully',
      buyer: user,
    };
  }

  async getSellerByEmail(email: string) {
    const seller = await this.prisma.sellerAccount.findUnique({
      where: { email },
      select: { id: true, partnerId: true, email: true, mobile: true },
    });

    if (!seller) {
      throw new NotFoundException(`Seller with email "${email}" not found`);
    }

    return {
      message: 'Seller fetched successfully',
      seller,
    };
  }

  async getSellerByPhone(mobile: string) {
    const seller = await this.prisma.sellerAccount.findUnique({
      where: { mobile },
      select: { id: true, partnerId: true, email: true, mobile: true },
    });

    if (!seller) {
      throw new NotFoundException(`Seller with phone "${mobile}" not found`);
    }

    return {
      message: 'Seller fetched successfully',
      seller,
    };
  }

  async deleteBuyer(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: { id: true, userId: true, email: true, mobile: true },
    });

    if (!user) {
      throw new NotFoundException(`Buyer with id "${id}" not found`);
    }

    await this.prisma.user.delete({ where: { id } });

    return {
      message: 'Buyer deleted successfully',
      deleted: {
        id: user.id,
        userId: user.userId,
        email: user.email,
        mobile: user.mobile,
      },
    };
  }

  async deleteSeller(id: string) {
    const seller = await this.prisma.sellerAccount.findUnique({
      where: { id },
      select: { id: true, partnerId: true, email: true, mobile: true },
    });

    if (!seller) {
      throw new NotFoundException(`Seller with id "${id}" not found`);
    }

    await this.prisma.sellerAccount.delete({ where: { id } });

    return {
      message: 'Seller deleted successfully',
      deleted: {
        id: seller.id,
        partnerId: seller.partnerId,
        email: seller.email,
        mobile: seller.mobile,
      },
    };
  }

  async deleteBuyerByEmail(email: string) {
    const user = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true, userId: true, email: true, mobile: true },
    });

    if (!user) {
      throw new NotFoundException(`Buyer with email "${email}" not found`);
    }

    await this.prisma.user.delete({ where: { email } });

    return {
      message: 'Buyer deleted successfully',
      deleted: {
        id: user.id,
        userId: user.userId,
        email: user.email,
        mobile: user.mobile,
      },
    };
  }
}
