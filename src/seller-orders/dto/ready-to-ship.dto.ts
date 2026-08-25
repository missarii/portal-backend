import { IsArray, IsEnum, IsOptional, IsString, ValidateNested, ArrayMinSize } from 'class-validator';
import { Type } from 'class-transformer';
import { KoombiyoVehicleType } from '@prisma/client';

export enum ItemAction {
    ACCEPT = 'ACCEPT',
    REJECT = 'REJECT',
}

export class ShipmentItemDecisionDto {
    @IsString()
    itemId: string;

    @IsEnum(ItemAction)
    action: ItemAction;

    @IsString()
    @IsOptional()
    reason?: string;
}

// Used for POST .../confirm (PENDING → PROCESSING)
// Seller submits a decision for every item in the order at once.
export class ReadyToShipDto {
    @IsArray()
    @ArrayMinSize(1)
    @ValidateNested({ each: true })
    @Type(() => ShipmentItemDecisionDto)
    items: ShipmentItemDecisionDto[];
}

// Used for POST .../ready-to-ship (PROCESSING → SHIPPED via Koombiyo)
export class MarkReadyToShipDto {
    @IsEnum(KoombiyoVehicleType)
    vehicleType: KoombiyoVehicleType;
}
