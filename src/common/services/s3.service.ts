import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import {
    S3Client,
    PutObjectCommand,
    DeleteObjectCommand,
    GetObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';

/**
 * R2 Service for handling file uploads to Cloudflare R2
 *
 * Bucket Structure:
 * <bucket>/
 * └── Ecommerce/
 *     ├── Private/    ← served via pre-signed URLs only (15 min TTL)
 *     │   └── Seller/Account/{Business Registration Certificate,Bank Statement,ID}/
 *     └── Public/     ← served via R2_PUBLIC_URL (permanent)
 *         └── Seller/Store/{Logo,Banner}/
 */
@Injectable()
export class S3Service {
    private readonly logger = new Logger(S3Service.name);
    private readonly r2Client: S3Client;
    private readonly bucketName: string;
    private readonly publicUrl: string;
    private readonly maxFileSize = 10 * 1024 * 1024; // 10MB

    constructor(private configService: ConfigService) {
        const accountId = this.configService.get<string>('R2_ACCOUNT_ID') || '';
        this.bucketName = this.configService.get<string>('R2_BUCKET_NAME') || 'portal-lk-bucket';
        this.publicUrl = (this.configService.get<string>('R2_PUBLIC_URL') || '').replace(/\/$/, '');

        this.r2Client = new S3Client({
            region: 'auto',
            endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
            credentials: {
                accessKeyId: this.configService.get<string>('R2_ACCESS_KEY_ID') || '',
                secretAccessKey: this.configService.get<string>('R2_SECRET_ACCESS_KEY') || '',
            },
        });

        this.logger.log(`R2 Service initialized with bucket: ${this.bucketName}`);
    }

    // ─── Validation & helpers ────────────────────────────────────────────────

    private validateFile(file: Express.Multer.File): void {
        if (!file) throw new BadRequestException('No file provided');

        if (file.size > this.maxFileSize) {
            throw new BadRequestException('File size must be under 10MB');
        }

        const allowedMimeTypes = [
            'image/jpeg',
            'image/jpg',
            'image/png',
            'image/webp',
            'application/pdf',
        ];

        if (!allowedMimeTypes.includes(file.mimetype)) {
            throw new BadRequestException(
                'Invalid file type. Only JPEG, PNG, WEBP, and PDF files are allowed',
            );
        }
    }

    private generateFileName(originalName: string): string {
        const timestamp = Date.now();
        const randomString = crypto.randomBytes(8).toString('hex');
        const extension = originalName.split('.').pop();
        return `${timestamp}-${randomString}.${extension}`;
    }

    /**
     * Extract the R2 object key from either a stored key or a legacy full URL.
     * Handles both:
     *   - New format:  "Ecommerce/Private/Seller/..."  (key only)
     *   - Legacy S3:   "https://bucket.s3.region.amazonaws.com/Ecommerce/..."
     *   - Legacy R2:   "https://bucket.account.r2.cloudflarestorage.com/Ecommerce/..."
     */
    extractKeyFromUrl(value: string): string {
        if (!value) return value;
        if (value.startsWith('http')) {
            // Everything after the first '/' following the host
            return value.replace(/^https?:\/\/[^/]+\//, '');
        }
        return value;
    }

    /**
     * Generate a pre-signed GET URL for a private R2 object.
     * @param keyOrUrl  The stored S3 key or a legacy full URL
     * @param expiresIn TTL in seconds (default 900 = 15 minutes)
     */
    async getSignedUrl(keyOrUrl: string, expiresIn = 900): Promise<string> {
        if (!keyOrUrl) return keyOrUrl;
        const key = this.extractKeyFromUrl(keyOrUrl);

        const command = new GetObjectCommand({
            Bucket: this.bucketName,
            Key: key,
        });

        return getSignedUrl(this.r2Client, command, { expiresIn });
    }

    /**
     * Generate a pre-signed GET URL that forces the browser to download the
     * private R2 object as an attachment instead of displaying it inline.
     *
     * Adds `ResponseContentDisposition: attachment; filename="..."` to the
     * signed request so opening the URL triggers a file download. This is the
     * reliable way to make admin "Download" actions work for private documents
     * served from R2 (plain pre-signed GET URLs are inline and cross-origin,
     * which browsers refuse to force-download via the `download` attribute).
     *
     * @param keyOrUrl  The stored S3 key or a legacy full URL
     * @param filename  Optional suggested download filename (falls back to the
     *                  object key's basename, then a generic name)
     * @param expiresIn TTL in seconds (default 900 = 15 minutes)
     */
    async getSignedDownloadUrl(
        keyOrUrl: string,
        filename?: string,
        expiresIn = 900,
    ): Promise<string> {
        if (!keyOrUrl) return keyOrUrl;
        const key = this.extractKeyFromUrl(keyOrUrl);

        const fallbackName = key.split('/').pop() || 'document';
        const safeName = (filename || fallbackName).replace(/["\r\n]/g, '_');

        const command = new GetObjectCommand({
            Bucket: this.bucketName,
            Key: key,
            ResponseContentDisposition: `attachment; filename="${safeName}"`,
        });

        return getSignedUrl(this.r2Client, command, { expiresIn });
    }

    // ─── Core upload (private files → returns key only) ──────────────────────

    private async uploadPrivateFile(file: Express.Multer.File, key: string): Promise<string> {
        try {
            await this.r2Client.send(
                new PutObjectCommand({
                    Bucket: this.bucketName,
                    Key: key,
                    Body: file.buffer,
                    ContentType: file.mimetype,
                }),
            );
            this.logger.log(`Private file uploaded: ${key}`);
            return key; // return key, NOT full URL
        } catch (error) {
            this.logger.error(`Failed to upload file: ${error.message}`, error.stack);
            throw new BadRequestException('Failed to upload file');
        }
    }

    private async uploadPublicFile(file: Express.Multer.File, key: string): Promise<string> {
        try {
            await this.r2Client.send(
                new PutObjectCommand({
                    Bucket: this.bucketName,
                    Key: key,
                    Body: file.buffer,
                    ContentType: file.mimetype,
                }),
            );
            const url = `${this.publicUrl}/${key}`;
            this.logger.log(`Public file uploaded: ${url}`);
            return url; // return public URL
        } catch (error) {
            this.logger.error(`Failed to upload file: ${error.message}`, error.stack);
            throw new BadRequestException('Failed to upload file');
        }
    }

    // ─── Private document uploads (return S3 key) ────────────────────────────

    async uploadNicFront(file: Express.Multer.File, partnerId: string): Promise<string> {
        this.validateFile(file);
        const key = `Ecommerce/Private/Seller/Account/ID/${partnerId}/NIC/front-${this.generateFileName(file.originalname)}`;
        return this.uploadPrivateFile(file, key);
    }

    async uploadNicBack(file: Express.Multer.File, partnerId: string): Promise<string> {
        this.validateFile(file);
        const key = `Ecommerce/Private/Seller/Account/ID/${partnerId}/NIC/back-${this.generateFileName(file.originalname)}`;
        return this.uploadPrivateFile(file, key);
    }

    async uploadPassport(file: Express.Multer.File, partnerId: string): Promise<string> {
        this.validateFile(file);
        const key = `Ecommerce/Private/Seller/Account/ID/${partnerId}/Passport/${this.generateFileName(file.originalname)}`;
        return this.uploadPrivateFile(file, key);
    }

    async uploadBusinessCertificate(file: Express.Multer.File, partnerId: string): Promise<string> {
        this.validateFile(file);
        const key = `Ecommerce/Private/Seller/Account/Business Registration Certificate/${partnerId}/${this.generateFileName(file.originalname)}`;
        return this.uploadPrivateFile(file, key);
    }

    async uploadPicNicFront(file: Express.Multer.File, partnerId: string): Promise<string> {
        this.validateFile(file);
        const key = `Ecommerce/Private/Seller/Account/ID/${partnerId}/PIC-NIC/front-${this.generateFileName(file.originalname)}`;
        return this.uploadPrivateFile(file, key);
    }

    async uploadPicNicBack(file: Express.Multer.File, partnerId: string): Promise<string> {
        this.validateFile(file);
        const key = `Ecommerce/Private/Seller/Account/ID/${partnerId}/PIC-NIC/back-${this.generateFileName(file.originalname)}`;
        return this.uploadPrivateFile(file, key);
    }

    async uploadPicPassport(file: Express.Multer.File, partnerId: string): Promise<string> {
        this.validateFile(file);
        const key = `Ecommerce/Private/Seller/Account/ID/${partnerId}/PIC-Passport/${this.generateFileName(file.originalname)}`;
        return this.uploadPrivateFile(file, key);
    }

    async uploadBankStatement(file: Express.Multer.File, partnerId: string): Promise<string> {
        this.validateFile(file);
        const key = `Ecommerce/Private/Seller/Account/Bank Statement/${partnerId}/${this.generateFileName(file.originalname)}`;
        return this.uploadPrivateFile(file, key);
    }

    /**
     * Payout payment proof (bank slip / transfer receipt) — uploaded by control panel.
     * Returns the private S3 key; access later via getSignedUrl().
     */
    async uploadPaymentProof(file: Express.Multer.File, reference: string): Promise<string> {
        this.validateFile(file);
        const key = `Ecommerce/Private/ControlPanel/Payouts/Payment Proofs/${reference}/${this.generateFileName(file.originalname)}`;
        return this.uploadPrivateFile(file, key);
    }

    // ─── Public asset uploads (return full public URL) ───────────────────────

    async uploadStoreLogo(file: Express.Multer.File, partnerId: string): Promise<string> {
        this.validateFile(file);
        const key = `Ecommerce/Public/Seller/Store/Logo/${partnerId}/${this.generateFileName(file.originalname)}`;
        return this.uploadPublicFile(file, key);
    }

    async uploadStoreBanner(file: Express.Multer.File, partnerId: string): Promise<string> {
        this.validateFile(file);
        const key = `Ecommerce/Public/Seller/Store/Banner/${partnerId}/${this.generateFileName(file.originalname)}`;
        return this.uploadPublicFile(file, key);
    }

    // ─── Portal Business directory (public profile/cover) ─────────────────────

    async uploadPortalBusinessProfile(file: Express.Multer.File, businessId: string): Promise<string> {
        this.validateFile(file);
        const key = `PortalBusiness/Public/Profile/${businessId}/${this.generateFileName(file.originalname)}`;
        return this.uploadPublicFile(file, key);
    }

    async uploadPortalBusinessCover(file: Express.Multer.File, businessId: string): Promise<string> {
        this.validateFile(file);
        const key = `PortalBusiness/Public/Cover/${businessId}/${this.generateFileName(file.originalname)}`;
        return this.uploadPublicFile(file, key);
    }

    async uploadPortalBusinessAward(file: Express.Multer.File, businessId: string): Promise<string> {
        this.validateFile(file);
        const key = `PortalBusiness/Public/Awards/${businessId}/${this.generateFileName(file.originalname)}`;
        return this.uploadPublicFile(file, key);
    }

    async uploadPortalBusinessCertificate(file: Express.Multer.File, businessId: string): Promise<string> {
        this.validateFile(file);
        const key = `PortalBusiness/Public/Certificates/${businessId}/${this.generateFileName(file.originalname)}`;
        return this.uploadPublicFile(file, key);
    }

    async uploadPortalBusinessGallery(file: Express.Multer.File, businessId: string): Promise<string> {
        this.validateFile(file);
        const key = `PortalBusiness/Public/Gallery/${businessId}/${this.generateFileName(file.originalname)}`;
        return this.uploadPublicFile(file, key);
    }

    async uploadPortalBusinessMenu(file: Express.Multer.File, businessId: string): Promise<string> {
        this.validateFile(file);
        const key = `PortalBusiness/Public/Menu/${businessId}/${this.generateFileName(file.originalname)}`;
        return this.uploadPublicFile(file, key);
    }

    async uploadPortalBusinessReviewMedia(file: Express.Multer.File, businessId: string): Promise<string> {
        this.validateFile(file);
        const key = `PortalBusiness/Public/Reviews/${businessId}/${this.generateFileName(file.originalname)}`;
        return this.uploadPublicFile(file, key);
    }

    // ─── Delete ──────────────────────────────────────────────────────────────

    async deleteFile(urlOrKey: string): Promise<void> {
        try {
            const key = this.extractKeyFromUrl(urlOrKey);
            await this.r2Client.send(
                new DeleteObjectCommand({ Bucket: this.bucketName, Key: key }),
            );
            this.logger.log(`File deleted: ${key}`);
        } catch (error) {
            this.logger.error(`Failed to delete file: ${error.message}`, error.stack);
            throw new BadRequestException('Failed to delete file');
        }
    }
}
