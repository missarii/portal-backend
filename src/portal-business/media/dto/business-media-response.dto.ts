import { ApiProperty } from '@nestjs/swagger';
import { BusinessMediaKind } from './upload-business-media.dto';

export class BusinessMediaUploadResponseDto {
  @ApiProperty()
  url: string;

  @ApiProperty({ enum: BusinessMediaKind })
  kind: BusinessMediaKind;

  static create(
    url: string,
    kind: BusinessMediaKind,
  ): BusinessMediaUploadResponseDto {
    const dto = new BusinessMediaUploadResponseDto();
    dto.url = url;
    dto.kind = kind;
    return dto;
  }
}
