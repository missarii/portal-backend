import { Injectable, Logger } from '@nestjs/common';
import axios, { AxiosResponse } from 'axios';
import { getAppEnvironment } from '../../../common/config/app-environment';

/**
 * SMS Service for Seller/Partner authentication
 * Handles SMS sending via QuickSend.lk API with proper error handling and logging
 * Uses Basic Auth with email as username and API key as password
 * 
 * This is a separate service from the buyer SMS service to allow:
 * - Different rate limiting for sellers
 * - Different message templates
 * - Separate logging and monitoring
 * - Future: Different SMS providers if needed
 */
@Injectable()
export class SellerSmsService {
    private readonly logger = new Logger(SellerSmsService.name);
    private readonly apiUrl: string;
    private readonly apiEmail: string;
    private readonly apiKey: string;
    private readonly senderId: string;

    constructor() {
        this.apiUrl = process.env.SMS_API_URL || 'https://quicksend.lk/Client/api.php?FUN=SEND_SINGLE';
        this.apiEmail = process.env.SMS_API_EMAIL || '';
        this.apiKey = process.env.SMS_API_KEY || '';
        this.senderId = process.env.SMS_SENDER_ID || 'Portal';

        if (!this.apiKey || !this.apiEmail) {
            this.logger.warn('SMS_API_EMAIL or SMS_API_KEY not configured. Seller SMS sending will be disabled.');
        }
    }

    /**
     * Send SMS to Sri Lankan mobile number using QuickSend.lk API
     * @param mobile - 9-digit mobile number (e.g., 771234567)
     * @param message - SMS message content
     * @returns Promise<boolean> - true if sent successfully
     */
    async sendSms(mobile: string, message: string): Promise<boolean> {
        try {
            // Skip SMS in development if no API credentials
            if (!this.apiKey || !this.apiEmail) {
                this.logger.log(`[DEV MODE] Seller SMS would be sent to 0${mobile}: ${message}`);
                return true;
            }

            // Format mobile number for Sri Lanka (0xxxxxxxxx format for QuickSend)
            const formattedMobile = `0${mobile}`;

            // Prepare request payload for QuickSend.lk API (JSON/POST)
            const payload = {
                senderID: this.senderId,
                to: formattedMobile,
                msg: message,
            };

            // Create Basic Auth credentials (email:apiKey encoded in base64)
            const basicAuth = Buffer.from(`${this.apiEmail}:${this.apiKey}`).toString('base64');

            this.logger.log(`Sending Seller SMS to ${formattedMobile} via QuickSend.lk`);

            // Send SMS via QuickSend.lk API
            const response: AxiosResponse = await axios.post(this.apiUrl, payload, {
                headers: {
                    'Authorization': `Basic ${basicAuth}`,
                    'Content-Type': 'application/json',
                    'Accept': 'application/json',
                },
                timeout: 10000, // 10 second timeout
            });

            // Check if SMS was sent successfully
            if (response.status === 200 && response.data) {
                this.logger.log(`Seller SMS sent successfully to ${formattedMobile}`, response.data);
                return true;
            } else {
                this.logger.error(`SMS API returned unexpected response: ${response.status}`);
                return false;
            }

        } catch (error) {
            this.logger.error(`Failed to send Seller SMS to 0${mobile}:`, error.message);

            // Log additional error details for debugging
            if (error.response) {
                this.logger.error(`API Error Response:`, {
                    status: error.response.status,
                    data: error.response.data,
                });
            }

            return false;
        }
    }

    /**
     * Send OTP SMS with seller-specific format
     * @param mobile - 9-digit mobile number
     * @param code - 6-digit OTP code
     * @returns Promise<boolean>
     */
    async sendOtp(mobile: string, code: string): Promise<boolean> {
        const message = `Your Portal verification code is: ${code}. It is valid for 5 minutes. Enter this code to verify. Do not share it with anyone.`;

        this.logger.log(`Sending Seller OTP ${code} to mobile ${mobile}`);

        const success = await this.sendSms(mobile, message);

        if (success) {
            this.logger.log(`Seller OTP sent successfully to ${mobile}`);
        } else {
            this.logger.error(`Failed to send Seller OTP to ${mobile}`);
        }

        return success;
    }

    /**
     * Send login notification SMS
     * @param mobile - 9-digit mobile number
     * @param deviceInfo - Device information for the notification
     * @returns Promise<boolean>
     */
    async sendLoginNotification(mobile: string, deviceInfo?: string): Promise<boolean> {
        const message = `Portal Partner: Your account was just accessed${deviceInfo ? ` from ${deviceInfo}` : ''}. If this wasn't you, secure your account immediately.`;

        return this.sendSms(mobile, message);
    }

    /**
     * Send password change notification SMS
     * @param mobile - 9-digit mobile number
     * @returns Promise<boolean>
     */
    async sendPasswordChangeNotification(mobile: string): Promise<boolean> {
        const message = `Portal Partner: Your password was successfully changed. If you did not make this change, contact support immediately.`;

        return this.sendSms(mobile, message);
    }

    /**
     * Send seller registration reminder SMS
     * @param mobile - 9-digit mobile number
     * @returns Promise<boolean> - true if sent successfully
     */
    async sendSellerReminderSms(mobile: string): Promise<boolean> {
        const message = 'Dear Seller, your registration is still not complete. Please open the Portal app, log in to the Seller Hub to complete the remaining steps of your registration.';
        return this.sendSms(mobile, message);
    }

    /**
     * Send seller registration rejection SMS
     * @param mobile - 9-digit mobile number
     * @returns Promise<boolean> - true if sent successfully
     */
    async sendSellerRejectionSms(mobile: string): Promise<boolean> {
        const message = 'Dear Seller, thank you for registering. A few items need your attention. Please open the Portal app and log in to the Seller Hub to review and update them.';
        return this.sendSms(mobile, message);
    }

    /**
     * Send seller registration approval SMS
     * @param mobile - 9-digit mobile number
     * @returns Promise<boolean> - true if sent successfully
     */
    async sendSellerApprovalSms(mobile: string): Promise<boolean> {
        const message = 'Dear Seller, your seller account has been approved. Start selling with up to 7% max commission. Open the Portal app, log in to Seller Hub and start selling today!';
        return this.sendSms(mobile, message);
    }

    /**
     * Test SMS connectivity by checking balance
     * @returns Promise<boolean>
     */
    async testConnection(): Promise<boolean> {
        if (!this.apiKey || !this.apiEmail) {
            this.logger.warn('Cannot test Seller SMS connection: API credentials not configured');
            return false;
        }

        try {
            // Create Basic Auth credentials
            const basicAuth = Buffer.from(`${this.apiEmail}:${this.apiKey}`).toString('base64');

            // Test with balance check endpoint
            const response = await axios.post(
                'https://quicksend.lk/Client/api.php?FUN=CHECK_BALANCE',
                {},
                {
                    headers: {
                        'Authorization': `Basic ${basicAuth}`,
                        'Content-Type': 'application/json',
                        'Accept': 'application/json',
                    },
                    timeout: 5000,
                }
            );

            if (response.status === 200) {
                this.logger.log('Seller SMS service connection test successful', response.data);
                return true;
            }
        } catch (error) {
            this.logger.error('Seller SMS service connection test failed:', error.message);
        }

        return false;
    }

    /**
     * Check SMS balance
     * @returns Promise<any> - Balance information or null on error
     */
    async checkBalance(): Promise<any> {
        if (!this.apiKey || !this.apiEmail) {
            this.logger.warn('Cannot check balance: API credentials not configured');
            return null;
        }

        try {
            const basicAuth = Buffer.from(`${this.apiEmail}:${this.apiKey}`).toString('base64');

            const response = await axios.post(
                'https://quicksend.lk/Client/api.php?FUN=CHECK_BALANCE',
                {},
                {
                    headers: {
                        'Authorization': `Basic ${basicAuth}`,
                        'Content-Type': 'application/json',
                        'Accept': 'application/json',
                    },
                    timeout: 5000,
                }
            );

            if (response.status === 200) {
                return response.data;
            }
        } catch (error) {
            this.logger.error('Failed to check SMS balance:', error.message);
        }

        return null;
    }

    /**
     * Get SMS service status and configuration
     */
    getServiceInfo() {
        return {
            provider: 'QuickSend.lk',
            apiUrl: this.apiUrl,
            senderId: this.senderId,
            configured: !!(this.apiKey && this.apiEmail),
            environment: getAppEnvironment(),
            serviceType: 'seller',
        };
    }
}
