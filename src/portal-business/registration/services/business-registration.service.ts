import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  BusinessCategoryKind,
  BusinessContactChannelKind,
  BusinessListingStatus,
  BusinessRegistrationStep,
  OtpPurpose,
} from '@prisma/client';
import { OtpService } from '../../../auth/services/otp.service';
import { PrismaService } from '../../../prisma/prisma.service';
import { BusinessIdGeneratorService } from '../../shared/services/business-id-generator.service';
import {
  BusinessRegistrationRecord,
  BusinessRegistrationResponseDto,
  BusinessRegistrationsListResponseDto,
  businessRegistrationInclude,
} from '../dto/business-registration-response.dto';
import { SendContactOtpResponseDto } from '../dto/send-contact-otp-response.dto';
import { SendContactOtpDto } from '../dto/send-contact-otp.dto';
import { UpdateBusinessAddressDto } from '../dto/update-business-address.dto';
import { UpdateBusinessContactDto } from '../dto/update-business-contact.dto';
import { UpdateBusinessDetailsDto } from '../dto/update-business-details.dto';
import { VerifyContactOtpDto } from '../dto/verify-contact-otp.dto';

@Injectable()
export class BusinessRegistrationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly idGenerator: BusinessIdGeneratorService,
    private readonly otpService: OtpService,
  ) {}

  /** GET /portal-business/registration — list all listings owned by the buyer. */
  async listRegistrations(
    ownerUserId: string,
  ): Promise<BusinessRegistrationsListResponseDto> {
    const rows = await this.prisma.business.findMany({
      where: { ownerUserId },
      include: businessRegistrationInclude,
      orderBy: { updatedAt: 'desc' },
    });
    return BusinessRegistrationsListResponseDto.fromPrisma(rows);
  }

  /** POST /portal-business/registration — create a new DRAFT listing. */
  async createRegistration(
    ownerUserId: string,
  ): Promise<BusinessRegistrationResponseDto> {
    let businessId = this.idGenerator.generateBusinessId();
    for (let i = 0; i < 5; i++) {
      const clash = await this.prisma.business.findUnique({
        where: { businessId },
      });
      if (!clash) break;
      businessId = this.idGenerator.generateBusinessId();
    }

    const row = await this.prisma.business.create({
      data: {
        businessId,
        ownerUserId,
        registrationStep: BusinessRegistrationStep.ACCOUNT,
        status: BusinessListingStatus.DRAFT,
      },
      include: businessRegistrationInclude,
    });

    return BusinessRegistrationResponseDto.fromPrisma(row);
  }

  /** GET /portal-business/registration/:businessId */
  async getRegistration(
    ownerUserId: string,
    businessId: string,
  ): Promise<BusinessRegistrationResponseDto> {
    const row = await this.findOwnedOrThrow(ownerUserId, businessId);
    return BusinessRegistrationResponseDto.fromPrisma(row);
  }

  async updateDetails(
    ownerUserId: string,
    businessId: string,
    dto: UpdateBusinessDetailsDto,
  ): Promise<BusinessRegistrationResponseDto> {
    const business = await this.findOwnedOrThrow(ownerUserId, businessId);
    this.assertEditable(business.status);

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

    const name = dto.name.trim();
    if (!name) {
      throw new BadRequestException('name is required');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.businessHoursDay.deleteMany({
        where: { businessId: business.id },
      });

      await tx.business.update({
        where: { id: business.id },
        data: {
          name,
          nameLower: name.toLowerCase(),
          mainCategoryId: dto.mainCategoryId,
          hoursSameForAllDays: dto.hoursSameForAllDays,
          registrationStep: this.maxStep(
            business.registrationStep,
            BusinessRegistrationStep.BUSINESS_DETAILS,
          ),
          hoursDays: {
            create: dto.hoursDays.map((day) => ({
              dayOfWeek: day.dayOfWeek,
              isOpen: day.isOpen,
              is24Hours: day.is24Hours,
              slots: {
                create:
                  day.isOpen && !day.is24Hours
                    ? day.slots.map((slot, i) => ({
                        openTime: slot.openTime,
                        closeTime: slot.closeTime,
                        sortOrder: slot.sortOrder ?? i,
                      }))
                    : [],
              },
            })),
          },
        },
      });
    });

    return this.getRegistration(ownerUserId, businessId);
  }

  async sendContactOtp(
    ownerUserId: string,
    businessId: string,
    dto: SendContactOtpDto,
  ): Promise<SendContactOtpResponseDto> {
    const business = await this.findOwnedOrThrow(ownerUserId, businessId);
    this.assertEditable(business.status);

    const { localNumber } = this.normalizeContactNumber({
      countryCode: '+94',
      number: dto.number,
    });

    // Contact OTP is keyed by phone number (SMS for mobile + WhatsApp).
    const result = await this.otpService.createOtp(
      localNumber,
      OtpPurpose.BUSINESS_MOBILE_VERIFY,
    );
    const defaultCooldown = parseInt(
      process.env.OTP_RESEND_COOLDOWN || '60',
      10,
    );

    if (result.alreadySent) {
      return {
        message: 'OTP has already been sent recently',
        identifier: localNumber,
        expiresAt: result.expiresAt,
        alreadySent: true,
        resendCooldown: result.remainingSeconds ?? defaultCooldown,
      };
    }

    return {
      message: 'OTP sent successfully',
      identifier: localNumber,
      expiresAt: result.expiresAt,
      alreadySent: false,
      resendCooldown: defaultCooldown,
    };
  }

  async verifyContactOtp(
    ownerUserId: string,
    businessId: string,
    dto: VerifyContactOtpDto,
  ): Promise<BusinessRegistrationResponseDto> {
    const business = await this.findOwnedOrThrow(ownerUserId, businessId);
    this.assertEditable(business.status);

    const { localNumber, e164, countryCode } = this.normalizeContactNumber(dto);

    // Matches sendContactOtp: one OTP per phone number for both channel kinds.
    await this.otpService.verifyOtp(
      localNumber,
      dto.code,
      OtpPurpose.BUSINESS_MOBILE_VERIFY,
    );

    const existing = business.channels.find(
      (c) => c.kind === dto.kind && c.e164 === e164,
    );
    const now = new Date();

    if (existing) {
      await this.prisma.businessContactChannel.update({
        where: { id: existing.id },
        data: {
          isVerified: true,
          verifiedAt: now,
          countryCode,
          number: localNumber,
        },
      });
    } else {
      const maxSort = business.channels
        .filter((c) => c.kind === dto.kind)
        .reduce((max, c) => Math.max(max, c.sortOrder), -1);

      await this.prisma.businessContactChannel.create({
        data: {
          businessId: business.id,
          kind: dto.kind,
          countryCode,
          number: localNumber,
          e164,
          isVerified: true,
          verifiedAt: now,
          sortOrder: maxSort + 1,
        },
      });
    }

    return this.getRegistration(ownerUserId, businessId);
  }

  async updateContact(
    ownerUserId: string,
    businessId: string,
    dto: UpdateBusinessContactDto,
  ): Promise<BusinessRegistrationResponseDto> {
    const business = await this.findOwnedOrThrow(ownerUserId, businessId);
    this.assertEditable(business.status);

    const hasMobile = dto.channels.some(
      (c) => c.kind === BusinessContactChannelKind.MOBILE,
    );
    const hasWhatsapp = dto.channels.some(
      (c) => c.kind === BusinessContactChannelKind.WHATSAPP,
    );
    if (!hasMobile || !hasWhatsapp) {
      throw new BadRequestException(
        'channels must include at least one MOBILE and one WHATSAPP',
      );
    }

    const channelCreates: Array<{
      kind: BusinessContactChannelKind;
      countryCode: string;
      number: string;
      e164: string;
      isVerified: boolean;
      verifiedAt: Date;
      sortOrder: number;
    }> = [];

    for (let i = 0; i < dto.channels.length; i++) {
      const c = dto.channels[i];
      const { localNumber, e164, countryCode } = this.normalizeContactNumber({
        countryCode: c.countryCode,
        number: this.stripToLocalNumber(c.number, c.e164),
      });

      const verifiedOnBusiness = business.channels.some(
        (ch) =>
          ch.kind === c.kind && ch.e164 === e164 && ch.isVerified === true,
      );
      const verifiedViaOtp = await this.otpService.hasVerifiedOtp(
        localNumber,
        OtpPurpose.BUSINESS_MOBILE_VERIFY,
      );

      if (!verifiedOnBusiness && !verifiedViaOtp) {
        throw new BadRequestException(
          'Verify phone/WhatsApp before saving contact details',
        );
      }

      channelCreates.push({
        kind: c.kind,
        countryCode,
        number: localNumber,
        e164,
        isVerified: true,
        verifiedAt: new Date(),
        sortOrder: c.sortOrder ?? i,
      });
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.businessContactChannel.deleteMany({
        where: { businessId: business.id },
      });
      await tx.business.update({
        where: { id: business.id },
        data: {
          contactPersonName: dto.contactPersonName.trim(),
          designation: dto.designation,
          registrationStep: this.maxStep(
            business.registrationStep,
            BusinessRegistrationStep.CONTACT_DETAILS,
          ),
          channels: {
            create: channelCreates,
          },
        },
      });
    });

    return this.getRegistration(ownerUserId, businessId);
  }

  /**
   * Save address and go live (COMPLETE + APPROVED).
   */
  async updateAddress(
    ownerUserId: string,
    businessId: string,
    dto: UpdateBusinessAddressDto,
  ): Promise<BusinessRegistrationResponseDto> {
    const business = await this.findOwnedOrThrow(ownerUserId, businessId);
    this.assertEditable(business.status);

    if (
      !business.name ||
      !business.mainCategoryId ||
      business.hoursDays.length === 0
    ) {
      throw new BadRequestException('Business details step is incomplete');
    }
    if (
      !business.contactPersonName ||
      !business.designation ||
      !business.channels.some(
        (c) => c.kind === BusinessContactChannelKind.MOBILE && c.isVerified,
      ) ||
      !business.channels.some(
        (c) => c.kind === BusinessContactChannelKind.WHATSAPP && c.isVerified,
      )
    ) {
      throw new BadRequestException('Contact details step is incomplete');
    }

    const row = await this.prisma.business.update({
      where: { id: business.id },
      data: {
        registrationStep: BusinessRegistrationStep.COMPLETE,
        status: BusinessListingStatus.APPROVED,
        address: {
          upsert: {
            create: {
              addressLine1: dto.addressLine1.trim(),
              addressLine2: dto.addressLine2?.trim() || null,
              countryId: dto.countryId,
              provinceId: dto.provinceId,
              districtId: dto.districtId,
              cityId: dto.cityId,
              latitude: dto.latitude,
              longitude: dto.longitude,
            },
            update: {
              addressLine1: dto.addressLine1.trim(),
              addressLine2: dto.addressLine2?.trim() || null,
              countryId: dto.countryId,
              provinceId: dto.provinceId,
              districtId: dto.districtId,
              cityId: dto.cityId,
              latitude: dto.latitude,
              longitude: dto.longitude,
            },
          },
        },
      },
      include: businessRegistrationInclude,
    });

    return BusinessRegistrationResponseDto.fromPrisma(row);
  }

  private normalizeContactNumber(input: {
    countryCode?: string;
    number: string;
  }): { localNumber: string; e164: string; countryCode: string } {
    const localNumber = this.stripToLocalNumber(input.number);
    if (!/^7\d{8}$/.test(localNumber)) {
      throw new BadRequestException(
        'Mobile number must start with 7 and have exactly 9 digits',
      );
    }
    const rawCc = (input.countryCode || '+94').trim();
    const countryCode = rawCc.startsWith('+') ? rawCc : `+${rawCc}`;
    const e164 = `${countryCode}${localNumber}`;
    return { localNumber, e164, countryCode };
  }

  private stripToLocalNumber(number: string, e164?: string): string {
    const raw = (number || e164 || '').replace(/\D/g, '');
    if (raw.length === 9 && raw.startsWith('7')) return raw;
    if (raw.length === 11 && raw.startsWith('94')) return raw.slice(2);
    if (raw.length === 10 && raw.startsWith('0')) return raw.slice(1);
    return raw;
  }

  private async findOwnedOrThrow(
    ownerUserId: string,
    businessId: string,
  ): Promise<BusinessRegistrationRecord> {
    const row = await this.prisma.business.findFirst({
      where: { businessId, ownerUserId },
      include: businessRegistrationInclude,
    });
    if (!row) {
      throw new NotFoundException('No Portal Business listing for this user');
    }
    return row;
  }

  private assertEditable(status: BusinessListingStatus): void {
    if (
      status === BusinessListingStatus.APPROVED ||
      status === BusinessListingStatus.SUSPENDED
    ) {
      throw new ForbiddenException(
        `Listing cannot be edited while status is ${status}`,
      );
    }
  }

  private maxStep(
    current: BusinessRegistrationStep,
    next: BusinessRegistrationStep,
  ): BusinessRegistrationStep {
    const order: BusinessRegistrationStep[] = [
      BusinessRegistrationStep.ACCOUNT,
      BusinessRegistrationStep.BUSINESS_DETAILS,
      BusinessRegistrationStep.CONTACT_DETAILS,
      BusinessRegistrationStep.ADDRESS_DETAILS,
      BusinessRegistrationStep.COMPLETE,
    ];
    return order.indexOf(next) > order.indexOf(current) ? next : current;
  }
}
