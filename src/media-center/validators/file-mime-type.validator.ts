import { FileValidator } from '@nestjs/common';

export class FileMimeTypeValidator extends FileValidator {
  private allowedMimeTypes: string[];

  constructor(allowedMimeTypes: string[]) {
    super({});
    this.allowedMimeTypes = allowedMimeTypes;
  }

  isValid(file?: Express.Multer.File): boolean {
    if (!file) {
      return false;
    }

    return this.allowedMimeTypes.includes(file.mimetype);
  }

  buildErrorMessage(): string {
    return `File type not supported. Allowed types: ${this.allowedMimeTypes.join(', ')}`;
  }
}
