import { IsEnum, IsOptional, IsString } from 'class-validator';
import { DeliveryMode, PaymentMethod } from '@prisma/client';

export class PlaceOrderDto {
    @IsEnum(DeliveryMode)
    deliveryMode: DeliveryMode;

    @IsEnum(PaymentMethod)
    paymentMethod: PaymentMethod;

    @IsString()
    @IsOptional()
    deliveryAddressId?: string;

    @IsString()
    @IsOptional()
    pickupPointId?: string;

    @IsString()
    @IsOptional()
    contactNumber?: string;

    @IsString({ each: true })
    selectedCartItemIds: string[];
}
