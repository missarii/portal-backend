import { ArgumentMetadata, Injectable, PipeTransform, BadRequestException } from '@nestjs/common';

@Injectable()
export class SriLankanMobilePipe implements PipeTransform<string> {
  transform(value: string, metadata: ArgumentMetadata): string {
    if (!value) {
      throw new BadRequestException('Phone no is required');
    }

    const cleaned = value.replace(/\D/g, ''); // remove non-digits

    if (!/^7[0-9]{8}$/.test(cleaned)) {
      throw new BadRequestException(
        'Invalid Sri Lankan mobile number. Must be 9 digits starting with 7 (e.g., 77xxxxxxx)',
      );
    }

    return '94' + cleaned; // store as +94 international format
  }
}