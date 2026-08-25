import { PipeTransform, Injectable, ArgumentMetadata, BadRequestException } from '@nestjs/common';
import { validate } from 'class-validator';
import { plainToClass } from 'class-transformer';
import { CreateSingleProductDto, CreateSingleProductDraftDto } from '../dto';

/**
 * Custom validation pipe that chooses DTO based on action query parameter
 *
 * This pipe validates the request body against different DTOs:
 * - CreateSingleProductDraftDto for draft (relaxed validation)
 * - CreateSingleProductDto for publish (strict validation)
 */
@Injectable()
export class ProductValidationPipe implements PipeTransform<any> {
    constructor(private readonly isDraft: boolean) {}

    async transform(value: any, metadata: ArgumentMetadata) {
        if (!value) {
            throw new BadRequestException('Request body cannot be empty');
        }

        // Choose DTO class based on isDraft flag and transform
        let object: any;
        if (this.isDraft) {
            object = plainToClass(CreateSingleProductDraftDto, value);
        } else {
            object = plainToClass(CreateSingleProductDto, value);
        }

        // Validate
        const errors = await validate(object);

        if (errors.length > 0) {
            const messages = errors.map((error) => {
                return Object.values(error.constraints || {}).join(', ');
            });

            throw new BadRequestException({
                success: false,
                message: 'Validation failed',
                errors: messages,
            });
        }

        return value;
    }
}
