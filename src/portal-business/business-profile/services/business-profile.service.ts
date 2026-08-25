import { Injectable, NotFoundException } from '@nestjs/common';
import {
  BusinessContactChannelKind,
  BusinessListingStatus,
  BusinessOfferingKind,
  BusinessReviewStatus,
} from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import { ExploreApprovedListingsService } from '../../explore/services/explore-approved-listings.service';
import {
  BusinessAddressGeoNames,
  BusinessGeoService,
} from '../../shared/services/business-geo.service';
import {
  isOpenNow,
  openStatusHint,
  todayHoursSummary,
} from '../../shared/business-hours';
import {
  BusinessProfileRecord,
  BusinessProfileResponseDto,
  PAYMENT_FACILITY_CODES,
  SIMILAR_PREVIEW_LIMIT,
  businessProfileSelect,
  channelValue,
  channelValues,
  mapFacilities,
  mapOfferings,
} from '../dto/business-profile-response.dto';
import {
  GALLERY_PREVIEW_LIMIT,
  ProfileGalleryItemDto,
} from '../dto/profile-gallery-item.dto';
import {
  ProfileQuestionItemDto,
  QUESTION_PREVIEW_LIMIT,
  profileQuestionSelect,
} from '../dto/profile-question-response.dto';
import {
  ProfileReviewItemDto,
  REVIEW_PREVIEW_LIMIT,
  profileReviewSelect,
} from '../dto/profile-review-response.dto';
import { BusinessProfileGalleryService } from './business-profile-gallery.service';
import { BusinessProfileReviewsService } from './business-profile-reviews.service';

@Injectable()
export class BusinessProfileService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly geo: BusinessGeoService,
    private readonly exploreListings: ExploreApprovedListingsService,
    private readonly galleryService: BusinessProfileGalleryService,
    private readonly reviewsService: BusinessProfileReviewsService,
  ) {}

  async getProfile(
    businessId: string,
    viewerUserId?: string | null,
  ): Promise<BusinessProfileResponseDto> {
    const row = await this.prisma.business.findFirst({
      where: {
        businessId,
        status: BusinessListingStatus.APPROVED,
      },
      select: businessProfileSelect,
    });
    if (!row) {
      throw new NotFoundException(`Business "${businessId}" not found`);
    }

    const [
      geoNames,
      areaNames,
      isSaved,
      galleryCounts,
      reviewsPreview,
      questionsPreview,
      similar,
    ] = await Promise.all([
      this.geo.resolveAddressNames(row.address),
      this.geo.resolveServiceAreaNames(row.serviceAreas),
      this.loadIsSaved(viewerUserId, row.id),
      this.galleryService.countBySource(row.id, row.ownerUserId),
      this.loadReviewsPreview(row.id, viewerUserId),
      this.loadQuestionsPreview(row.id),
      this.exploreListings.listSimilar({
        page: 1,
        limit: SIMILAR_PREVIEW_LIMIT,
        userId: viewerUserId,
        excludeInternalId: row.id,
        mainCategoryId: row.mainCategoryId,
      }),
    ]);

    const open = isOpenNow(row.hoursDays);
    const facilities = mapFacilities(row.facilityLinks);
    const paymentCodes = new Set<string>(PAYMENT_FACILITY_CODES);

    const dto = new BusinessProfileResponseDto();
    dto.profile = {
      identity: {
        businessId: row.businessId,
        name: row.name,
        categoryName: row.mainCategory?.name ?? null,
        avgRating: row.avgRating,
        reviewCount: row.reviewCount,
        isSaved,
        isSponsored: row.isSponsored,
        sharePath: `/business/${row.businessId}`,
      },
      openStatus: {
        isOpen: open,
        hint: openStatusHint(row.hoursDays, open),
      },
      actions: this.mapActions(row),
      media: {
        profileImageUrl: row.profileImageUrl,
        coverImageUrl: row.coverImageUrl,
        preview: row.galleryImages
          .slice(0, GALLERY_PREVIEW_LIMIT)
          .map((image) =>
            ProfileGalleryItemDto.fromPrisma(image, row.ownerUserId),
          ),
        counts: galleryCounts,
      },
      hours: {
        todaySummary: todayHoursSummary(row.hoursDays),
        days: row.hoursDays.map((day) => ({
          dayOfWeek: day.dayOfWeek,
          isOpen: day.isOpen,
          is24Hours: day.is24Hours,
          slots: day.slots.map((slot) => ({
            openTime: slot.openTime,
            closeTime: slot.closeTime,
            sortOrder: slot.sortOrder,
          })),
        })),
      },
      address: this.mapAddress(row, geoNames),
      description: row.description,
      services: mapOfferings(row.offeringLinks, BusinessOfferingKind.SERVICE),
      foodFeatures: mapOfferings(row.offeringLinks, BusinessOfferingKind.FOOD),
      menu: {
        preview: row.menuImages.map((image) => ({
          id: image.id,
          url: image.url,
        })),
        totalCount: row._count.menuImages,
      },
      facilities,
      paymentMethods: facilities.filter((item) => paymentCodes.has(item.code)),
      serviceAreas: {
        servesAllIsland: row.servesAllIsland,
        areas: row.servesAllIsland
          ? []
          : row.serviceAreas.map((area) => {
              const resolved = areaNames.get(
                `${area.level}:${area.locationId}`,
              );
              return {
                id: area.id,
                level: area.level,
                locationId: area.locationId,
                name: resolved?.name ?? area.locationId,
                provinceName: resolved?.provinceName ?? null,
                districtName: resolved?.districtName ?? null,
              };
            }),
      },
      credentials: {
        awards: row.awards,
        certificates: row.certificates,
        professionalAssociations: row.professionalAssociations,
      },
      details: this.mapDetails(row),
      alsoListedIn: row.subCategories.map((link) => ({
        name: link.category.name,
        slug: link.category.slug,
      })),
      reviewsPreview,
      questionsPreview,
      similarPreview: similar.businesses,
    };
    return dto;
  }

  private mapActions(row: BusinessProfileRecord) {
    return {
      phoneE164: channelValue(row.channels, BusinessContactChannelKind.MOBILE),
      whatsappE164: channelValue(
        row.channels,
        BusinessContactChannelKind.WHATSAPP,
      ),
      landlineE164: channelValue(
        row.channels,
        BusinessContactChannelKind.LANDLINE,
      ),
      faxE164: channelValue(row.channels, BusinessContactChannelKind.FAX),
      email: channelValue(row.channels, BusinessContactChannelKind.EMAIL),
      website: row.website,
      facebook: row.facebook,
      instagram: row.instagram,
      youtube: row.youtube,
      tiktok: row.tiktok,
      x: row.x,
      linkedIn: row.linkedIn,
      latitude: row.address?.latitude ?? null,
      longitude: row.address?.longitude ?? null,
    };
  }

  private mapAddress(
    row: BusinessProfileRecord,
    geoNames: BusinessAddressGeoNames | null,
  ) {
    if (!row.address) {
      return null;
    }
    const copyParts = [
      row.address.addressLine1,
      row.address.addressLine2,
      geoNames?.cityName,
      geoNames?.districtName,
      geoNames?.provinceName,
    ].filter((part): part is string => Boolean(part && part.trim()));
    return {
      addressLine1: row.address.addressLine1,
      addressLine2: row.address.addressLine2,
      countryName: geoNames?.countryName ?? null,
      provinceName: geoNames?.provinceName ?? null,
      districtName: geoNames?.districtName ?? null,
      cityName: geoNames?.cityName ?? null,
      copyText: copyParts.join(', '),
      latitude: row.address.latitude,
      longitude: row.address.longitude,
    };
  }

  private mapDetails(row: BusinessProfileRecord) {
    return {
      contactPersonName: row.contactPersonName,
      designation: row.designation,
      phoneNumbers: channelValues(
        row.channels,
        BusinessContactChannelKind.MOBILE,
      ),
      whatsappNumber: channelValue(
        row.channels,
        BusinessContactChannelKind.WHATSAPP,
      ),
      email: channelValue(row.channels, BusinessContactChannelKind.EMAIL),
      website: row.website,
      establishedYear: row.establishedYear,
      employeeRange: row.employeeRange,
      languages: row.languages,
      registrationType: row.registrationType,
    };
  }

  private async loadIsSaved(
    userId: string | null | undefined,
    internalId: string,
  ): Promise<boolean> {
    if (!userId) {
      return false;
    }
    const save = await this.prisma.businessSave.findUnique({
      where: {
        userId_businessId: { userId, businessId: internalId },
      },
      select: { userId: true },
    });
    return Boolean(save);
  }

  private async loadReviewsPreview(
    internalId: string,
    viewerUserId?: string | null,
  ) {
    const where = {
      businessId: internalId,
      status: BusinessReviewStatus.PUBLISHED,
    };
    const [totalCount, rows] = await Promise.all([
      this.prisma.businessReview.count({ where }),
      this.prisma.businessReview.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: REVIEW_PREVIEW_LIMIT,
        select: profileReviewSelect,
      }),
    ]);
    const helpfulIds = await this.reviewsService.loadViewerHelpfulIds(
      viewerUserId,
      rows.map((row) => row.id),
    );
    return {
      totalCount,
      items: rows.map((row) =>
        ProfileReviewItemDto.fromPrisma(row, helpfulIds.has(row.id)),
      ),
    };
  }

  private async loadQuestionsPreview(internalId: string) {
    const [totalCount, rows] = await Promise.all([
      this.prisma.businessQuestion.count({
        where: { businessId: internalId },
      }),
      this.prisma.businessQuestion.findMany({
        where: { businessId: internalId },
        orderBy: { createdAt: 'desc' },
        take: QUESTION_PREVIEW_LIMIT,
        select: profileQuestionSelect,
      }),
    ]);
    return {
      totalCount,
      items: rows.map((row) => ProfileQuestionItemDto.fromPrisma(row)),
    };
  }
}
