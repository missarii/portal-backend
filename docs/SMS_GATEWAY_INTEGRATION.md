# SMS Gateway Integration Guide

## Overview

This project uses **QuickSend.lk** as the SMS gateway provider for sending OTP codes and notifications in Sri Lanka.

## Current Provider: QuickSend.lk

### Configuration

Add to `.env`:

```env
# SMS Gateway (QuickSend.lk)
SMS_PROVIDER=QuickSend
SMS_API_URL=https://quicksend.lk/Client/api.php?FUN=SEND_SINGLE
SMS_API_EMAIL=your-registered-email@example.com
SMS_API_KEY=your-api-key
SMS_SENDER_ID=Portal
```

### Authentication

QuickSend.lk uses **Basic Auth**:

- **Username**: Your registered email address
- **Password**: Your API key from QuickSend platform

### API Endpoints

| Function            | URL                                                           |
| ------------------- | ------------------------------------------------------------- |
| Send Single SMS     | `https://quicksend.lk/Client/api.php?FUN=SEND_SINGLE`         |
| Send Bulk Same      | `https://quicksend.lk/Client/api.php?FUN=SEND_BULK_SAME`      |
| Send Bulk Different | `https://quicksend.lk/Client/api.php?FUN=SEND_BULK_DIFFERENT` |
| Check Balance       | `https://quicksend.lk/Client/api.php?FUN=CHECK_BALANCE`       |

### Request Format (Single SMS)

```json
{
  "senderID": "Portal",
  "to": "0771234567",
  "msg": "Your verification code is: 123456"
}
```

### Phone Number Format

- Use local format: `0xxxxxxxxx` (e.g., `0771234567`)
- The system stores 9-digit numbers (e.g., `771234567`) and prepends `0` when sending

### SMS Service Methods

| Method                     | Description                       |
| -------------------------- | --------------------------------- |
| `sendSms(mobile, message)` | Send a single SMS                 |
| `sendOtp(mobile, code)`    | Send OTP with predefined template |
| `checkBalance()`           | Check SMS credits balance         |
| `testConnection()`         | Test API connectivity             |
| `getServiceInfo()`         | Get service configuration status  |

### Environment behavior

Application behavior is selected through `NODE_ENV`:

| Value | SMS behavior |
| --- | --- |
| `development` | Local development; missing credentials may use a safe development fallback |
| `staging` | Deployed staging; configure gateway credentials and send test messages only to approved numbers |
| `production` | Live environment; gateway credentials are required and OTP codes must never be logged |

Use the shared helpers from `src/common/config/app-environment.ts` rather than comparing `process.env.NODE_ENV` directly.

When `SMS_API_EMAIL` or `SMS_API_KEY` is not configured, the current SMS service logs the attempted message instead of sending it:

```
[DEV MODE] SMS would be sent to 0771234567: Your verification code is: 123456
```

---

## Alternative SMS Providers

### 1. Twilio

- **Website**: https://www.twilio.com
- **Best for**: International reach
- **Pricing**: $0.0079 per SMS (Sri Lanka)

#### Install

```bash
npm install twilio
npm install --save-dev @types/twilio
```

### Step 2: Add Environment Variables

Add to `.env`:

```env
TWILIO_ACCOUNT_SID=your_account_sid
TWILIO_AUTH_TOKEN=your_auth_token
TWILIO_PHONE_NUMBER=+1234567890
```

### Step 3: Create SMS Service

Create `src/auth/services/sms.service.ts`:

```typescript
import { Injectable } from '@nestjs/common';
import * as twilio from 'twilio';

@Injectable()
export class SmsService {
  private client: twilio.Twilio;

  constructor() {
    this.client = twilio(
      process.env.TWILIO_ACCOUNT_SID,
      process.env.TWILIO_AUTH_TOKEN,
    );
  }

  /**
   * Send SMS to Sri Lankan mobile number
   * @param mobile - 9-digit mobile number (e.g., 771234567)
   * @param message - SMS message content
   */
  async sendSms(mobile: string, message: string): Promise<void> {
    try {
      // Convert Sri Lankan mobile to international format
      const internationalNumber = `+94${mobile}`;

      await this.client.messages.create({
        body: message,
        from: process.env.TWILIO_PHONE_NUMBER,
        to: internationalNumber,
      });

      console.log(`SMS sent successfully to ${internationalNumber}`);
    } catch (error) {
      console.error('Failed to send SMS:', error);
      throw new Error('Failed to send SMS');
    }
  }

  /**
   * Send OTP via SMS
   */
  async sendOtp(mobile: string, code: string): Promise<void> {
    const message = `Your verification code is: ${code}. Valid for 5 minutes. Do not share this code with anyone.`;
    await this.sendSms(mobile, message);
  }
}
```

### Step 4: Update OTP Service

Modify `src/auth/services/otp.service.ts`:

```typescript
import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { SmsService } from './sms.service'; // Add this import
import { isDevelopment } from '../../common/config/app-environment';

@Injectable()
export class OtpService {
  // ... existing code ...

  constructor(
    private prisma: PrismaService,
    private smsService: SmsService, // Add this
  ) {}

  async createOtp(mobile: string): Promise<{ code: string; expiresAt: Date }> {
    // ... existing validation code ...

    const code = this.generateOtpCode();
    const expiresAt = new Date(Date.now() + this.OTP_EXPIRES_IN_SECONDS * 1000);

    await this.prisma.otp.create({
      data: {
        mobile,
        code,
        expiresAt,
      },
    });

    // Replace console.log with actual SMS sending
    if (isDevelopment()) {
      // Local development only
      console.log(`OTP for ${mobile}: ${code} (expires at ${expiresAt})`);
    } else {
      // Staging and production use the configured gateway
      await this.smsService.sendOtp(mobile, code);
    }

    return { code, expiresAt };
  }
}
```

### Step 5: Update Auth Module

Add SmsService to `src/auth/auth.module.ts`:

```typescript
import { SmsService } from './services/sms.service';

@Module({
  // ... existing imports ...
  providers: [
    AuthService,
    OtpService,
    PasswordService,
    UserIdGeneratorService,
    JwtStrategy,
    SmsService, // Add this
  ],
  // ... rest of module ...
})
export class AuthModule {}
```

## Implementation Example: Dialog Ideamart

### Step 1: Install Axios

```bash
npm install axios
```

### Step 2: Add Environment Variables

```env
IDEAMART_APP_ID=your_app_id
IDEAMART_PASSWORD=your_password
```

### Step 3: Create SMS Service

```typescript
import { Injectable } from '@nestjs/common';
import axios from 'axios';

@Injectable()
export class SmsService {
  private readonly apiUrl = 'https://api.ideamart.io/sms/send';

  async sendSms(mobile: string, message: string): Promise<void> {
    try {
      const response = await axios.post(this.apiUrl, {
        applicationId: process.env.IDEAMART_APP_ID,
        password: process.env.IDEAMART_PASSWORD,
        destinationAddresses: [`94${mobile}`],
        message: message,
      });

      if (response.data.statusCode !== '200') {
        throw new Error('SMS sending failed');
      }

      console.log(`SMS sent successfully to 94${mobile}`);
    } catch (error) {
      console.error('Failed to send SMS:', error);
      throw new Error('Failed to send SMS');
    }
  }

  async sendOtp(mobile: string, code: string): Promise<void> {
    const message = `Your verification code is: ${code}. Valid for 5 minutes.`;
    await this.sendSms(mobile, message);
  }
}
```

## Implementation Example: AWS SNS

### Step 1: Install AWS SDK

```bash
npm install @aws-sdk/client-sns
```

### Step 2: Add Environment Variables

```env
AWS_REGION=ap-south-1
AWS_ACCESS_KEY_ID=your_access_key
AWS_SECRET_ACCESS_KEY=your_secret_key
```

### Step 3: Create SMS Service

```typescript
import { Injectable } from '@nestjs/common';
import { SNSClient, PublishCommand } from '@aws-sdk/client-sns';

@Injectable()
export class SmsService {
  private snsClient: SNSClient;

  constructor() {
    this.snsClient = new SNSClient({
      region: process.env.AWS_REGION,
      credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID,
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
      },
    });
  }

  async sendSms(mobile: string, message: string): Promise<void> {
    try {
      const command = new PublishCommand({
        PhoneNumber: `+94${mobile}`,
        Message: message,
        MessageAttributes: {
          'AWS.SNS.SMS.SMSType': {
            DataType: 'String',
            StringValue: 'Transactional',
          },
        },
      });

      await this.snsClient.send(command);
      console.log(`SMS sent successfully to +94${mobile}`);
    } catch (error) {
      console.error('Failed to send SMS:', error);
      throw new Error('Failed to send SMS');
    }
  }

  async sendOtp(mobile: string, code: string): Promise<void> {
    const message = `Your verification code is: ${code}. Valid for 5 minutes.`;
    await this.sendSms(mobile, message);
  }
}
```

## Testing SMS Integration

### Development Testing

Keep console logging for development:

```typescript
import { isDevelopment } from '../common/config/app-environment';

if (isDevelopment()) {
  console.log(`[DEV] OTP for ${mobile}: ${code}`);
} else {
  await this.smsService.sendOtp(mobile, code);
}
```

### Staging Testing

Set `NODE_ENV=staging`, configure the SMS gateway, and use an approved test phone number:

```typescript
import { isStaging } from '../common/config/app-environment';

const testNumber = process.env.TEST_PHONE_NUMBER || '771234567';
if (isStaging()) {
  await this.smsService.sendOtp(testNumber, code);
}
```

## Error Handling

Add proper error handling:

```typescript
import { isDevelopment } from '../common/config/app-environment';

async createOtp(mobile: string): Promise<{ code: string; expiresAt: Date }> {
  // ... existing code ...

  try {
    if (isDevelopment()) {
      console.log(`OTP for ${mobile}: ${code}`);
    } else {
      await this.smsService.sendOtp(mobile, code);
    }
  } catch (error) {
    // Log error but don't fail the request
    console.error('SMS sending failed:', error);

    // Optionally: Delete the OTP if SMS fails
    await this.prisma.otp.delete({ where: { id: otp.id } });

    throw new BadRequestException(
      'Failed to send OTP. Please try again later.',
    );
  }

  return { code, expiresAt };
}
```

## Rate Limiting

Add rate limiting to prevent SMS abuse:

```bash
npm install @nestjs/throttler
```

Update `app.module.ts`:

```typescript
import { ThrottlerModule } from '@nestjs/throttler';

@Module({
  imports: [
    ThrottlerModule.forRoot([{
      ttl: 60000, // 1 minute
      limit: 3,   // 3 requests per minute
    }]),
    // ... other imports
  ],
})
```

Add to controller:

```typescript
import { Throttle } from '@nestjs/throttler';

@Controller('auth')
export class AuthController {
  @Post('signup/mobile')
  @Throttle({ default: { limit: 3, ttl: 60000 } })
  async initiateSignup(@Body() dto: SignupMobileDto) {
    // ...
  }
}
```

## Cost Optimization

### 1. Cache OTP Requests

Prevent duplicate SMS for same mobile within cooldown period (already implemented).

### 2. Use SMS Templates

Pre-approved templates are often cheaper:

```typescript
const message = process.env.OTP_SMS_TEMPLATE.replace('{code}', code).replace(
  '{expiry}',
  '5 minutes',
);
```

### 3. Monitor Usage

Log all SMS sends for billing tracking:

```typescript
await this.prisma.smsLog.create({
  data: {
    mobile,
    type: 'OTP',
    status: 'sent',
    cost: 0.0079, // Track cost
  },
});
```

## Security Best Practices

1. **Never log OTP codes in production**
2. **Use HTTPS for all API calls**
3. **Validate phone numbers before sending**
4. **Implement rate limiting**
5. **Monitor for unusual patterns**
6. **Use transactional SMS type**
7. **Keep credentials in environment variables**
8. **Rotate API keys regularly**

## Checklist for Production

- [ ] `NODE_ENV=production`
- [ ] SMS provider account created
- [ ] API credentials obtained
- [ ] Environment variables configured
- [ ] SMS service implemented
- [ ] Error handling added
- [ ] Rate limiting enabled
- [ ] Cost monitoring setup
- [ ] Test with real phone numbers
- [ ] Remove console.log statements
- [ ] Document SMS provider details

## Support

For provider-specific issues:

- **Twilio**: https://support.twilio.com
- **Dialog Ideamart**: https://www.ideamart.io/support
- **AWS SNS**: https://aws.amazon.com/support
