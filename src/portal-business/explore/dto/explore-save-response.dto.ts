import { ApiProperty } from '@nestjs/swagger';

export class ExploreSaveResponseDto {
  @ApiProperty()
  saved: boolean;

  static of(saved: boolean): ExploreSaveResponseDto {
    const dto = new ExploreSaveResponseDto();
    dto.saved = saved;
    return dto;
  }
}
