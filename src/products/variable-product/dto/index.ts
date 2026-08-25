// Create DTOs
export {
    CreateVariableProductDto,
    BoxItemDto,
    SpecificationDto,
    VariantOptionImageDto,
    VariantOptionDto,
    VariantLevelDto,
    VariantConfigDto,
    VariantInfoDto,
} from './create-variable-product.dto';

export {
    CreateVariableProductDraftDto,
    BoxItemDraftDto,
    SpecificationDraftDto,
    VariantOptionImageDraftDto,
    VariantOptionDraftDto,
    VariantLevelDraftDto,
    VariantConfigDraftDto,
    VariantInfoDraftDto,
} from './create-variable-product-draft.dto';

// Update DTOs
export {
    UpdateVariableProductDto,
    UpdateVariantDto,
    BulkEditVariantsDto,
} from './update-variable-product.dto';

// Query DTOs
export { VariableProductQueryDto } from './variable-product-query.dto';

// Response DTOs
export {
    VariableProductResponseDto,
    VariableProductListItemResponseDto,
    PaginatedVariableProductResponseDto,
    ProductVariantResponseDto,
    VariantLevelResponseDto,
    VariantOptionResponseDto,
    VariantOptionImageResponseDto,
    BoxItemResponseDto,
    SpecificationResponseDto,
    BulkEditResultDto,
} from './variable-product-response.dto';
