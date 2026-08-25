import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { UserAccountSecurityController } from './controllers/user-account-security.controller';
import { ChangePasswordService } from './services/change-password.service';
import { OtpService } from '../auth/services/otp.service';
import { PasswordService } from '../auth/services/password.service';
import { SmsService } from '../auth/services/sms.service';
import { EmailService } from '../user-personal-info/services/email.service';
import { EmailVerificationService } from '../user-personal-info/services/email-verification.service';

@Module({
    imports: [PrismaModule, AuthModule],
    controllers: [UserAccountSecurityController],
    providers: [
        ChangePasswordService,
        OtpService,
        PasswordService,
        SmsService,
        EmailService,
        EmailVerificationService,
    ],
    exports: [ChangePasswordService],
})
export class UserAccountSecurityModule { }
