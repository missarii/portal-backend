import { Injectable, Logger } from '@nestjs/common';
import * as nodemailer from 'nodemailer';
import { Transporter } from 'nodemailer';
import { getAppEnvironment } from '../../../common/config/app-environment';

/**
 * Email Sender Service for Seller/Partner authentication
 * Handles email sending via ZeptoMail SMTP with professional templates
 * 
 * This is a separate service from the buyer email service to allow:
 * - Different email templates for sellers
 * - Seller-specific branding
 * - Separate logging and monitoring
 * - Future: Different email providers if needed
 */
@Injectable()
export class SellerEmailSenderService {
    private readonly logger = new Logger(SellerEmailSenderService.name);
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
            this.logger.warn('ZeptoMail SMTP credentials not configured. Seller email sending will be disabled.');
        }
    }

    /**
     * Send OTP email with seller-specific template
     * @param email - Recipient email address
     * @param code - 6-digit OTP code
     * @returns Promise<boolean> - true if sent successfully
     */
    async sendOtpEmail(email: string, code: string): Promise<boolean> {
        try {
            // Skip email in development if no credentials
            if (!process.env.ZEPTOMAIL_SMTP_USER || !process.env.ZEPTOMAIL_SMTP_PASS) {
                this.logger.log(`[DEV MODE] Seller Email would be sent to ${email}: OTP ${code}`);
                console.log(`[DEV MODE] Seller Email OTP for ${email}: ${code}`);
                return true;
            }

            const mailOptions = {
                from: process.env.MAIL_FROM || 'Portal Partners <partners@portal.lk>',
                to: email,
                subject: `Your Portal verification code is: ${code}`,
                html: this.getOtpEmailTemplate(code),
                text: `Your Portal verification code is: ${code}. This code will expire in 5 minutes. Do not share this code with anyone.`,
            };

            this.logger.log(`Sending Seller OTP email to ${email} via ZeptoMail`);

            const info = await this.transporter.sendMail(mailOptions);

            if (info.accepted && info.accepted.length > 0) {
                this.logger.log(`Seller email sent successfully to ${email}`);
                return true;
            } else {
                this.logger.error(`Seller email failed to send to ${email}`);
                return false;
            }
        } catch (error) {
            this.logger.error(`Failed to send Seller email to ${email}:`, error.message);

            // Fallback: log OTP to console for development
            console.log(`[ERROR FALLBACK] Seller Email OTP for ${email}: ${code}`);

            return false;
        }
    }

    /**
     * Send welcome email after successful seller registration
     * @param email - Seller email address
     * @param partnerId - The partner ID assigned
     * @returns Promise<boolean>
     */
    async sendWelcomeEmail(email: string, partnerId: string): Promise<boolean> {
        try {
            if (!process.env.ZEPTOMAIL_SMTP_USER || !process.env.ZEPTOMAIL_SMTP_PASS) {
                this.logger.log(`[DEV MODE] Seller Welcome Email would be sent to ${email}`);
                return true;
            }

            const mailOptions = {
                from: process.env.MAIL_FROM || 'Portal Partners <partners@portal.lk>',
                to: email,
                subject: 'Welcome to Portal Partners!',
                html: this.getWelcomeEmailTemplate(partnerId),
                text: `Welcome to Portal Partners! Your Partner ID is: ${partnerId}. Complete your business profile to start selling.`,
            };

            const info = await this.transporter.sendMail(mailOptions);

            return info.accepted && info.accepted.length > 0;
        } catch (error) {
            this.logger.error(`Failed to send Seller welcome email to ${email}:`, error.message);
            return false;
        }
    }

    /**
     * Send password change notification email
     * @param email - Seller email address
     * @returns Promise<boolean>
     */
    async sendPasswordChangeNotification(email: string): Promise<boolean> {
        try {
            if (!process.env.ZEPTOMAIL_SMTP_USER || !process.env.ZEPTOMAIL_SMTP_PASS) {
                this.logger.log(`[DEV MODE] Seller Password Change Email would be sent to ${email}`);
                return true;
            }

            const mailOptions = {
                from: process.env.MAIL_FROM || 'Portal Partners <partners@portal.lk>',
                to: email,
                subject: 'Password Changed - Portal Partners',
                html: this.getPasswordChangeEmailTemplate(),
                text: `Your Portal Partners password was successfully changed. If you did not make this change, contact support immediately.`,
            };

            const info = await this.transporter.sendMail(mailOptions);

            return info.accepted && info.accepted.length > 0;
        } catch (error) {
            this.logger.error(`Failed to send password change email to ${email}:`, error.message);
            return false;
        }
    }

    /**
     * Get professional HTML email template for OTP (Seller-specific branding)
     */
    private getOtpEmailTemplate(code: string): string {
        // Split code into individual digits
        const digits = code.split('');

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

            <div class="copyright">Copyright © 2026 Portal. All Rights Reserved</div>
        </div>
    </div>
</body>
</html>
        `;
    }

    /**
     * Get welcome email template for new sellers
     */
    private getWelcomeEmailTemplate(partnerId: string): string {
        return `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Welcome to Portal Partners</title>
    <style>
        body {
            margin: 0;
            padding: 0;
            font-family: 'Helvetica', 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
            background-color: #ffffff;
        }
        .email-container {
            max-width: 600px;
            margin: 0 auto;
            background-color: #ffffff;
        }
        .header {
            background: linear-gradient(135deg, #1e3a5f 0%, #2c5282 100%);
            padding: 40px 20px;
            text-align: center;
        }
        .header h1 {
            color: #ffffff;
            margin: 0;
            font-size: 28px;
        }
        .content {
            padding: 40px 30px;
        }
        .partner-id-box {
            background-color: #e8f4f8;
            border: 2px solid #1e3a5f;
            border-radius: 8px;
            padding: 20px;
            text-align: center;
            margin: 20px 0;
        }
        .partner-id {
            font-size: 24px;
            font-weight: bold;
            color: #1e3a5f;
            font-family: 'Courier New', monospace;
        }
        .footer {
            background-color: #1e3a5f;
            padding: 30px;
            text-align: center;
        }
        .footer p {
            color: #a0c4e8;
            font-size: 14px;
            margin: 5px 0;
        }
    </style>
</head>
<body>
    <div class="email-container">
        <div class="header">
            <h1>🎉 Welcome to Portal Partners!</h1>
        </div>
        
        <div class="content">
            <h2>Congratulations!</h2>
            <p>Your seller account has been created successfully. Here's your unique Partner ID:</p>
            
            <div class="partner-id-box">
                <div class="partner-id">${partnerId}</div>
                <p style="color: #666; margin-top: 10px;">Keep this ID safe for future reference</p>
            </div>
            
            <h3>Next Steps:</h3>
            <ol>
                <li>Complete your business profile</li>
                <li>Add your business documents</li>
                <li>Set up your bank account details</li>
                <li>Start listing your products</li>
            </ol>
            
            <p>Our team will review your business details and you'll be notified once your account is fully activated.</p>
            
            <p style="margin-top: 30px;">
                Best regards,<br>
                <strong>Portal Partners Team</strong>
            </p>
        </div>
        
        <div class="footer">
            <p>© 2025 Portal Partners. All rights reserved.</p>
        </div>
    </div>
</body>
</html>
        `;
    }

    /**
     * Get password change notification email template
     */
    private getPasswordChangeEmailTemplate(): string {
        return `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Password Changed</title>
    <style>
        body {
            margin: 0;
            padding: 0;
            font-family: 'Helvetica', 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
            background-color: #ffffff;
        }
        .email-container {
            max-width: 600px;
            margin: 0 auto;
            background-color: #ffffff;
        }
        .header {
            background: linear-gradient(135deg, #1e3a5f 0%, #2c5282 100%);
            padding: 40px 20px;
            text-align: center;
        }
        .header h1 {
            color: #ffffff;
            margin: 0;
        }
        .content {
            padding: 40px 30px;
        }
        .warning-box {
            background-color: #fff3cd;
            border-left: 4px solid #ffc107;
            padding: 15px;
            margin: 20px 0;
            border-radius: 4px;
        }
        .footer {
            background-color: #1e3a5f;
            padding: 30px;
            text-align: center;
        }
        .footer p {
            color: #a0c4e8;
            font-size: 14px;
        }
    </style>
</head>
<body>
    <div class="email-container">
        <div class="header">
            <h1>🔐 Password Changed</h1>
        </div>
        
        <div class="content">
            <h2>Your password was changed successfully</h2>
            <p>This is to confirm that your Portal Partners account password was changed on ${new Date().toLocaleString()}.</p>
            
            <div class="warning-box">
                <p><strong>⚠️ Didn't make this change?</strong></p>
                <p>If you did not change your password, your account may be compromised. Please contact our support team immediately.</p>
            </div>
            
            <p style="margin-top: 30px;">
                Best regards,<br>
                <strong>Portal Partners Team</strong>
            </p>
        </div>
        
        <div class="footer">
            <p>© 2025 Portal Partners. All rights reserved.</p>
        </div>
    </div>
</body>
</html>
        `;
    }

    /**
     * Test email connectivity
     */
    async testConnection(): Promise<boolean> {
        if (!process.env.ZEPTOMAIL_SMTP_USER || !process.env.ZEPTOMAIL_SMTP_PASS) {
            this.logger.warn('Cannot test Seller email connection: ZeptoMail credentials not configured');
            return false;
        }

        try {
            await this.transporter.verify();
            this.logger.log('Seller email service connection test successful');
            return true;
        } catch (error) {
            this.logger.error('Seller email service connection test failed:', error.message);
            return false;
        }
    }

    /**
     * Send seller registration rejection email with reason details
     * @param email - Seller email address
     * @param rejectionDetails - Details of rejected components and reasons
     * @returns Promise<boolean>
     */
    async sendRejectionEmail(
        email: string,
        rejectionDetails: Record<string, any>,
    ): Promise<boolean> {
        try {
            if (!process.env.ZEPTOMAIL_SMTP_USER || !process.env.ZEPTOMAIL_SMTP_PASS) {
                this.logger.log(`[DEV MODE] Seller Rejection Email would be sent to ${email}`);
                return true;
            }

            const mailOptions = {
                from: 'Portal Seller Hub <sellerhub@portal.lk>',
                to: email,
                subject: 'Portal Seller Hub Registration',
                html: this.getRejectionEmailTemplate(rejectionDetails),
                text: `Dear Seller, thank you for registering. A few items need your attention. Please open the Portal app and log in to the Seller Hub to review and update them.`,
            };

            this.logger.log(`Sending Seller Rejection email to ${email}`);
            const info = await this.transporter.sendMail(mailOptions);

            return info.accepted && info.accepted.length > 0;
        } catch (error) {
            this.logger.error(`Failed to send rejection email to ${email}:`, error.message);
            return false;
        }
    }

    /**
     * Send seller registration reminder email
     * @param email - Seller email address
     * @returns Promise<boolean>
     */
    async sendReminderEmail(email: string): Promise<boolean> {
        try {
            if (!process.env.ZEPTOMAIL_SMTP_USER || !process.env.ZEPTOMAIL_SMTP_PASS) {
                this.logger.log(`[DEV MODE] Seller Reminder Email would be sent to ${email}`);
                return true;
            }

            const mailOptions = {
                from: 'Portal Seller Hub <sellerhub@portal.lk>',
                to: email,
                subject: 'Complete Your Portal Seller Hub Registration',
                html: this.getReminderEmailTemplate(),
                text: `Dear Seller, your registration is still not complete. Please open the Portal app, log in to the Seller Hub to complete the remaining steps of your registration.`,
            };

            this.logger.log(`Sending Seller Reminder email to ${email}`);
            const info = await this.transporter.sendMail(mailOptions);

            return info.accepted && info.accepted.length > 0;
        } catch (error) {
            this.logger.error(`Failed to send reminder email to ${email}:`, error.message);
            return false;
        }
    }
    async sendApprovalEmail(email: string): Promise<boolean> {
        try {
            if (!process.env.ZEPTOMAIL_SMTP_USER || !process.env.ZEPTOMAIL_SMTP_PASS) {
                this.logger.log(`[DEV MODE] Seller Approval Email would be sent to ${email}`);
                return true;
            }

            const mailOptions = {
                from: 'Portal Seller Hub <sellerhub@portal.lk>',
                to: email,
                subject: 'Welcome to Portal Seller Hub',
                html: this.getApprovalEmailTemplate(),
                text: `Dear Seller, your seller account has been approved. Start selling with up to 7% max commission. Open the Portal app, log in to Seller Hub and start selling today!`,
            };

            this.logger.log(`Sending Seller Approval email to ${email}`);
            const info = await this.transporter.sendMail(mailOptions);

            return info.accepted && info.accepted.length > 0;
        } catch (error) {
            this.logger.error(`Failed to send approval email to ${email}:`, error.message);
            return false;
        }
    }

    /**
     * Get reminder email template for incomplete registrations
     */
    private getReminderEmailTemplate(): string {
        return `
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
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
            font-family: 'Helvetica',-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
            background-color: transparent !important;
        }
        .email-template {
            width: 100%;
            max-width: 600px;
            margin: 20px auto;
            background-color: transparent !important;
            border-radius: 12px;
            border: 0.5px solid #e2e8f0;
            box-shadow: 0px 1px 2px rgba(0, 0, 0, 0.05);
            overflow: hidden;
        }
        .header {
            background-color: #6b53ff;
            padding: 16px 24px;
            text-align: center;
        }
        .header img {
            max-width: 160px;
            height: auto;
        }
        .content-wrapper {
            padding: 24px 24px 0 24px;
            background-color: transparent !important;
        }
        .main-title {
            margin: 0 0 16px 0;
            font-size: 28px;
            font-weight: 600;
            color: #0b121f;
            line-height: 1.2;
        }
        .greeting {
            margin: 0 0 12px 0;
            font-size: 18px;
            line-height: 24px;
            color: #4b5563;
        }
        .description {
            margin: 0 0 16px 0;
            font-size: 18px;
            line-height: 24px;
            color: #4b5563;
        }
        .section-title {
            margin: 24px 0 12px 0;
            font-size: 20px;
            font-weight: 600;
            color: #6b53ff;
        }
        .cta-button {
            display: inline-block;
            background-color: #6b53ff;
            color: #ffffff;
            text-decoration: none;
            padding: 12px 28px;
            border-radius: 12px;
            font-weight: 600;
            font-size: 16px;
            margin: 24px 0;
        }
        .footer {
            padding: 16px 24px 24px 24px;
            background-color: transparent !important;
            margin-top: 0;
        }
        .footer-text {
            margin: 16px 0;
            font-size: 16px;
            line-height: 24px;
            color: #4b5563;
        }
        .footer-greeting {
            margin: 0 0 6px 0;
            font-size: 18px;
            color: #4b5563;
            letter-spacing: 0.02em;
            line-height: 130%;
            text-transform: capitalize;
        }
        .footer-signature {
            margin: 0;
            font-weight: 500;
            color: #0b121f;
            font-size: 18px;
            letter-spacing: 0.02em;
            line-height: 130%;
            text-transform: capitalize;
        }
        .divider {
            height: 1px;
            background-color: #e2e8f0;
            margin: 0 0 28px 0;
        }
        .support-section {
            text-align: center;
            padding: 0;
            background-color: transparent !important;
        }
        .support-title {
            font-size: 14px;
            font-weight: 600;
            color: #0b121f;
            margin-bottom: 12px;
        }
        .app-title {
            font-size: 14px;
            font-weight: 400;
            color: #0b121f;
            margin-bottom: 8px;
        }
        .app-links {
            text-align: center;
            margin: 20px 0;
        }
        .app-links a {
            text-decoration: none;
        }
        .app-links img {
            max-height: 40px;
            width: auto;
            margin: 0 15px;
        }
        .copyright {
            background-color: #f5f5f5;
            text-align: center;
            padding: 10px;
            font-size: 14px;
            color: #4b5563;
            border-top: 1px solid #e2e8f0;
        }
        .social-links {
            text-align: center;
            margin: 20px 0;
        }
        .social-links a {
            text-decoration: none;
        }
        .social-links img {
            width: 24px;
            height: 24px;
            margin: 0 7px;
            vertical-align: middle;
            transition: opacity 0.2s;
        }
        .social-links img:hover {
            opacity: 0.7;
        }
        .link {
            color: #6b53ff;
            text-decoration: none;
        }
    </style>
</head>
<body style="margin: 0; padding: 0; font-family: 'Helvetica', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">
    <div style="width: 100%; max-width: 600px; margin: 20px auto; border-radius: 12px; border: 0.5px solid #e2e8f0; box-shadow: 0px 1px 2px rgba(0, 0, 0, 0.05); overflow: hidden;">
        
        <!-- Header -->
        <div class="header" style="background-color: #6b53ff; padding: 16px 24px; text-align: center;">
            <img src="https://media.portal.lk/General/Public/Portal%20Seller%20Hub%20Short%20Logo%20White%20PNG.png" alt="Portal Logo" style="max-width: 240px; height: auto; display: inline-block;">
        </div>
        
        <!-- Main Content -->
        <div class="content-wrapper" style="padding: 24px 24px 0 24px;">
            <h1 class="main-title" style="margin: 0 0 16px 0; font-size: 28px; font-weight: 600; color: #0b121f; line-height: 1.2; font-family: 'Helvetica', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">Complete Your Seller Hub Registration</h1>
            
            <p style="margin: 0 0 12px 0; font-size: 18px; line-height: 24px; color: #4b5563; font-family: 'Helvetica', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">Dear Seller,</p>
            
            <p style="margin: 0 0 16px 0; font-size: 18px; line-height: 24px; color: #4b5563; font-family: 'Helvetica', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">Thank you for registering with Portal Seller Hub.</p>
            
            <p style="margin: 0 0 16px 0; font-size: 18px; line-height: 24px; color: #4b5563; font-family: 'Helvetica', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">We noticed your seller registration is still not complete. You are almost ready to be approved.</p>

            <!-- What to do next section -->
            <div style="margin: 32px 0;">
                <h2 style="margin: 24px 0 12px 0; font-size: 20px; font-weight: 600; color: #6b53ff; font-family: 'Helvetica', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">What to do next</h2>
                
                <p style="margin: 0 0 16px 0; font-size: 18px; line-height: 24px; color: #4b5563; font-family: 'Helvetica', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">Please open the Portal App and log in to Seller Hub to complete the remaining steps of your registration.</p>
                
                <a href="https://portal.lk" style="display: inline-block; background-color: #6b53ff; color: #ffffff; text-decoration: none; padding: 12px 28px; border-radius: 12px; font-weight: 600; font-size: 16px; margin: 24px 0; font-family: 'Helvetica', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">Log in to Seller Hub</a>
                
                <p style="margin: 16px 0 16px 0; font-size: 18px; line-height: 24px; color: #4b5563; font-family: 'Helvetica', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">Once you have completed and submitted the required information, we will review your application and update you within 2 working days. You will be notified by email and SMS once the review is complete. If approved, you will be able to link your business to your store. If further updates are required, we will guide you on the next steps.</p>
                
                <p style="margin: 0 0 16px 0; font-size: 18px; line-height: 24px; color: #4b5563; font-family: 'Helvetica', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">If you need assistance at any stage, feel free to contact us at <span style="color: #6b53ff; text-decoration: none;">seller.support@portal.lk</span> or <a href="tel:0771317305" style="color: #6b53ff; text-decoration: none;">077 131 7305</a>. We are available from 9 AM to 6 PM, Monday to Friday.</p>
                
                <p style="margin: 0 0 16px 0; font-size: 18px; line-height: 24px; color: #4b5563; font-family: 'Helvetica', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">We're here to help you complete the process and get approved.</p>
            </div>
        </div>

        <!-- Footer -->
        <div style="padding: 16px 24px 24px 24px; margin-top: 0;">
            <p style="margin: 0 0 6px 0; font-size: 18px; color: #4b5563; letter-spacing: 0.02em; line-height: 130%; text-transform: capitalize; font-family: 'Helvetica', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">Thank you,</p>
            <p style="margin: 0; font-weight: 500; color: #0b121f; font-size: 18px; letter-spacing: 0.02em; line-height: 130%; text-transform: capitalize; font-family: 'Helvetica', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">Team Portal</p>
        </div>

        <!-- Divider -->
        <div style="height: 1px; background-color: #e2e8f0; margin: 0 0 28px 0;"></div>

        <!-- Support Section -->
        <div style="text-align: center; padding: 0;">
            <p style="font-size: 14px; font-weight: 600; color: #0b121f; margin-bottom: 12px; margin-top: 0; font-family: 'Helvetica', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">Step Into Portal, Download the App</p>
            
            <!-- App Links -->
            <div style="text-align: center; margin: 20px 0;">
                <a href="https://portal.lk/app-store" target="_blank" style="text-decoration: none; display: inline-block;">
                    <img src="https://media.portal.lk/General/Public/App%20Store.png" alt="App Store" style="max-height: 40px; width: auto; margin: 0 15px; display: inline-block; vertical-align: middle;">
                </a>
                <a href="https://play.google.com/store/apps/details?id=lk.portal.app" target="_blank" style="text-decoration: none; display: inline-block;">
                    <img src="https://media.portal.lk/General/Public/Play%20Store.png" alt="Play Store" style="max-height: 40px; width: auto; margin: 0 15px; display: inline-block; vertical-align: middle;">
                </a>
            </div>
        </div>

        <!-- Social Links -->
        <div style="text-align: center; margin: 20px 0;">
            <p style="font-size: 14px; font-weight: 600; color: #0b121f; margin: 0 0 8px 0; font-family: 'Helvetica', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">Follow Portal's Journey</p>
            
            <a href="https://www.facebook.com/Portaldotlk" target="_blank" style="text-decoration: none; display: inline-block;">
                <img src="https://media.portal.lk/General/Public/facebook-02.png" alt="Facebook" style="width: 24px; height: 24px; margin: 0 7px; vertical-align: middle; display: inline-block;">
            </a>
            <a href="https://www.instagram.com/portaldotlk/" target="_blank" style="text-decoration: none; display: inline-block;">
                <img src="https://media.portal.lk/General/Public/instagram.png" alt="Instagram" style="width: 24px; height: 24px; margin: 0 7px; vertical-align: middle; display: inline-block;">
            </a>
            <a href="https://x.com/Portaldotlk" target="_blank" style="text-decoration: none; display: inline-block;">
                <img src="https://media.portal.lk/General/Public/new-twitter.png" alt="X (Twitter)" style="width: 24px; height: 24px; margin: 0 7px; vertical-align: middle; display: inline-block;">
            </a>
            <a href="https://www.tiktok.com/@portaldotlk" target="_blank" style="text-decoration: none; display: inline-block;">
                <img src="https://media.portal.lk/General/Public/tiktok.png" alt="TikTok" style="width: 24px; height: 24px; margin: 0 7px; vertical-align: middle; display: inline-block;">
            </a>
            <a href="https://www.youtube.com/@Portaldotlk" target="_blank" style="text-decoration: none; display: inline-block;">
                <img src="https://media.portal.lk/General/Public/youtube.png" alt="YouTube" style="width: 24px; height: 24px; margin: 0 7px; vertical-align: middle; display: inline-block;">
            </a>
            <a href="https://www.linkedin.com/company/portaldotlk/" target="_blank" style="text-decoration: none; display: inline-block;">
                <img src="https://media.portal.lk/General/Public/linkedin-01.png" alt="LinkedIn" style="width: 24px; height: 24px; margin: 0 7px; vertical-align: middle; display: inline-block;">
            </a>
        </div>

        <!-- Copyright -->
        <div style="background-color: #f5f5f5; text-align: center; padding: 10px; font-size: 14px; color: #4b5563; border-top: 1px solid #e2e8f0; font-family: 'Helvetica', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">
            Copyright © 2026 Portal. All Rights Reserved
        </div>
    </div>
</body>
</html>
        `;
    }

    private getRejectionEmailTemplate(rejectionDetails: Record<string, any>): string {
        const buildRejectionSection = (sectionTitle: string, description: string, reasons: string[]): string => {
            const reasonsHtml = reasons
                .map(
                    (reason) => `<li style="font-family: 'Helvetica',-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">${reason}</li>`,
                )
                .join('');

            return `
                <div style="margin-bottom: 24px; padding-bottom: 24px;">
                    <div style="margin-bottom: 12px;">
                        <h3 style="margin: 0 0 8px 0; color: #b91c1c; font-size: 18px; font-weight: 600; font-family: 'Helvetica',-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">${sectionTitle}</h3>
                        <p style="margin: 0; color: #6b7280; font-size: 16px; line-height: 24px; font-family: 'Helvetica',-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">${description}</p>
                    </div>
                    <div style="background-color: #fef2f2; border-radius: 8px; padding: 12px 12px;">
                        <ul style="margin: 0; padding-left: 21px; list-style-type: disc; color: #b91c1c;">
                            ${reasonsHtml}
                        </ul>
                    </div>
                </div>
            `;
        };

        let rejectionSectionsHtml = '';

        if (rejectionDetails.store && rejectionDetails.store.length > 0) {
            rejectionSectionsHtml += buildRejectionSection(
                'Store Setup',
                'Your store setup needs attention. Please review the information and update as needed',
                rejectionDetails.store,
            );
        }

        if (rejectionDetails.businessDetails && rejectionDetails.businessDetails.length > 0) {
            rejectionSectionsHtml += buildRejectionSection(
                'Business Details',
                "We couldn't verify your business details. Check and correct any missing or incorrect documents",
                rejectionDetails.businessDetails,
            );
        }

        if (rejectionDetails.bankDetails && rejectionDetails.bankDetails.length > 0) {
            rejectionSectionsHtml += buildRejectionSection(
                'Bank Details',
                'Your bank information needs verification. Please ensure your account details and statement are correct',
                rejectionDetails.bankDetails,
            );
        }

        return `
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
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
            font-family: 'Helvetica',-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
            background-color: transparent !important;
        }
        .email-template {
            width: 100%;
            max-width: 600px;
            margin: 20px auto;
            background-color: transparent !important;
            border-radius: 12px;
            border: 0.5px solid #e2e8f0;
            box-shadow: 0px 1px 2px rgba(0, 0, 0, 0.05);
            overflow: hidden;
        }
        .header {
            background-color: #6b53ff;
            padding: 16px 24px;
            text-align: center;
        }
        .header img {
            max-width: 160px;
            height: auto;
        }
        .content-wrapper {
            padding: 24px 24px 0 24px;
            background-color: transparent !important;;
        }
        .main-title {
            margin: 0 0 16px 0;
            font-size: 28px;
            font-weight: 600;
            color: #0b121f;
            line-height: 1.2;
        }
        .greeting {
            margin: 0 0 12px 0;
            font-size: 18px;
            line-height: 24px;
            color: #4b5563;
        }
        .description {
            margin: 0 0 12px 0;
            font-size: 18px;
            line-height: 24px;
            color: #4b5563;
        }
        .section-title {
            margin: 24px 0 12px 0;
            font-size: 20px;
            font-weight: 600;
            color: #6b53ff;
        }
        .cta-button {
            display: inline-block;
            background-color: #6b53ff;
            color: #ffffff;
            text-decoration: none;
            padding: 12px 28px;
            border-radius: 12px;
            font-weight: 600;
            font-size: 16px;
            margin: 12px 12px;
        }
        .footer {
            padding: 16px 24px 24px 24px;
            background-color: transparent !important;
            margin-top: 0;
        }
        .footer-text {
            margin: 16px 0;
            font-size: 16px;
            line-height: 24px;
            color: #4b5563;
        }
        .footer-greeting {
            margin: 0 0 6px 0;
            font-size: 18px;
            color: #4b5563;
            letter-spacing: 0.02em;
            line-height: 130%;
            text-transform: capitalize;
        }
        .footer-signature {
            margin: 0;
            font-weight: 500;
            color: #0b121f;
            font-size: 18px;
            letter-spacing: 0.02em;
            line-height: 130%;
            text-transform: capitalize;
        }
        .divider {
            height: 1px;
            background-color: #e2e8f0;
            margin: 0 0 28px 0;
        }
        .support-section {
            text-align: center;
            padding: 0;
            background-color: transparent !important;
        }
        .support-title {
            font-size: 14px;
            font-weight: 600;
            color: #0b121f;
            margin-bottom: 12px;
        }
        .app-title {
            font-size: 14px;
            font-weight: 400;
            color: #0b121f;
            margin-bottom: 8px;
        }
        .app-links {
            text-align: center;
            margin: 20px 0;
        }
        .app-links a {
            text-decoration: none;
        }
        .app-links img {
            max-height: 40px;
            width: auto;
            margin: 0 15px;
        }
        .copyright {
            background-color: #f5f5f5;
            text-align: center;
            padding: 10px;
            font-size: 14px;
            color: #4b5563;
            border-top: 1px solid #e2e8f0;
        }
        .social-links {
            text-align: center;
            margin: 20px 0;
        }
        .social-links a {
            text-decoration: none;
        }
        .social-links img {
            width: 24px;
            height: 24px;
            margin: 0 7px;
            vertical-align: middle;
            transition: opacity 0.2s;
        }
        .social-links img:hover {
            opacity: 0.7;
        }
        .link {
            color: #6b53ff;
            text-decoration: none;
        }
        
        /* Rejection reasons list styling */
        ul {
            font-family: 'Helvetica',-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
            font-size: 16px;
            letter-spacing: 0.01em;
            line-height: 135%;
        }
        li {
            color: #b91c1c;
        }

        /* Dark mode styles */
        @media (prefers-color-scheme: dark) {
            .email-template {
                background-color: #1c1c1e !important;
                border-color: #3a3a3c !important;
            }
            .content-wrapper {
                background-color: #1c1c1e !important;
            }
            .main-title {
                color: #ffffff !important;
            }
            .greeting,
            .description {
                color: #b4b4b8 !important;
            }
            .section-title {
                color: #8b7cff !important;
            }
            .link {
                color: #8b7cff !important;
            }
            .footer {
                background-color: #1c1c1e !important;
            }
            .footer-greeting {
                color: #b4b4b8 !important;
            }
            .footer-signature {
                color: #ffffff !important;
            }
            .divider {
                background-color: #3a3a3c !important;
            }
            .support-section {
                background-color: #1c1c1e !important;
            }
            .support-title {
                color: #ffffff !important;
            }
            .copyright {
                background-color: #2c2c2e !important;
                color: #b4b4b8 !important;
                border-top-color: #3a3a3c !important;
            }
        }
    </style>
</head>
<body style="margin: 0; padding: 0; font-family: 'Helvetica', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">
    <div style="width: 100%; max-width: 600px; margin: 20px auto; border-radius: 12px; border: 0.5px solid #e2e8f0; box-shadow: 0px 1px 2px rgba(0, 0, 0, 0.05); overflow: hidden;">
        <div class="header" style="background-color: #6b53ff; padding: 16px 24px; text-align: center;">
            <img src="https://media.portal.lk/General/Public/Portal%20Seller%20Hub%20Short%20Logo%20White%20PNG.png" alt="Portal Logo" style="max-width: 240px; height: auto;">
        </div>

        <div class="content-wrapper" style="padding: 24px 24px 0 24px;">
            <h1 class="main-title" style="margin: 0 0 16px 0; font-size: 28px; font-weight: 600; color: #0b121f; line-height: 1.2; font-family: 'Helvetica', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">Action Required Update Your Application</h1>

            <p style="margin: 0 0 12px 0; font-size: 18px; line-height: 24px; color: #4b5563; font-family: 'Helvetica', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">Dear Seller,</p>
            <p style="margin: 0 0 12px 0; font-size: 18px; line-height: 24px; color: #4b5563; font-family: 'Helvetica', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">Thank you for registering with Portal Seller Hub.</p>
            <p style="margin: 0 0 12px 0; font-size: 18px; line-height: 24px; color: #4b5563; font-family: 'Helvetica', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">We have reviewed your application and noticed that a few items need your attention. Once these are updated, we will be able to complete the approval process.</p>

            <div style="margin: 32px 0;">
                ${rejectionSectionsHtml}
            </div>

            <div style="margin: 32px 0;">
                <h2 style="margin: 24px 0 12px 0; font-size: 20px; font-weight: 600; color: #6b53ff; font-family: 'Helvetica', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">What To Do Next</h2>
                <p style="margin: 0 0 12px 0; font-size: 18px; line-height: 24px; color: #4b5563; font-family: 'Helvetica', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">Please open the Portal App and log in to the Seller Hub to review and update the items listed above. Once completed, kindly resubmit your application for approval.</p>
                <a href="https://portal.lk" style="display: inline-block; background-color: #6b53ff; color: #ffffff; text-decoration: none; padding: 12px 28px; border-radius: 12px; font-weight: 600; font-size: 16px; margin: 12px 0; font-family: 'Helvetica', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">Log In To Seller Hub</a>
                <p style="margin: 16px 0 12px 0; font-size: 18px; line-height: 24px; color: #4b5563; font-family: 'Helvetica', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">After resubmission, we will review your application again and update you within 2 working days. You will be notified by email and SMS once the review is complete. If approved, you will be able to link your business to your store. If further updates are required, we will guide you on the next steps.</p>
                <p style="margin: 0 0 12px 0; font-size: 18px; line-height: 24px; color: #4b5563; font-family: 'Helvetica', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">If you need assistance at any stage, feel free to contact us at <span style="color: #6b53ff; text-decoration: none;">seller.support@portal.lk</span> or <a href="tel:0771317305" style="color: #6b53ff; text-decoration: none;">077 131 7305</a>. We are available from 9 AM to 6 PM, Monday to Friday.</p>
                <p style="margin: 0 0 12px 0; font-size: 18px; line-height: 24px; color: #4b5563; font-family: 'Helvetica', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">We're here to help you complete the process and get approved.</p>
            </div>
        </div>

        <div style="padding: 16px 24px 24px 24px; margin-top: 0;">
            <p style="margin: 0 0 6px 0; font-size: 18px; color: #4b5563; letter-spacing: 0.02em; line-height: 130%; text-transform: capitalize; font-family: 'Helvetica', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">Thank You,</p>
            <p style="margin: 0; font-weight: 500; color: #0b121f; font-size: 18px; letter-spacing: 0.02em; line-height: 130%; text-transform: capitalize; font-family: 'Helvetica', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">Team Portal</p>
        </div>

        <div style="text-align: center; padding: 0;">
            <div style="height: 1px; background-color: #e2e8f0; margin: 0 0 28px 0;"></div>
            <p style="font-size: 14px; font-weight: 400; color: #0b121f; margin-bottom: 16px; font-family: 'Helvetica', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">Step Into Portal, Download the App</p>
            <div style="text-align: center; margin: 20px 0;">
                <a href="https://www.facebook.com/Portaldotlk" target="_blank" style="text-decoration: none;">
                    <img src="https://media.portal.lk/General/Public/App%20Store.png" alt="App Store" style="max-height: 40px; width: auto; margin: 0 15px;">
                </a>
                <a href="https://play.google.com/store/apps/details?id=lk.portal.app" target="_blank" style="text-decoration: none;">
                    <img src="https://media.portal.lk/General/Public/Play%20Store.png" alt="Play Store" style="max-height: 40px; width: auto; margin: 0 15px;">
                </a>
            </div>

            <p style="font-size: 14px; font-weight: 600; color: #0b121f; margin: 24px 0 16px 0; font-family: 'Helvetica', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">Follow Portal's Journey</p>
            <div style="text-align: center; margin: 20px 0;">
                <a href="https://www.facebook.com/Portaldotlk" target="_blank" style="text-decoration: none;">
                    <img src="https://media.portal.lk/General/Public/facebook-02.png" alt="Facebook" style="width: 24px; height: 24px; margin: 0 7px; vertical-align: middle;">
                </a>
                <a href="https://www.instagram.com/portaldotlk/" target="_blank" style="text-decoration: none;">
                    <img src="https://media.portal.lk/General/Public/instagram.png" alt="Instagram" style="width: 24px; height: 24px; margin: 0 7px; vertical-align: middle;">
                </a>
                <a href="https://x.com/Portaldotlk" target="_blank" style="text-decoration: none;">
                    <img src="https://media.portal.lk/General/Public/new-twitter.png" alt="X (Twitter)" style="width: 24px; height: 24px; margin: 0 7px; vertical-align: middle;">
                </a>
                <a href="https://www.tiktok.com/@portaldotlk" target="_blank" style="text-decoration: none;">
                    <img src="https://media.portal.lk/General/Public/tiktok.png" alt="TikTok" style="width: 24px; height: 24px; margin: 0 7px; vertical-align: middle;">
                </a>
                <a href="https://www.youtube.com/@Portaldotlk" target="_blank" style="text-decoration: none;">
                    <img src="https://media.portal.lk/General/Public/youtube.png" alt="YouTube" style="width: 24px; height: 24px; margin: 0 7px; vertical-align: middle;">
                </a>
                <a href="https://www.linkedin.com/company/portaldotlk/" target="_blank" style="text-decoration: none;">
                    <img src="https://media.portal.lk/General/Public/linkedin-01.png" alt="LinkedIn" style="width: 24px; height: 24px; margin: 0 7px; vertical-align: middle;">
                </a>
            </div>
        </div>

        <div style="background-color: #f5f5f5; text-align: center; padding: 10px; font-size: 14px; color: #4b5563; border-top: 1px solid #e2e8f0; font-family: 'Helvetica', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">
            Copyright © 2026 Portal. All Rights Reserved
        </div>
    </div>
</body>
</html>
        `;
    }

    /**
     * Get approval email template
     */
    private getApprovalEmailTemplate(): string {
        return `
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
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
    </style>
</head>
<body style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">
    <div style="width: 100%; max-width: 600px; margin: 20px auto; border-radius: 12px; border: 0.5px solid #e2e8f0; box-shadow: 0px 1px 2px rgba(0, 0, 0, 0.05); overflow: hidden;">
        <div style="background-color: #6b53ff; padding: 16px 24px; text-align: center;">
            <img src="https://media.portal.lk/General/Public/Portal%20Seller%20Hub%20Short%20Logo%20White%20PNG.png" alt="Portal Logo" style="max-width: 240px; height: auto;">
        </div>
        
        <div style="padding: 24px 24px 0 24px;">
            <h1 style="margin: 0 0 16px 0; font-size: 28px; font-weight: 600; color: #0b121f; line-height: 1.2; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">Your Seller Hub Account Is Approved</h1>
            
            <p style="margin: 0 0 12px 0; font-size: 18px; line-height: 24px; color: #4b5563; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">Dear Seller,</p>
            <p style="margin: 0 0 16px 0; font-size: 18px; line-height: 24px; color: #4b5563; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">Thank you for registering with Portal Seller Hub.</p>
            <p style="margin: 0 0 16px 0; font-size: 18px; line-height: 24px; color: #4b5563; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">Great news! We have reviewed your application and your Seller Hub account is approved. Start your journey as a seller.</p>
            
            <div>
                <h2 style="margin: 24px 0 12px 0; font-size: 20px; font-weight: 600; color: #6b53ff; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">What To Do Next</h2>
                <p style="margin: 0 0 16px 0; font-size: 18px; line-height: 24px; color: #4b5563; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">Please open the Portal App and log in to Seller Hub. You can now list products and start selling. To update your store logo and banner, go to Account then Seller Details then Store.</p>
                <p style="margin: 0 0 16px 0; font-size: 18px; line-height: 24px; color: #4b5563; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">If you need assistance at any stage, feel free to contact us at <span style="color: #6b53ff; text-decoration: none;">seller.support@portal.lk</span> or <a href="tel:0771317305" style="color: #6b53ff; text-decoration: none;">077 131 7305</a>. We are available from 9 AM to 6 PM, Monday to Friday.</p>
                <p style="margin: 0 0 16px 0; font-size: 18px; line-height: 24px; color: #4b5563; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">We are excited to have you with us on Portal Seller Hub and look forward to seeing your store grow with us.</p>
            </div>
            
        </div>
        
        <div style="padding: 16px 24px 24px 24px; margin-top: 0;">
            <p style="margin: 0 0 6px 0; font-size: 18px; color: #4b5563; letter-spacing: 0.02em; line-height: 130%; text-transform: capitalize; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">Thank You,</p>
            <p style="margin: 0; font-weight: 500; color: #0b121f; font-size: 18px; letter-spacing: 0.02em; line-height: 130%; text-transform: capitalize; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">Team Portal</p>
        </div>
        
        <div style="text-align: center; padding: 0;">
            <div style="height: 1px; background-color: #e2e8f0; margin: 0 0 28px 0;"></div>
            <p style="font-size: 14px; font-weight: 400; color: #0b121f; margin-bottom: 16px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">Step Into Portal, Download the App</p>
            <div style="text-align: center; margin: 20px 0;">
                <a href="https://portal.lk/app-store" target="_blank" style="text-decoration: none;">
                    <img src="https://media.portal.lk/General/Public/App%20Store.png" alt="App Store" style="max-height: 40px; width: auto; margin: 0 15px;">
                </a>
                <a href="https://play.google.com/store/apps/details?id=lk.portal.app" target="_blank" style="text-decoration: none;">
                    <img src="https://media.portal.lk/General/Public/Play%20Store.png" alt="Play Store" style="max-height: 40px; width: auto; margin: 0 15px;">
                </a>
            </div>
            
            <p style="font-size: 14px; font-weight: 600; color: #0b121f; margin: 24px 0 16px 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">Follow Portal's Journey</p>
            <div style="text-align: center; margin: 20px 0;">
                <a href="https://www.facebook.com/Portaldotlk" target="_blank" style="text-decoration: none;">
                    <img src="https://media.portal.lk/General/Public/facebook-02.png" alt="Facebook" style="width: 24px; height: 24px; margin: 0 7px; vertical-align: middle;">
                </a>
                <a href="https://www.instagram.com/portaldotlk/" target="_blank" style="text-decoration: none;">
                    <img src="https://media.portal.lk/General/Public/instagram.png" alt="Instagram" style="width: 24px; height: 24px; margin: 0 7px; vertical-align: middle;">
                </a>
                <a href="https://x.com/Portaldotlk" target="_blank" style="text-decoration: none;">
                    <img src="https://media.portal.lk/General/Public/new-twitter.png" alt="X (Twitter)" style="width: 24px; height: 24px; margin: 0 7px; vertical-align: middle;">
                </a>
                <a href="https://www.tiktok.com/@portaldotlk" target="_blank" style="text-decoration: none;">
                    <img src="https://media.portal.lk/General/Public/tiktok.png" alt="TikTok" style="width: 24px; height: 24px; margin: 0 7px; vertical-align: middle;">
                </a>
                <a href="https://www.youtube.com/@Portaldotlk" target="_blank" style="text-decoration: none;">
                    <img src="https://media.portal.lk/General/Public/youtube.png" alt="YouTube" style="width: 24px; height: 24px; margin: 0 7px; vertical-align: middle;">
                </a>
                <a href="https://www.linkedin.com/company/portaldotlk/" target="_blank" style="text-decoration: none;">
                    <img src="https://media.portal.lk/General/Public/linkedin-01.png" alt="LinkedIn" style="width: 24px; height: 24px; margin: 0 7px; vertical-align: middle;">
                </a>
            </div>
        </div>
        
        <div style="background-color: #f5f5f5; text-align: center; padding: 10px; font-size: 14px; color: #4b5563; border-top: 1px solid #e2e8f0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">
            Copyright © 2026 Portal. All Rights Reserved
        </div>
    </div>
</body>
</html>
        `;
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
            configured: !!(process.env.ZEPTOMAIL_SMTP_USER && process.env.ZEPTOMAIL_SMTP_PASS),
            environment: getAppEnvironment(),
            serviceType: 'seller',
        };
    }
}