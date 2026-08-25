import { Module } from '@nestjs/common';
import { SingleProductModule } from './single-product/single-product.module';
import { VariableProductModule } from './variable-product/variable-product.module';
import { WholesaleSingleProductModule } from './wholesale-single-product/wholesale-single-product.module';
import { WholesaleVariableProductModule } from './wholesale-variable-product/wholesale-variable-product.module';
import { SellerProductsModule } from './seller-products/seller-products.module';

/**
 * Products Module
 * Parent module for all product types (Single, Variable, Wholesale Single, Wholesale Variable)
 *
 * IMPORTANT: SellerProductsModule is imported LAST so that the type-specific
 * controllers (/products/single, /products/variable, etc.) are registered before
 * the generic /products/:id catch-all route.
 */
@Module({
    imports: [
        SingleProductModule,
        VariableProductModule,
        WholesaleSingleProductModule,
        WholesaleVariableProductModule,
        SellerProductsModule,   // must be last
    ],
    exports: [
        SingleProductModule,
        VariableProductModule,
        WholesaleSingleProductModule,
        WholesaleVariableProductModule,
        SellerProductsModule,
    ],
})
export class ProductsModule {}