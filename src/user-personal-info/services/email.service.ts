import { Injectable, Logger } from '@nestjs/common';
import * as nodemailer from 'nodemailer';
import { Transporter } from 'nodemailer';
import { getAppEnvironment } from '../../common/config/app-environment';

/**
 * Email Service for ZeptoMail SMTP integration
 * Handles email sending with proper templates and error handling
 */
@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private transporter: Transporter;

  constructor() {
    this.transporter = nodemailer.createTransport({
      host: process.env.ZEPTOMAIL_SMTP_HOST || 'smtp.zeptomail.com',
      port: parseInt(process.env.ZEPTOMAIL_SMTP_PORT || '587', 10),
      secure: false, // true for 465, false for 587 (STARTTLS)
      auth: {
        user: process.env.ZEPTOMAIL_SMTP_USER,
        pass: process.env.ZEPTOMAIL_SMTP_PASS,
      },
    });

    if (!process.env.ZEPTOMAIL_SMTP_USER || !process.env.ZEPTOMAIL_SMTP_PASS) {
      this.logger.warn(
        'ZeptoMail SMTP credentials not configured. Email sending will be disabled.',
      );
    }
  }

  /**
   * Send OTP email with professional template
   * @param email - Recipient email address
   * @param code - 6-digit OTP code
   * @returns Promise<boolean> - true if sent successfully
   */
  async sendOtpEmail(email: string, code: string): Promise<boolean> {
    try {
      // Skip email in development if no credentials
      if (
        !process.env.ZEPTOMAIL_SMTP_USER ||
        !process.env.ZEPTOMAIL_SMTP_PASS
      ) {
        this.logger.log(
          `[DEV MODE] Email would be sent to ${email}: OTP ${code}`,
        );
        console.log(`[DEV MODE] Email OTP for ${email}: ${code}`);
        return true;
      }

      const mailOptions = {
        from:
          process.env.MAIL_FROM ||
          'Portal Verification <verification@portal.lk>',
        to: email,
        subject: `Your Portal verification code is: ${code}`,
        html: this.getOtpEmailTemplate(code),
        text: `Your verification code is: ${code}. This code will expire in 5 minutes. Do not share this code with anyone.`,
      };

      this.logger.log(`Sending OTP email to ${email} via ZeptoMail`);

      const info = await this.transporter.sendMail(mailOptions);

      if (info.accepted && info.accepted.length > 0) {
        this.logger.log(`Email sent successfully to ${email}`);
        return true;
      } else {
        this.logger.error(`Email failed to send to ${email}`);
        return false;
      }
    } catch (error) {
      this.logger.error(`Failed to send email to ${email}:`, error.message);

      // Fallback: log OTP to console for development
      console.log(`[ERROR FALLBACK] Email OTP for ${email}: ${code}`);

      return false;
    }
  }

  /**
   * Get professional HTML email template for OTP
   * @param code - 6-digit OTP code
   * @returns HTML template string
   */
  private getOtpEmailTemplate(code: string): string {
    return `
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="initial-scale=1, width=device-width">
    <meta name="color-scheme" content="light dark">
    <meta name="supported-color-schemes" content="light dark">
    <style>
        :root {
            color-scheme: light dark;
            supported-color-schemes: light dark;
        }
        body {
            margin: 0;
            padding: 0;
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
            background-color: transparent !important;
        }
        .email-wrapper {
            background-color: transparent !important;
            padding: 0;
        }
        .email-template {
            width: 100%;
            max-width: 600px;
            margin: 0 auto;
            background-color: transparent !important;
            padding: 0;
            border-radius: 12px;
            border: 0.5px solid #e2e8f0;
            box-shadow: 0px 1px 2px rgba(0, 0, 0, 0.05);
            overflow: hidden;
        }
        .header {
            background-color: #6b53ff;
            padding: 16px;
            text-align: center;
            border-radius: 12px 12px 0 0;
        }
        .header img {
            max-width: 160px;
        }
        .portal-logo-icon {
            width: 171px;
            max-height: 100%;
            object-fit: cover;
            display: block;
        }
        .content-wrapper {
            padding: 24px 24px 0px 24px;
        }
        .title {
            margin: 0 0 24px 0;
            font-size: 30px;
            letter-spacing: -0.01em;
            line-height: 105%;
            color: #0b121f;
            font-weight: bold;
        }
        .text {
            margin: 0 0 16px 0;
            font-size: 18px;
            letter-spacing: 0.01em;
            line-height: 135%;
            color: #4b5563;
        }
        .otp-container {
            text-align: center;
            margin: 36px 0;
        }
        .otp-box {
            display: inline-block;
            background-color: #f5f5f5;
            border-radius: 12px;
            padding: 16px 24px;
        }
        .otp-code {
            font-size: 30px;
            font-weight: 600;
            letter-spacing: 16px;
            color: #0b121f;
            margin: 0;
            padding-left: 16px;
        }
        .link {
            color: #6b53ff;
            text-decoration: none;
        }
        .signature {
            margin-top: 24px;
        }
        .signature-text {
            margin: 0 0 6px 0;
            font-size: 18px;
            letter-spacing: 0.02em;
            line-height: 130%;
            color: #4b5563;
        }
        .signature-name {
            margin: 0;
            font-size: 18px;
            letter-spacing: 0.02em;
            line-height: 130%;
            color: #0b121f;
            font-weight: 500;
        }
        .footer {
            text-align: center;
            padding: 16px 24px 24px 24px;
            margin-top: 0;
        }
        .divider {
            height: 1px;
            background-color: #e2e8f0;
            margin: 0 0 28px 0;
        }
        .app-title {
            font-size: 14px;
            font-weight: 400;
            color: #0b121f;
            margin-bottom: 16px;
        }
        .app-links {
            text-align: center;
            margin: 20px 0;
            white-space: nowrap;
        }
        .app-links a {
            display: inline-block;
            text-decoration: none;
            margin: 0 8px;
        }
        .app-links img {
            max-height: 40px;
            width: auto;
            max-width: 42vw;
            vertical-align: middle;
        }
        .footer-title {
            margin: 24px 0 16px 0;
            font-size: 14px;
            font-weight: 600;
            letter-spacing: 0.02em;
            line-height: 130%;
            text-transform: capitalize;
            color: #0b121f;
        }
        .social-links {
            text-align: center;
            margin: 20px 0;
        }
        .social-links a {
            text-decoration: none;
            margin: 0 5px;
            display: inline-block;
        }
        .social-links img {
            width: 24px;
            height: 24px;
            vertical-align: middle;
            transition: opacity 0.2s;
        }
        .social-links img:hover {
            opacity: 0.7;
        }
        .copyright {
            margin: 0;
            font-size: 14px;
            letter-spacing: 0.02em;
            line-height: 130%;
            text-transform: capitalize;
            color: #4b5563;
            background-color: #f5f5f5;
            width: 100%;
            padding: 10px 0;
            text-align: center;
            border-top: 1px solid #e2e8f0;
        }

        /* Dark mode styles */
        @media (prefers-color-scheme: dark) {
            .email-template {
                border-color: #3a3a3c !important;
            }
            .title {
                color: #ffffff !important;
            }
            .text {
                color: #b4b4b8 !important;
            }
            .otp-box {
                background-color: #2c2c2e !important;
            }
            .otp-code {
                color: #ffffff !important;
            }
            .link {
                color: #8b7cff !important;
            }
            .signature-text {
                color: #b4b4b8 !important;
            }
            .signature-name {
                color: #ffffff !important;
            }
            .divider {
                background-color: #3a3a3c !important;
            }
            .app-title {
                color: #ffffff !important;
            }
            .footer-title {
                color: #ffffff !important;
            }
            .copyright {
                color: #b4b4b8 !important;
                background-color: #2c2c2e !important;
                border-top-color: #3a3a3c !important;
            }
        }
    </style>
</head>
<body>
    <div class="email-wrapper">
        <div class="email-template">
            <!-- Header -->
            <div class="header">
                <img src="https://media.portal.lk/General/Public/Portal%20Logo%20White%20PNG.png" alt="Portal Logo" style="filter: none; max-width: 160px;">
            </div>

            <!-- Content -->
            <div class="content-wrapper">
                <h1 class="title">Portal Verification Code</h1>

                <p class="text">Hello,</p>

                <p class="text">Use this code to verify:</p>

                <!-- OTP Box -->
                <div class="otp-container">
                    <div class="otp-box">
                        <p class="otp-code">${code}</p>
                    </div>
                </div>

                <p class="text">This code expires in 5 minutes. Do not share it with anyone.</p>

                <p class="text">
                    If you did not request this verification code, you can ignore this email. Always check that the sender is <a href="https://portal.lk" class="link">Portal.lk</a>. For any questions or concerns, please contact <a href="mailto:help@portal.lk" class="link">Help Center</a>.
                </p>

                <div class="signature">
                    <p class="signature-text">Thank you,</p>
                    <p class="signature-name">Team Portal</p>
                </div>
            </div>

            <!-- Footer -->
            <div class="footer">
                <div class="divider"></div>

                <p class="app-title">Step Into Portal, Download the App</p>
                <div class="app-links">
                    <a href="https://www.facebook.com/Portaldotlk" target="_blank">
                        <img src="https://media.portal.lk/General/Public/App%20Store.png" alt="App Store">
                    </a>
                    <a href="https://play.google.com/store/apps/details?id=lk.portal.app" target="_blank">
                        <img src="https://media.portal.lk/General/Public/Play%20Store.png" alt="Play Store">
                    </a>
                </div>

                <p class="footer-title">Follow Portal's Journey</p>
                <div class="social-links">
                    <a href="https://www.facebook.com/Portaldotlk" target="_blank">
                        <img src="https://media.portal.lk/General/Public/facebook-02.png" alt="Facebook">
                    </a>
                    <a href="https://www.instagram.com/portaldotlk/" target="_blank">
                        <img src="https://media.portal.lk/General/Public/instagram.png" alt="Instagram">
                    </a>
                    <a href="https://x.com/Portaldotlk" target="_blank">
                        <img src="https://media.portal.lk/General/Public/new-twitter.png" alt="X (Twitter)">
                    </a>
                    <a href="https://www.tiktok.com/@portaldotlk" target="_blank">
                        <img src="https://media.portal.lk/General/Public/tiktok.png" alt="TikTok">
                    </a>
                    <a href="https://www.youtube.com/@Portaldotlk" target="_blank">
                        <img src="https://media.portal.lk/General/Public/youtube.png" alt="YouTube">
                    </a>
                    <a href="https://www.linkedin.com/company/portaldotlk/" target="_blank">
                        <img src="https://media.portal.lk/General/Public/linkedin-01.png" alt="LinkedIn">
                    </a>
                </div>
            </div>

            <div class="copyright">Copyright Â© 2026 Portal. All Rights Reserved</div>
        </div>
    </div>
</body>
</html>
    `;
  }

  /**
   * Test email connectivity
   * @returns Promise<boolean>
   */
  async testConnection(): Promise<boolean> {
    if (!process.env.ZEPTOMAIL_SMTP_USER || !process.env.ZEPTOMAIL_SMTP_PASS) {
      this.logger.warn(
        'Cannot test email connection: ZeptoMail credentials not configured',
      );
      return false;
    }

    try {
      await this.transporter.verify();
      this.logger.log('Email service connection test successful');
      return true;
    } catch (error) {
      this.logger.error('Email service connection test failed:', error.message);
      return false;
    }
  }

  /**
   * Get email service status and configuration
   */
  getServiceInfo() {
    return {
      provider: 'ZeptoMail',
      host: process.env.ZEPTOMAIL_SMTP_HOST,
      port: process.env.ZEPTOMAIL_SMTP_PORT,
      from: process.env.MAIL_FROM,
      configured: !!(
        process.env.ZEPTOMAIL_SMTP_USER && process.env.ZEPTOMAIL_SMTP_PASS
      ),
      environment: getAppEnvironment(),
    };
  }
}
