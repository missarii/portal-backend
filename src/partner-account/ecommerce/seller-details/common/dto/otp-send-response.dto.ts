export class OtpSendResponseDto {
    message: string;
    expiresAt: Date;
    resendCooldown: number;
}
