import {
    IsNotEmpty,
    IsString,
    MaxLength,
    IsArray,
    ArrayNotEmpty,
    ArrayMinSize,
    Matches,
} from 'class-validator';

/**
 * DTO for submitting store details (Step 1 of registration)
 * 
 * Required fields:
 * - storeName: Store name (max 50 characters, unique)
 * - categoryIds: Array of Level 1 category IDs (at least one required)
 */
export class SubmitStoreDetailsDto {
    /**
     * Store name (required)
     * - Maximum 50 characters
     * - Must be unique across all stores
     * @example "My Electronics Store"
     */
    @IsNotEmpty({ message: 'Store name is required' })
    @IsString({ message: 'Store name must be a string' })
    @MaxLength(50, { message: 'Store name must not exceed 50 characters' })
    storeName: string;

    /**
     * Category IDs (required)
     * - Must be Level 1 category IDs
     * - At least one category required
     * @example ["clx1abc123def456ghi789jk", "clx2abc123def456ghi789jk"]
     */
    @IsArray({ message: 'Categories must be an array' })
    @ArrayNotEmpty({ message: 'At least one category is required' })
    @ArrayMinSize(1, { message: 'At least one category is required' })
    @IsString({ each: true, message: 'Each category ID must be a string' })
    @Matches(/^c[a-z0-9]{24}$/, { each: true, message: 'Invalid category ID format' })
    categoryIds: string[];
}
