import { ApiProperty } from '@nestjs/swagger';

export class SendContactOtpResponseDto {
  @ApiProperty()
  message: string;

  @ApiProperty({
    example: '771234567',
    description: 'Normalized local mobile number the OTP was sent to',
  })
  identifier: string;

  @ApiProperty()
  expiresAt: Date;

  @ApiProperty()
  alreadySent: boolean;

  @ApiProperty({ description: 'Seconds until another OTP can be requested' })
  resendCooldown: number;
}
