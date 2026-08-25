import {
    IsNotEmpty,
    IsDateString,
    IsOptional,
    ValidateIf,
} from 'class-validator';

/**
 * DTO for activating holiday mode
 */
export class ActivateHolidayModeDto {
    /**
     * Holiday mode start date (required)
     * @example "2025-08-16"
     */
    @IsNotEmpty({ message: 'Start date is required' })
    @IsDateString({}, { message: 'Start date must be a valid date string (YYYY-MM-DD)' })
    startDate: string;

    /**
     * Holiday mode end date (optional)
     * If not provided, holiday mode will remain active until manually deactivated
     * @example "2025-08-30"
     */
    @IsOptional()
    @IsDateString({}, { message: 'End date must be a valid date string (YYYY-MM-DD)' })
    endDate?: string;
}

/**
 * DTO for deactivating holiday mode
 * No body required - just POST to deactivate endpoint
 */
export class DeactivateHolidayModeDto {
    // Empty DTO - deactivation doesn't require any parameters
}
