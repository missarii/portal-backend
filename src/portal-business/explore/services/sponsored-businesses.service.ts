import { Injectable } from '@nestjs/common';
import { ExploreBusinessListResponseDto } from '../dto/explore-business-card-response.dto';
import { ExplorePageQueryDto } from '../dto/explore-page-query.dto';
import { ExploreApprovedListingsService } from './explore-approved-listings.service';

@Injectable()
export class SponsoredBusinessesService {
  constructor(
    private readonly approvedListings: ExploreApprovedListingsService,
  ) {}

  /** Sponsorship ranking TBD — currently all APPROVED listings. */
  list(
    query: ExplorePageQueryDto,
    userId?: string | null,
  ): Promise<ExploreBusinessListResponseDto> {
    return this.approvedListings.listApproved({
      page: query.page ?? 1,
      limit: query.limit ?? 20,
      userId,
    });
  }
}
