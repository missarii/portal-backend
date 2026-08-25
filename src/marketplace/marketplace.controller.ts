import {
    Controller,
    Get,
    Param,
    Query,
    Headers,
    HttpCode,
    HttpStatus,
    UseGuards,
    Request,
} from '@nestjs/common';
import { MarketplaceService } from './services/marketplace.service';
import { ViewTrackingService } from './services/view-tracking.service';
import { StoreViewTrackingService } from './services/store-view-tracking.service';
import { SearchService } from './services/search.service';
import { ProductListQueryDto, CategoryProductsQueryDto } from './dto/product-list.dto';
import { OptionalJwtAuthGuard } from '../auth/guards/optional-jwt-auth.guard';

@Controller('marketplace')
export class MarketplaceController {
    constructor(
        private readonly marketplaceService: MarketplaceService,
        private readonly viewTrackingService: ViewTrackingService,
        private readonly storeViewTrackingService: StoreViewTrackingService,
        private readonly searchService: SearchService,
    ) {}

    /**
     * GET /marketplace/products
     * Browse all approved products with filtering, search, and sorting.
     * Records the search term (fire-and-forget) for history & trending.
     */
    @Get('products')
    @HttpCode(HttpStatus.OK)
    @UseGuards(OptionalJwtAuthGuard)
    getProductCatalog(
        @Query() query: ProductListQueryDto,
        @Request() req: any,
        @Headers('x-guest-id') guestId?: string,
    ) {
        const userId: string | null = req.user?.id ?? null;
        if (query.search?.trim()) {
            this.searchService.recordSearch(query.search, userId, guestId ?? null);
        }
        return this.marketplaceService.getProductCatalog(query, userId);
    }

    /**
     * GET /marketplace/products/categories/:categoryId
     * Returns paginated approved products for a Level-3 category by its ID.
     * Returns 400 if the category is not level 3.
     * NOTE: must be declared before products/:id to prevent route conflict.
     */
    @Get('products/categories/:categoryId')
    @HttpCode(HttpStatus.OK)
    @UseGuards(OptionalJwtAuthGuard)
    getProductsByCategoryId(
        @Param('categoryId') categoryId: string,
        @Query() query: CategoryProductsQueryDto,
        @Request() req: any,
    ) {
        return this.marketplaceService.getProductsByCategoryId(
            categoryId,
            query.search,
            query.page ?? 1,
            query.limit ?? 20,
            req.user?.id ?? null,
        );
    }

    /**
     * GET /marketplace/products/brands/:brandId
     * Paginated list of approved products for a specific brand.
     * NOTE: must be declared before products/:id to prevent route conflict.
     */
    @Get('products/brands/:brandId')
    @HttpCode(HttpStatus.OK)
    @UseGuards(OptionalJwtAuthGuard)
    getProductsByBrandId(
        @Param('brandId') brandId: string,
        @Query() query: CategoryProductsQueryDto,
        @Request() req: any,
    ) {
        return this.marketplaceService.getProductsByBrandId(
            brandId,
            query.search,
            query.page ?? 1,
            query.limit ?? 20,
            req.user?.id ?? null,
        );
    }

    /**
     * GET /marketplace/products/:id
     * Full product detail — type-aware response.
     * Tracks view for logged-in users (by userId) and guests (by X-Guest-ID header).
     * Deduplication: 1 view count increment per user/device per 24 hours.
     */
    @Get('products/:id')
    @HttpCode(HttpStatus.OK)
    @UseGuards(OptionalJwtAuthGuard)
    async getProductDetail(
        @Param('id') id: string,
        @Request() req: any,
        @Headers('x-guest-id') guestId?: string,
    ) {
        const userId: string | null = req.user?.id ?? null;
        const product = await this.marketplaceService.getProductDetail(id, userId);

        // Fire-and-forget — never blocks or throws to the caller
        this.viewTrackingService
            .trackView(product.id, userId, guestId ?? null)
            .catch(() => {});

        return product;
    }

    /**
     * GET /marketplace/products/:id/quick-add
     * Lightweight response for the add-to-cart popup.
     * Only available for VARIABLE and WHOLESALE_VARIABLE products.
     * Returns variant selector data (levels, options, images) and per-variant
     * pricing/stock — no specs, overview, seller info, or shipping.
     */
    @Get('products/:id/quick-add')
    @HttpCode(HttpStatus.OK)
    getQuickAdd(@Param('id') id: string) {
        return this.marketplaceService.getQuickAdd(id);
    }

    /**
     * GET /marketplace/products/:id/youmightalsolike
     * Up to 12 related products by same category or same brand.
     */
    @Get('products/:id/youmightalsolike')
    @HttpCode(HttpStatus.OK)
    @UseGuards(OptionalJwtAuthGuard)
    getRelatedProducts(@Param('id') id: string, @Request() req: any) {
        return this.marketplaceService.getRelatedProducts(id, req.user?.id ?? null);
    }

    /**
     * GET /marketplace/sellers/:sellerId
     * Seller / store profile.
     * Tracks store view for logged-in users and guests (fire-and-forget, 24h dedup).
     */
    @Get('sellers/:sellerId')
    @HttpCode(HttpStatus.OK)
    @UseGuards(OptionalJwtAuthGuard)
    async getSellerProfile(
        @Param('sellerId') sellerId: string,
        @Request() req: any,
        @Headers('x-guest-id') guestId?: string,
    ) {
        const userId: string | null = req.user?.id ?? null;
        const profile = await this.marketplaceService.getSellerProfile(sellerId);

        // Fire-and-forget — never blocks or throws to the caller
        this.storeViewTrackingService
            .trackView(profile.storeId, userId, guestId ?? null)
            .catch(() => {});

        return profile;
    }

    /**
     * GET /marketplace/sellers/:sellerId/products
     * Paginated list of a seller's approved products.
     */
    @Get('sellers/:sellerId/products')
    @HttpCode(HttpStatus.OK)
    @UseGuards(OptionalJwtAuthGuard)
    getSellerProducts(
        @Param('sellerId') sellerId: string,
        @Query('search') search?: string,
        @Query('page') page = 1,
        @Query('limit') limit = 20,
        @Request() req?: any,
    ) {
        return this.marketplaceService.getSellerProducts(
            sellerId,
            search,
            Number(page),
            Number(limit),
            req?.user?.id ?? null,
        );
    }
}
