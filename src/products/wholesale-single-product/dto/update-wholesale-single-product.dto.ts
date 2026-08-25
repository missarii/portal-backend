import { PartialType } from '@nestjs/mapped-types';
import { CreateWholesaleSingleProductDto } from './create-wholesale-single-product.dto';

/**
 * DTO for updating a Wholesale Single Product
 * All fields from CreateWholesaleSingleProductDto are optional — allows partial updates.
 */
export class UpdateWholesaleSingleProductDto extends PartialType(CreateWholesaleSingleProductDto) {}
