import { IsOptional, IsString, IsUUID } from 'class-validator';

/**
 * DTO for reassigning a seller to another admin (Super Admin only)
 */
export class ReassignSellerDto {
    @IsUUID()
    targetAdminId: string;

    @IsOptional()
    @IsString()
    reason?: string;
}

/**
 * Response DTO for claim operations
 */
export class ClaimResponseDto {
    success: boolean;
    message: string;
    data?: {
        sellerId: string;
        claimedBy: string;
        claimedByName: string;
        claimedAt: Date;
    };
}
