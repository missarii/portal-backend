import {
    Controller,
    Get,
    Post,
    Delete,
    Patch,
    Param,
    Query,
    Body,
    Request,
    UseGuards,
    HttpCode,
    HttpStatus,
} from '@nestjs/common';
import { SellerJwtAuthGuard } from '../../partners-auth/ecommerce/guards/seller-jwt-auth.guard';
import { SellerProductsService } from './services/seller-products.service';
import { SellerProductListQueryDto, UpdatePriceDto, UpdateStockDto, UpdatePriceStockDto } from './dto';

/**
 * Unified Seller Products Controller
 *
 * Base path: /partners/ecommerce/products
 *
 * Provides cross-type operations that work for all 4 product types:
 *   SINGLE, VARIABLE, WHOLESALE_SINGLE, WHOLESALE_VARIABLE
 *
 * NOTE: Static sub-paths like /partners/ecommerce/products/single, /partners/ecommerce/products/variable,
 *       /partners/ecommerce/products/wholesale-single, /partners/ecommerce/products/wholesale-variable are handled
 *       by their respective type-specific controllers and take precedence.
 */
@Controller('partners/ecommerce/products')
@UseGuards(SellerJwtAuthGuard)
export class SellerProductsController {
    constructor(private readonly sellerProductsService: SellerProductsService) {}

    /**
     * List all products for the authenticated seller (across all 4 types)
     *
     * GET /partners/ecommerce/products
     *
     * Query params:
     *   status      — ProductStatus enum (APPROVED=Active, INACTIVE=Inactive, etc.)
     *   search      — text search in title / productId
     *   categoryId  — any level category ID (L1, L2, or L3)
     *   brandIds[]  — multi-select brand filter
     *   sortBy      — price_asc | price_desc | date_created_desc | date_created_asc |
     *                 date_modified_desc | date_modified_asc | last_sold_desc |
     *                 sales_desc | views_desc | stock_asc
     *   page        — default 1
     *   limit       — default 20, max 100
     *
     * Response includes statusCounts (for tab badges) and pagination.
     */
    @Get()
    @HttpCode(HttpStatus.OK)
    listProducts(
        @Request() req: any,
        @Query() query: SellerProductListQueryDto,
    ) {
        return this.sellerProductsService.listProducts(req.user.id, query);
    }

    /**
     * Get full product detail for the authenticated seller
     *
     * GET /partners/ecommerce/products/:id
     *
     * :id can be either the internal CUID (id) or the formatted productId (PR1000000001).
     * Drafts only have an internal CUID (productId is null until published).
     */
    @Get(':id')
    @HttpCode(HttpStatus.OK)
    getProductDetail(@Request() req: any, @Param('id') id: string) {
        return this.sellerProductsService.getProductDetail(req.user.id, id);
    }

    /**
     * Soft-delete a product (sets status → DELETED)
     *
     * DELETE /partners/ecommerce/products/:id
     *
     * Blocked for products currently UNDER_REVIEW.
     */
    @Delete(':id')
    @HttpCode(HttpStatus.OK)
    deleteProduct(@Request() req: any, @Param('id') id: string) {
        return this.sellerProductsService.deleteProduct(req.user.id, id);
    }

    /**
     * Permanently delete a product from the database (irreversible)
     *
     * DELETE /partners/ecommerce/products/:id/permanent
     *
     * Product must already be soft-deleted (status = DELETED) before calling this.
     * All related data (variants, images, cart items, wishlist items, version
     * history) is permanently removed via cascade. This action cannot be undone.
     */
    @Delete(':id/permanent')
    @HttpCode(HttpStatus.OK)
    permanentDeleteProduct(@Request() req: any, @Param('id') id: string) {
        return this.sellerProductsService.permanentDeleteProduct(req.user.id, id);
    }

    /**
     * Restore a DELETED product back to DRAFT status
     *
     * PATCH /partners/ecommerce/products/:id/restore
     */
    @Patch(':id/restore')
    @HttpCode(HttpStatus.OK)
    restoreProduct(@Request() req: any, @Param('id') id: string) {
        return this.sellerProductsService.restoreProduct(req.user.id, id);
    }

    /**
     * Toggle product availability (Active ↔ Inactive)
     *
     * PATCH /partners/ecommerce/products/:id/toggle-availability
     *
     * APPROVED (availability=true)  → INACTIVE (availability=false)
     * INACTIVE (availability=false) → APPROVED (availability=true)
     *
     * Only works for APPROVED or INACTIVE products.
     */
    @Patch(':id/toggle-availability')
    @HttpCode(HttpStatus.OK)
    toggleAvailability(@Request() req: any, @Param('id') id: string) {
        return this.sellerProductsService.toggleAvailability(req.user.id, id);
    }

    /**
     * Resubmit a rejected or violated product for admin review
     *
     * POST /partners/ecommerce/products/:id/resubmit
     *
     * Resets status to PENDING and clears previous review decisions.
     * Only works for REJECTED or VIOLATION products.
     */
    @Post(':id/resubmit')
    @HttpCode(HttpStatus.OK)
    resubmitProduct(@Request() req: any, @Param('id') id: string) {
        return this.sellerProductsService.resubmitProduct(req.user.id, id);
    }

    /**
     * Duplicate a product as a new draft
     *
     * POST /partners/ecommerce/products/:id/duplicate
     *
     * Deep-copies all product data (including variant structure and images).
     * The duplicate is saved as DRAFT with title "Copy of {original title}".
     * Blocked for products currently UNDER_REVIEW.
     */
    @Post(':id/duplicate')
    @HttpCode(HttpStatus.CREATED)
    duplicateProduct(@Request() req: any, @Param('id') id: string) {
        return this.sellerProductsService.duplicateProduct(req.user.id, id);
    }

    /**
     * Get version history for a product
     *
     * GET /partners/ecommerce/products/:id/versions
     *
     * Returns all change events for the product in reverse chronological order.
     */
    @Get(':id/versions')
    @HttpCode(HttpStatus.OK)
    getProductVersions(@Request() req: any, @Param('id') id: string) {
        return this.sellerProductsService.getProductVersions(req.user.id, id);
    }

    /**
     * Quick price update (no admin approval required)
     *
     * PATCH /partners/ecommerce/products/:id/price
     *
     * Body for SINGLE:
     *   { price, hasOfferPrice, offerPrice, offerValidFrom, offerValidTo }
     *
     * Body for VARIABLE (apply to all):
     *   { applyToAll: true, price, offerPrice, offerValidFrom, offerValidTo }
     *
     * Body for VARIABLE (per variant):
     *   { variants: [{ variantId, price, offerPrice, offerValidFrom, offerValidTo }] }
     *
     * Body for WHOLESALE_SINGLE / WHOLESALE_VARIABLE:
     *   { priceTiers: [...] }
     */
    @Patch(':id/price')
    @HttpCode(HttpStatus.OK)
    updatePrice(
        @Request() req: any,
        @Param('id') id: string,
        @Body() dto: UpdatePriceDto,
    ) {
        return this.sellerProductsService.updatePrice(req.user.id, id, dto);
    }

    /**
     * Quick stock update (no admin approval required)
     *
     * PATCH /partners/ecommerce/products/:id/stock
     *
     * Body for SINGLE / WHOLESALE_SINGLE:
     *   { stock: 50 }
     *
     * Body for VARIABLE / WHOLESALE_VARIABLE (apply to all):
     *   { applyToAll: true, stock: 50 }
     *
     * Body for VARIABLE / WHOLESALE_VARIABLE (per variant):
     *   { variants: [{ variantId, stock }] }
     *
     * Auto-transitions product status between APPROVED ↔ OUT_OF_STOCK
     * based on resulting total stock.
     */
    @Patch(':id/stock')
    @HttpCode(HttpStatus.OK)
    updateStock(
        @Request() req: any,
        @Param('id') id: string,
        @Body() dto: UpdateStockDto,
    ) {
        return this.sellerProductsService.updateStock(req.user.id, id, dto);
    }

    /**
     * Combined price + stock update (no admin approval required)
     *
     * PATCH /partners/ecommerce/products/:id/price-stock
     *
     * Backend resolves product type from DB. Body shape must match:
     *
     *   SINGLE:
     *     { price, hasOfferPrice, offerPrice?, offerValidFrom?, offerValidTo?, stock }
     *
     *   VARIABLE:
     *     { variants: [{ variantId, isEnabled, price?, hasOfferPrice?, offerPrice?,
     *                    offerValidFrom?, offerValidTo?, stock }] }
     *
     *   WHOLESALE_SINGLE:
     *     { discountType, priceTiers: [...], stock }
     *
     *   WHOLESALE_VARIABLE:
     *     { discountType, priceTiers: [...], variants: [{ variantId, isEnabled, stock }] }
     *
     * Sending a body that does not match the product type returns 400.
     * All variantIds are ownership-checked against the product.
     * All variants must be included in the body (full snapshot, not delta).
     */
    @Patch(':id/price-stock')
    @HttpCode(HttpStatus.OK)
    updatePriceStock(
        @Request() req: any,
        @Param('id') id: string,
        @Body() dto: UpdatePriceStockDto,
    ) {
        return this.sellerProductsService.updatePriceStock(req.user.id, id, dto);
    }
}
