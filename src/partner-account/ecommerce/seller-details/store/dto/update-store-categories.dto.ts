import {
    IsArray,
    IsString,
    ArrayMinSize,
    Matches,
} from 'class-validator';

/**
 * DTO for updating store categories
 */
export class UpdateStoreCategoriesDto {
    /**
     * Category IDs
     * - Must be Level 1 category IDs
     * - At least one category required
     * @example ["clx1abc123def456ghi789jk", "clx2abc123def456ghi789jk"]
     */
    @IsArray({ message: 'Categories must be an array' })
    @ArrayMinSize(1, { message: 'At least one category is required' })
    @IsString({ each: true, message: 'Each category ID must be a string' })
    @Matches(/^c[a-z0-9]{24}$/, { each: true, message: 'Invalid category ID format' })
    categoryIds: string[];
}
