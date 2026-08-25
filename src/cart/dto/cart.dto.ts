import {
    IsArray,
    IsInt,
    IsOptional,
    IsString,
    ArrayMinSize,
    ArrayMaxSize,
    Min,
    ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export class AddCartItemDto {
    @IsString()
    productId: string;

    @IsString()
    @IsOptional()
    variantId?: string;

    @IsInt()
    @Min(1)
    @Type(() => Number)
    quantity: number;
}

export class UpdateCartItemDto {
    @IsInt()
    @Min(1)
    @Type(() => Number)
    quantity: number;
}

export class CheckoutPreviewDto {
    @IsArray()
    @IsString({ each: true })
    @ArrayMinSize(1)
    @ArrayMaxSize(100)
    selectedCartItemIds: string[];
}

export class DeleteCartItemsDto {
    @IsArray()
    @IsString({ each: true })
    @ArrayMinSize(1)
    @ArrayMaxSize(100)
    cartItemIds: string[];
}

export class CheckoutUpdateQuantityDto {
    @IsInt()
    @Min(1)
    @Type(() => Number)
    quantity: number;
}

export class BulkCartVariantDto {
    @IsString()
    variantId: string;

    @IsInt()
    @Min(0)
    @Type(() => Number)
    quantity: number;
}

export class BulkAddCartItemsDto {
    @IsString()
    productId: string;

    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => BulkCartVariantDto)
    @ArrayMinSize(1)
    variants: BulkCartVariantDto[];
}
