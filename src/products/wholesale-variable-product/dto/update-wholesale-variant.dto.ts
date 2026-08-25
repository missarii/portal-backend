import {
    IsOptional,
    IsBoolean,
    IsInt,
    Min,
    Max,
    IsNumber,
    IsString,
    MaxLength,
    ValidateIf,
} from 'class-validator';

/**
 * DTO for updating a single wholesale product variant.
 * All fields are optional — only sent fields are updated.
 */
export class UpdateWholesaleVariantDto {
    @IsOptional()
    @IsBoolean()
    availability?: boolean;

    @IsOptional()
    @IsInt()
    @Min(0)
    stock?: number;

    @IsOptional()
    @IsBoolean()
    hasSellerSku?: boolean;

    @ValidateIf((o) => o.hasSellerSku === true)
    @IsString()
    @MaxLength(50)
    sellerSku?: string;

    @IsOptional()
    @IsNumber({ maxDecimalPlaces: 3 })
    @Min(0.001)
    @Max(1000)
    packageWeight?: number;

    @IsOptional()
    @IsNumber({ maxDecimalPlaces: 2 })
    @Min(0.01)
    @Max(200)
    packageLength?: number;

    @IsOptional()
    @IsNumber({ maxDecimalPlaces: 2 })
    @Min(0.01)
    @Max(200)
    packageWidth?: number;

    @IsOptional()
    @IsNumber({ maxDecimalPlaces: 2 })
    @Min(0.01)
    @Max(200)
    packageHeight?: number;
}
