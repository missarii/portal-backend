import {
    IsOptional,
    IsString,
    MaxLength,
    IsArray,
    ArrayMinSize,
    Matches,
    IsUrl,
} from 'class-validator';

/**
 * DTO for updating store details
 * 
 * All fields are optional
 * - storeName: Store name (max 50 characters, unique)
 * - categoryIds: Array of Level 1 category IDs (at least one if provided)
 * - description: Store description
 * - logo: Logo URL
 * - banner: Banner URL
 */
export class UpdateStoreDetailsDto {
    /**
     * Store name (optional)
     * - Maximum 50 characters
     * - Must be unique across all stores
     * @example "My Electronics Store"
     */
    @IsOptional()
    @IsString({ message: 'Store name must be a string' })
    @MaxLength(50, { message: 'Store name must not exceed 50 characters' })
    storeName?: string;

    /**
     * Category IDs (optional)
     * - Must be Level 1 category IDs
     * - At least one category required if provided
     * @example ["clx1abc123def456ghi789jk", "clx2abc123def456ghi789jk"]
     */
    @IsOptional()
    @IsArray({ message: 'Categories must be an array' })
    @ArrayMinSize(1, { message: 'At least one category is required when updating categories' })
    @IsString({ each: true, message: 'Each category ID must be a string' })
    @Matches(/^c[a-z0-9]{24}$/, { each: true, message: 'Invalid category ID format' })
    categoryIds?: string[];

    /**
     * Store description (optional)
     * @example "Best electronics store in Sri Lanka"
     */
    @IsOptional()
    @IsString({ message: 'Description must be a string' })
    @MaxLength(500, { message: 'Description must not exceed 500 characters' })
    description?: string;

    /**
     * Logo URL (optional)
     * @example "https://example.com/logo.png"
     */
    @IsOptional()
    @IsString({ message: 'Logo must be a string' })
    @IsUrl({}, { message: 'Logo must be a valid URL' })
    logo?: string;

    /**
     * Banner URL (optional)
     * @example "https://example.com/banner.png"
     */
    @IsOptional()
    @IsString({ message: 'Banner must be a string' })
    @IsUrl({}, { message: 'Banner must be a valid URL' })
    banner?: string;
}
