import {
    IsString,
    IsNotEmpty,
    MaxLength,
} from 'class-validator';

/**
 * DTO for updating store name
 *
 * Note: Store name changes are restricted to once every 180 days
 * for consistency and compliance
 */
export class UpdateStoreNameDto {
    /**
     * New store name
     * - Maximum 50 characters
     * - Must be unique across all stores
     * - Can only be changed once every 180 days
     * @example "Portal Pvt Ltd"
     */
    @IsNotEmpty({ message: 'Store name is required' })
    @IsString({ message: 'Store name must be a string' })
    @MaxLength(50, { message: 'Store name must not exceed 50 characters' })
    storeName: string;
}
