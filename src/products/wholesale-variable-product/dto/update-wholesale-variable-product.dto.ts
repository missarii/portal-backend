import { PartialType } from '@nestjs/mapped-types';
import { CreateWholesaleVariableProductDto } from './create-wholesale-variable-product.dto';

export class UpdateWholesaleVariableProductDto extends PartialType(CreateWholesaleVariableProductDto) {}
