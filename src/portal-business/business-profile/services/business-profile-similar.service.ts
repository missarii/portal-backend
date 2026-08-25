import { Injectable } from '@nestjs/common';
import { ExploreBusinessListResponseDto } from '../../explore/dto/explore-business-card-response.dto';
import { ExploreApprovedListingsService } from '../../explore/services/explore-approved-listings.service';
import { ProfilePageQueryDto } from '../dto/profile-page-query.dto';
import { BusinessProfileListingService } from './business-profile-listing.service';

@Injectable()
export class BusinessProfileSimilarService {
  constructor(
    private readonly listing: BusinessProfileListingService,
    private readonly exploreListings: ExploreApprovedListingsService,
  ) {}

  async list(
    businessId: string,
    query: ProfilePageQueryDto,
    viewerUserId?: string | null,
  ): Promise<ExploreBusinessListResponseDto> {
    const business = await this.listing.requireApproved(businessId);
    return this.exploreListings.listSimilar({
      page: query.page ?? 1,
      limit: query.limit ?? 20,
      userId: viewerUserId,
      excludeInternalId: business.id,
      mainCategoryId: business.mainCategoryId,
    });
  }
}
