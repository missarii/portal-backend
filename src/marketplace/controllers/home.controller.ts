import {
    Controller,
    Get,
    Post,
    Body,
    Param,
    Query,
    Headers,
    UseGuards,
    Request,
    HttpCode,
    HttpStatus,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../../auth/guards/optional-jwt-auth.guard';
import { HomeService } from '../services/home.service';
import { ViewTrackingService } from '../services/view-tracking.service';
import { StoreViewTrackingService } from '../services/store-view-tracking.service';
import { HomeLimitQueryDto, HomePaginatedQueryDto, BatchProductsDto, SyncGuestViewsDto } from '../dto/home.dto';

@Controller('marketplace/home')
export class HomeController {
    constructor(
        private readonly homeService: HomeService,
        private readonly viewTrackingService: ViewTrackingService,
        private readonly storeViewTrackingService: StoreViewTrackingService,
    ) {}

    /** GET /marketplace/home/new-arrivals?search=&page=1&limit=20 */
    @Get('new-arrivals')
    @UseGuards(OptionalJwtAuthGuard)
    newArrivals(@Query() query: HomePaginatedQueryDto, @Request() req: any) {
        return this.homeService.getNewArrivals(query.search, query.page ?? 1, query.limit ?? 20, req.user?.id ?? null);
    }

    /** GET /marketplace/home/categories */
    @Get('categories')
    featuredCategories() {
        return this.homeService.getFeaturedCategories();
    }

    /** GET /marketplace/home/brands?limit=12 */
    @Get('brands')
    topBrands(@Query() query: HomeLimitQueryDto) {
        return this.homeService.getTopBrands(query.limit ?? 12);
    }

    /** GET /marketplace/home/deals?search=&page=1&limit=20 */
    @Get('deals')
    @UseGuards(OptionalJwtAuthGuard)
    deals(@Query() query: HomePaginatedQueryDto, @Request() req: any) {
        return this.homeService.getDeals(query.search, query.page ?? 1, query.limit ?? 20, req.user?.id ?? null);
    }

    /** GET /marketplace/home/category/:slug?search=&page=1&limit=20 */
    @Get('category/:slug')
    @UseGuards(OptionalJwtAuthGuard)
    productsByCategory(
        @Param('slug') slug: string,
        @Query() query: HomePaginatedQueryDto,
        @Request() req: any,
    ) {
        return this.homeService.getProductsByCategory(slug, query.search, query.page ?? 1, query.limit ?? 20, req.user?.id ?? null);
    }

    /** GET /marketplace/home/stores?limit=6 */
    @Get('stores')
    newStores(@Query() query: HomeLimitQueryDto) {
        return this.homeService.getNewStores(query.limit ?? 6);
    }

    /** GET /marketplace/home/recently-viewed?search=&page=1&limit=20  —  JWT required */
    @Get('recently-viewed')
    @UseGuards(JwtAuthGuard)
    recentlyViewed(@Request() req: any, @Query() query: HomePaginatedQueryDto) {
        return this.homeService.getRecentlyViewed(req.user.id, query.search, query.page ?? 1, query.limit ?? 20);
    }

    /** GET /marketplace/home/trending?search=&page=1&limit=20 */
    @Get('trending')
    @UseGuards(OptionalJwtAuthGuard)
    trending(@Query() query: HomePaginatedQueryDto, @Request() req: any) {
        return this.homeService.getTrending(query.search, query.page ?? 1, query.limit ?? 20, req.user?.id ?? null);
    }

    /** GET /marketplace/home/wholesale?search=&page=1&limit=20 */
    @Get('wholesale')
    @UseGuards(OptionalJwtAuthGuard)
    wholesale(@Query() query: HomePaginatedQueryDto, @Request() req: any) {
        return this.homeService.getWholesaleHighlights(query.search, query.page ?? 1, query.limit ?? 20, req.user?.id ?? null);
    }

    /**
     * GET /marketplace/home/top-picks?limit=10
     * Personalized picks based on browse history (categories + brands).
     * Works for logged-in users (JWT) and guests (X-Guest-ID header).
     * Falls back to trending when no history is available.
     */
    @Get('top-picks')
    @UseGuards(OptionalJwtAuthGuard)
    topPicks(
        @Request() req: any,
        @Query() query: HomePaginatedQueryDto,
        @Headers('x-guest-id') guestId?: string,
    ) {
        const userId: string | null = req.user?.id ?? null;
        return this.homeService.getTopPicks(userId, guestId ?? null, query.search, query.page ?? 1, query.limit ?? 20);
    }

    /**
     * POST /marketplace/home/products/batch
     * Fetch multiple products by ID — used by frontend to resolve the guest
     * recently-viewed list stored in localStorage.
     */
    @Post('products/batch')
    @HttpCode(HttpStatus.OK)
    @UseGuards(OptionalJwtAuthGuard)
    batchProducts(
        @Body() dto: BatchProductsDto,
        @Query() query: HomePaginatedQueryDto,
        @Request() req: any,
    ) {
        return this.homeService.batchGetProducts(dto.ids, req.user?.id ?? null, query.page ?? 1, query.limit ?? 20);
    }

    /**
     * POST /marketplace/home/recently-viewed/sync
     * Called after login to merge the guest's localStorage view history
     * into the user's DB record.  JWT required.
     */
    @Post('recently-viewed/sync')
    @HttpCode(HttpStatus.OK)
    @UseGuards(JwtAuthGuard)
    async syncGuestViews(@Request() req: any, @Body() dto: SyncGuestViewsDto) {
        await Promise.all([
            this.viewTrackingService.syncGuestViews(req.user.id, dto.guestId),
            this.storeViewTrackingService.syncGuestViews(req.user.id, dto.guestId),
        ]);
        return { message: 'View history synced successfully' };
    }
}
