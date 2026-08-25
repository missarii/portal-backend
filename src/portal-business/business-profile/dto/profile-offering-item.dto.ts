import { ApiProperty } from '@nestjs/swagger';
import { BusinessOfferingKind } from '@prisma/client';

export class ProfileOfferingItemDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  code: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  iconKey: string;

  @ApiProperty({ enum: BusinessOfferingKind })
  kind: BusinessOfferingKind;

  static fromPrisma(row: {
    id: string;
    code: string;
    name: string;
    iconKey: string;
    kind: BusinessOfferingKind;
  }): ProfileOfferingItemDto {
    const dto = new ProfileOfferingItemDto();
    dto.id = row.id;
    dto.code = row.code;
    dto.name = row.name;
    dto.iconKey = row.iconKey;
    dto.kind = row.kind;
    return dto;
  }
}
