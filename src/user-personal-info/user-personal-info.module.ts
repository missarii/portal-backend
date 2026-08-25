import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { UserProfileController } from './controllers/user-personal-info.controller';
import { UserProfileService } from './services/user-personal-info.service';
import { WhatsappService } from './services/whatsapp.service';
import { EmailService } from './services/email.service';
import { EmailVerificationService } from './services/email-verification.service';
import { EmailChangeService } from './services/email-change.service';
import { MobileChangeService } from './services/mobile-change.service';
import { WhatsappChangeService } from './services/whatsapp-change.service';
import { ProfilePictureService } from './services/profile-picture.service';
import { OtpService } from '../auth/services/otp.service';
import { SmsService } from '../auth/services/sms.service';
import { PasswordService } from '../auth/services/password.service';

@Module({
  imports: [PrismaModule, AuthModule, ConfigModule],
  controllers: [UserProfileController],
  providers: [UserProfileService, WhatsappService, EmailService, EmailVerificationService, EmailChangeService, MobileChangeService, WhatsappChangeService, ProfilePictureService, OtpService, SmsService, PasswordService],
  exports: [
    UserProfileService,
    WhatsappService,
    EmailService,
    EmailVerificationService,
  ],
})
export class UserProfileModule { }