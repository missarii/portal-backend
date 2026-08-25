import { Controller, Get, Query } from '@nestjs/common';
import { OffersService } from '../services/offers.service';
import { ShopByBudgetQueryDto, ShopByDiscountQueryDto } from '../dto/offers.dto';

@Controller('marketplace/offers')
export class OffersController {
    constructor(private readonly offersService: OffersService) {}

    /**
     * GET /marketplace/offers/shop-by-budget
     * Returns approved products whose display price (or any wholesale tier price)
     * falls within the given minPrice / maxPrice range, sorted by price ascending.
     */
    @Get('shop-by-budget')
    shopByBudget(@Query() query: ShopByBudgetQueryDto) {
        return this.offersService.getShopByBudget(
            query.search,
            query.minPrice,
            query.maxPrice,
            query.page ?? 1,
            query.limit ?? 20,
        );
    }

    /**
     * GET /marketplace/offers/shop-by-discount
     * Returns approved products with active discounts within the given % range
     * (from / to), sorted by highest discount first.
     * Wholesale: only DISCOUNT_AMOUNT / DISCOUNT_PERCENTAGE / CARTON variants qualify.
     */
    @Get('shop-by-discount')
    shopByDiscount(@Query() query: ShopByDiscountQueryDto) {
        return this.offersService.getShopByDiscount(
            query.search,
            query.from ?? 0,
            query.to,
            query.page ?? 1,
            query.limit ?? 20,
        );
    }
}
