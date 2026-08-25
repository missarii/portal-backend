import { PartialType } from '@nestjs/mapped-types';
import { CreateSingleProductDto } from './create-single-product.dto';

/**
 * DTO for updating a single product
 * All fields from CreateSingleProductDto are optional
 * Allows partial updates
 */
export class UpdateSingleProductDto extends PartialType(CreateSingleProductDto) {}