import {
  ArgumentMetadata,
  BadRequestException,
  Injectable,
  PipeTransform,
} from '@nestjs/common';

@Injectable()
export class PasswordComplexityPipe implements PipeTransform<string> {
  transform(value: string): string {
    if (!value || value.length < 8) {
      throw new BadRequestException('Password must be at least 8 characters');
    }

    const hasUppercase = /[A-Z]/.test(value);
    const hasLowercase = /[a-z]/.test(value);
    const hasNumber = /\d/.test(value);
    const hasSpecial = /[@#&*]/.test(value);

    if (!(hasUppercase && hasLowercase && hasNumber && hasSpecial)) {
      throw new BadRequestException(
        'Password must contain at least 1 uppercase, 1 lowercase, 1 number, and 1 special character (@#&*)',
      );
    }

    return value;
  }
}