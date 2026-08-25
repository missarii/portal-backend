import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateAddressDto } from '../dto/create-address.dto';
import { UpdateAddressDto } from '../dto/update-address.dto';

const MAX_ADDRESSES = 10;

const ADDRESS_INCLUDE = {
  country: { select: { id: true, name: true, code: true, phoneCode: true, flagEmoji: true } },
  province: { select: { id: true, name: true, code: true } },
  district: { select: { id: true, name: true, code: true } },
  city: { select: { id: true, name: true } },
} as const;

@Injectable()
export class UserAddressesService {
  constructor(private prisma: PrismaService) {}

  async list(userId: string) {
    const data = await this.prisma.userAddress.findMany({
      where: { userId },
      include: ADDRESS_INCLUDE,
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
    });
    return { data };
  }

  async create(userId: string, dto: CreateAddressDto) {
    const count = await this.prisma.userAddress.count({ where: { userId } });

    if (count >= MAX_ADDRESSES) {
      throw new BadRequestException(
        `You can save a maximum of ${MAX_ADDRESSES} addresses`,
      );
    }

    await this.validateLocationChain(
      dto.countryId,
      dto.provinceId,
      dto.districtId,
      dto.cityId,
    );

    // First address is always default; otherwise honour dto.isDefault
    const shouldBeDefault = count === 0 || dto.isDefault === true;

    return this.prisma.$transaction(async (tx) => {
      if (shouldBeDefault) {
        await tx.userAddress.updateMany({
          where: { userId, isDefault: true },
          data: { isDefault: false },
        });
      }

      return tx.userAddress.create({
        data: {
          userId,
          type: dto.type,
          isDefault: shouldBeDefault,
          contactName: dto.contactName,
          contactNumber: dto.contactNumber,
          addressLine1: dto.addressLine1,
          addressLine2: dto.addressLine2,
          countryId: dto.countryId,
          provinceId: dto.provinceId,
          districtId: dto.districtId,
          cityId: dto.cityId,
        },
        include: ADDRESS_INCLUDE,
      });
    });
  }

  async findOne(userId: string, id: string) {
    const address = await this.prisma.userAddress.findUnique({
      where: { id },
      include: ADDRESS_INCLUDE,
    });

    if (!address) throw new NotFoundException('Address not found');
    if (address.userId !== userId) throw new ForbiddenException('Access denied');

    return address;
  }

  async update(userId: string, id: string, dto: UpdateAddressDto) {
    const address = await this.findOne(userId, id);

    // Block direct unset of default — must promote another address instead
    if (dto.isDefault === false && address.isDefault) {
      throw new BadRequestException(
        'Cannot remove the default address directly. Set another address as default first.',
      );
    }

    // Validate location chain whenever any location field is changing
    if (dto.countryId || dto.provinceId || dto.districtId || dto.cityId) {
      const countryId = dto.countryId ?? address.countryId;
      const provinceId = dto.provinceId ?? address.provinceId;
      const districtId = dto.districtId ?? address.districtId;
      const cityId = dto.cityId ?? address.cityId;
      await this.validateLocationChain(countryId, provinceId, districtId, cityId);
    }

    return this.prisma.$transaction(async (tx) => {
      if (dto.isDefault === true) {
        await tx.userAddress.updateMany({
          where: { userId, isDefault: true, id: { not: id } },
          data: { isDefault: false },
        });
      }

      return tx.userAddress.update({
        where: { id },
        data: {
          ...(dto.type !== undefined && { type: dto.type }),
          ...(dto.isDefault !== undefined && { isDefault: dto.isDefault }),
          ...(dto.contactName !== undefined && { contactName: dto.contactName }),
          ...(dto.contactNumber !== undefined && { contactNumber: dto.contactNumber }),
          ...(dto.addressLine1 !== undefined && { addressLine1: dto.addressLine1 }),
          ...(dto.addressLine2 !== undefined && { addressLine2: dto.addressLine2 }),
          ...(dto.countryId !== undefined && { countryId: dto.countryId }),
          ...(dto.provinceId !== undefined && { provinceId: dto.provinceId }),
          ...(dto.districtId !== undefined && { districtId: dto.districtId }),
          ...(dto.cityId !== undefined && { cityId: dto.cityId }),
        },
        include: ADDRESS_INCLUDE,
      });
    });
  }

  async setDefault(userId: string, id: string) {
    await this.findOne(userId, id);

    return this.prisma.$transaction(async (tx) => {
      await tx.userAddress.updateMany({
        where: { userId, isDefault: true },
        data: { isDefault: false },
      });
      return tx.userAddress.update({
        where: { id },
        data: { isDefault: true },
        include: ADDRESS_INCLUDE,
      });
    });
  }

  async remove(userId: string, id: string) {
    await this.findOne(userId, id);
    await this.prisma.userAddress.delete({ where: { id } });
    return { message: 'Address deleted successfully' };
  }

  private async validateLocationChain(
    countryId: string,
    provinceId: string,
    districtId: string,
    cityId: string,
  ) {
    const province = await this.prisma.province.findUnique({
      where: { id: provinceId },
      select: { countryId: true },
    });
    if (!province || province.countryId !== countryId) {
      throw new BadRequestException(
        'Province does not belong to the selected country',
      );
    }

    const district = await this.prisma.district.findUnique({
      where: { id: districtId },
      select: { provinceId: true },
    });
    if (!district || district.provinceId !== provinceId) {
      throw new BadRequestException(
        'District does not belong to the selected province',
      );
    }

    const city = await this.prisma.city.findUnique({
      where: { id: cityId },
      select: { districtId: true },
    });
    if (!city || city.districtId !== districtId) {
      throw new BadRequestException(
        'City does not belong to the selected district',
      );
    }
  }
}
