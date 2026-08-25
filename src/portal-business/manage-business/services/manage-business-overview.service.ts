import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  BusinessCategoryKind,
  BusinessContactChannelKind,
  BusinessListingStatus,
} from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import { BusinessMediaKind } from '../../media/dto/upload-business-media.dto';
import { BusinessMediaService } from '../../media/services/business-media.service';
import {
  ManageBusinessOverviewRecord,
  ManageBusinessOverviewResponseDto,
  manageBusinessOverviewSelect,
} from '../dto/manage-business-overview-response.dto';
import { UpdateOverviewBusinessInformationDto } from '../dto/update-overview-business-information.dto';
import { UpdateOverviewContactPersonDto } from '../dto/update-overview-contact-person.dto';
import { UpdateOverviewDescriptionDto } from '../dto/update-overview-description.dto';
import { UpdateOverviewDesignationDto } from '../dto/update-overview-designation.dto';
import { UpdateOverviewMainCategoryDto } from '../dto/update-overview-main-category.dto';
import { UpdateOverviewNameDto } from '../dto/update-overview-name.dto';
import { UpdateOverviewOnlinePresenceDto } from '../dto/update-overview-online-presence.dto';
import { UpdateOverviewPhoneChannelDto } from '../dto/update-overview-phone-channel.dto';
import { UpdateOverviewRelatedCategoryDto } from '../dto/update-overview-related-category.dto';

@Injectable()
export class ManageBusinessOverviewService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mediaService: BusinessMediaService,
  ) {}

  async getOverview(
    ownerUserId: string,
    businessId: string,
  ): Promise<ManageBusinessOverviewResponseDto> {
    const row = await this.findOwnedCompletedOrThrow(ownerUserId, businessId);
    return ManageBusinessOverviewResponseDto.fromPrisma(row);
  }

  async updateName(
    ownerUserId: string,
    businessId: string,
    dto: UpdateOverviewNameDto,
  ): Promise<ManageBusinessOverviewResponseDto> {
    const business = await this.findOwnedCompletedOrThrow(
      ownerUserId,
      businessId,
    );
    const name = dto.name.trim();
    if (!name) {
      throw new BadRequestException('name is required');
    }

    const row = await this.prisma.business.update({
      where: { id: business.id },
      data: {
        name,
        nameLower: name.toLowerCase(),
      },
      select: manageBusinessOverviewSelect,
    });
    return ManageBusinessOverviewResponseDto.fromPrisma(row);
  }

  async updateProfile(
    ownerUserId: string,
    businessId: string,
    file: Express.Multer.File,
  ): Promise<ManageBusinessOverviewResponseDto> {
    await this.findOwnedCompletedOrThrow(ownerUserId, businessId);
    await this.mediaService.upload(
      file,
      ownerUserId,
      businessId,
      BusinessMediaKind.PROFILE,
    );
    return this.getOverview(ownerUserId, businessId);
  }

  async updateCover(
    ownerUserId: string,
    businessId: string,
    file: Express.Multer.File,
  ): Promise<ManageBusinessOverviewResponseDto> {
    await this.findOwnedCompletedOrThrow(ownerUserId, businessId);
    await this.mediaService.upload(
      file,
      ownerUserId,
      businessId,
      BusinessMediaKind.COVER,
    );
    return this.getOverview(ownerUserId, businessId);
  }

  async updateDescription(
    ownerUserId: string,
    businessId: string,
    dto: UpdateOverviewDescriptionDto,
  ): Promise<ManageBusinessOverviewResponseDto> {
    const business = await this.findOwnedCompletedOrThrow(
      ownerUserId,
      businessId,
    );
    const description = dto.description.trim();

    const row = await this.prisma.business.update({
      where: { id: business.id },
      data: { description: description.length ? description : null },
      select: manageBusinessOverviewSelect,
    });
    return ManageBusinessOverviewResponseDto.fromPrisma(row);
  }

  async updateMainCategory(
    ownerUserId: string,
    businessId: string,
    dto: UpdateOverviewMainCategoryDto,
  ): Promise<ManageBusinessOverviewResponseDto> {
    const business = await this.findOwnedCompletedOrThrow(
      ownerUserId,
      businessId,
    );

    const category = await this.prisma.businessCategory.findFirst({
      where: {
        id: dto.mainCategoryId,
        kind: BusinessCategoryKind.L1,
        isActive: true,
      },
    });
    if (!category) {
      throw new BadRequestException(
        'mainCategoryId must be an active L1 category',
      );
    }

    await this.prisma.businessSubCategoryLink.deleteMany({
      where: {
        businessId: business.id,
        categoryId: dto.mainCategoryId,
      },
    });

    const row = await this.prisma.business.update({
      where: { id: business.id },
      data: { mainCategoryId: dto.mainCategoryId },
      select: manageBusinessOverviewSelect,
    });
    return ManageBusinessOverviewResponseDto.fromPrisma(row);
  }

  async updateRelatedCategories(
    ownerUserId: string,
    businessId: string,
    dto: UpdateOverviewRelatedCategoryDto,
  ): Promise<ManageBusinessOverviewResponseDto> {
    const business = await this.findOwnedCompletedOrThrow(
      ownerUserId,
      businessId,
    );

    const uniqueIds = [
      ...new Set(dto.categoryIds.map((id) => id.trim()).filter(Boolean)),
    ];

    if (
      business.mainCategoryId &&
      uniqueIds.includes(business.mainCategoryId)
    ) {
      throw new BadRequestException(
        'related categories cannot include the main category',
      );
    }

    if (uniqueIds.length > 0) {
      const categories = await this.prisma.businessCategory.findMany({
        where: {
          id: { in: uniqueIds },
          isActive: true,
          kind: { in: [BusinessCategoryKind.L2, BusinessCategoryKind.L3] },
        },
        select: { id: true },
      });
      if (categories.length !== uniqueIds.length) {
        throw new BadRequestException(
          'Each related categoryId must be an active L2 or L3 category',
        );
      }
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.businessSubCategoryLink.deleteMany({
        where: { businessId: business.id },
      });
      if (uniqueIds.length > 0) {
        await tx.businessSubCategoryLink.createMany({
          data: uniqueIds.map((categoryId) => ({
            businessId: business.id,
            categoryId,
          })),
        });
      }
    });

    return this.getOverview(ownerUserId, businessId);
  }

  async updateBusinessInformation(
    ownerUserId: string,
    businessId: string,
    dto: UpdateOverviewBusinessInformationDto,
  ): Promise<ManageBusinessOverviewResponseDto> {
    const business = await this.findOwnedCompletedOrThrow(
      ownerUserId,
      businessId,
    );

    const data: {
      ownerName?: string | null;
      establishedYear?: number | null;
      employeeRange?: UpdateOverviewBusinessInformationDto['employeeRange'];
      registrationType?: string | null;
      languages?: UpdateOverviewBusinessInformationDto['languages'];
    } = {};

    if (dto.ownerName !== undefined) {
      const ownerName = dto.ownerName?.trim() ?? '';
      data.ownerName = ownerName.length ? ownerName : null;
    }
    if (dto.establishedYear !== undefined) {
      data.establishedYear = dto.establishedYear;
    }
    if (dto.employeeRange !== undefined) {
      data.employeeRange = dto.employeeRange;
    }
    if (dto.registrationType !== undefined) {
      const registrationType = dto.registrationType?.trim() ?? '';
      data.registrationType = registrationType.length ? registrationType : null;
    }
    if (dto.languages !== undefined) {
      data.languages = [...new Set(dto.languages)];
    }

    const row = await this.prisma.business.update({
      where: { id: business.id },
      data,
      select: manageBusinessOverviewSelect,
    });
    return ManageBusinessOverviewResponseDto.fromPrisma(row);
  }

  async updateOnlinePresence(
    ownerUserId: string,
    businessId: string,
    dto: UpdateOverviewOnlinePresenceDto,
  ): Promise<ManageBusinessOverviewResponseDto> {
    const business = await this.findOwnedCompletedOrThrow(
      ownerUserId,
      businessId,
    );

    const data: {
      website?: string | null;
      facebook?: string | null;
      instagram?: string | null;
      youtube?: string | null;
      tiktok?: string | null;
      x?: string | null;
      linkedIn?: string | null;
    } = {};

    const keys = [
      'website',
      'facebook',
      'instagram',
      'youtube',
      'tiktok',
      'x',
      'linkedIn',
    ] as const;
    for (const key of keys) {
      const value = dto[key];
      if (value === undefined) continue;
      const trimmed = value?.trim() ?? '';
      data[key] = trimmed.length ? trimmed : null;
    }

    const row = await this.prisma.business.update({
      where: { id: business.id },
      data,
      select: manageBusinessOverviewSelect,
    });
    return ManageBusinessOverviewResponseDto.fromPrisma(row);
  }

  async updateContactPerson(
    ownerUserId: string,
    businessId: string,
    dto: UpdateOverviewContactPersonDto,
  ): Promise<ManageBusinessOverviewResponseDto> {
    const business = await this.findOwnedCompletedOrThrow(
      ownerUserId,
      businessId,
    );
    const contactPersonName = dto.contactPersonName.trim();
    if (!contactPersonName) {
      throw new BadRequestException('contactPersonName is required');
    }

    const row = await this.prisma.business.update({
      where: { id: business.id },
      data: { contactPersonName },
      select: manageBusinessOverviewSelect,
    });
    return ManageBusinessOverviewResponseDto.fromPrisma(row);
  }

  async updateDesignation(
    ownerUserId: string,
    businessId: string,
    dto: UpdateOverviewDesignationDto,
  ): Promise<ManageBusinessOverviewResponseDto> {
    const business = await this.findOwnedCompletedOrThrow(
      ownerUserId,
      businessId,
    );

    const row = await this.prisma.business.update({
      where: { id: business.id },
      data: { designation: dto.designation },
      select: manageBusinessOverviewSelect,
    });
    return ManageBusinessOverviewResponseDto.fromPrisma(row);
  }

  async addLandline(
    ownerUserId: string,
    businessId: string,
    dto: UpdateOverviewPhoneChannelDto,
  ): Promise<ManageBusinessOverviewResponseDto> {
    return this.addPhoneChannel(
      ownerUserId,
      businessId,
      BusinessContactChannelKind.LANDLINE,
      dto,
    );
  }

  async addFax(
    ownerUserId: string,
    businessId: string,
    dto: UpdateOverviewPhoneChannelDto,
  ): Promise<ManageBusinessOverviewResponseDto> {
    return this.addPhoneChannel(
      ownerUserId,
      businessId,
      BusinessContactChannelKind.FAX,
      dto,
    );
  }

  private async addPhoneChannel(
    ownerUserId: string,
    businessId: string,
    kind:
      | typeof BusinessContactChannelKind.LANDLINE
      | typeof BusinessContactChannelKind.FAX,
    dto: UpdateOverviewPhoneChannelDto,
  ): Promise<ManageBusinessOverviewResponseDto> {
    const business = await this.findOwnedCompletedOrThrow(
      ownerUserId,
      businessId,
    );
    const { localNumber, e164, countryCode } = this.normalizeLandlineOrFax({
      countryCode: dto.countryCode,
      number: dto.number,
    });

    const existing = business.channels.find((c) => c.kind === kind);
    if (existing) {
      await this.prisma.businessContactChannel.update({
        where: { id: existing.id },
        data: {
          countryCode,
          number: localNumber,
          e164,
          isVerified: false,
          verifiedAt: null,
        },
      });
    } else {
      await this.prisma.businessContactChannel.create({
        data: {
          businessId: business.id,
          kind,
          countryCode,
          number: localNumber,
          e164,
          isVerified: false,
          sortOrder: 0,
        },
      });
    }

    return this.getOverview(ownerUserId, businessId);
  }

  private normalizeLandlineOrFax(input: {
    countryCode?: string;
    number: string;
  }): { localNumber: string; e164: string; countryCode: string } {
    let localNumber = (input.number || '').replace(/\D/g, '');
    if (localNumber.length === 11 && localNumber.startsWith('94')) {
      localNumber = localNumber.slice(2);
    } else if (localNumber.length === 10 && localNumber.startsWith('0')) {
      localNumber = localNumber.slice(1);
    }

    if (!/^\d{9,10}$/.test(localNumber)) {
      throw new BadRequestException(
        'Number must be 9–10 digits after normalizing country/leading zero',
      );
    }

    const rawCc = (input.countryCode || '+94').trim();
    const countryCode = rawCc.startsWith('+') ? rawCc : `+${rawCc}`;
    const e164 = `${countryCode}${localNumber}`;
    return { localNumber, e164, countryCode };
  }

  private async findOwnedCompletedOrThrow(
    ownerUserId: string,
    businessId: string,
  ): Promise<ManageBusinessOverviewRecord> {
    const row = await this.prisma.business.findFirst({
      where: {
        businessId,
        ownerUserId,
        status: { not: BusinessListingStatus.DRAFT },
      },
      select: manageBusinessOverviewSelect,
    });
    if (!row) {
      throw new NotFoundException(
        `Business "${businessId}" not found for this user`,
      );
    }
    return row;
  }
}
