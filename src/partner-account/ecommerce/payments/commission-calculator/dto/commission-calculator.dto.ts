import { IsString, IsNotEmpty, IsNumber, IsPositive, IsEnum, Max } from 'class-validator';

export enum PaymentMethod {
    COD = 'COD',
    CARD = 'CARD',
}

export class CommissionCalculatorDto {
    @IsString()
    @IsNotEmpty()
    categoryId: string;

    @IsNumber({ maxDecimalPlaces: 2 })
    @IsPositive()
    @Max(100_000_000)
    price: number;

    @IsEnum(PaymentMethod)
    paymentMethod: PaymentMethod;
}
