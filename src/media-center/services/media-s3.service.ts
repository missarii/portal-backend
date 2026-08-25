import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import {
    S3Client,
    PutObjectCommand,
    DeleteObjectCommand,
    CopyObjectCommand,
    GetObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';

@Injectable()
export class MediaS3Service {
    private readonly logger = new Logger(MediaS3Service.name);
    private readonly r2Client: S3Client;
    private readonly bucketName: string;
    private readonly publicUrl: string;
    private readonly maxImageSize = 10 * 1024 * 1024; // 10MB
    private readonly maxVideoSize = 20 * 1024 * 1024; // 20MB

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

        this.logger.log(`Media R2 Service initialized with bucket: ${this.bucketName}`);
    }

    // ─── Validation ──────────────────────────────────────────────────────────

    private validateMediaFile(file: Express.Multer.File): { fileType: 'IMAGE' | 'VIDEO' } {
        if (!file) throw new BadRequestException('No file provided');

        const imageTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif'];
        const videoTypes = ['video/mp4'];

        if (imageTypes.includes(file.mimetype)) {
            if (file.size > this.maxImageSize) {
                throw new BadRequestException('Image size must be under 10MB');
            }
            return { fileType: 'IMAGE' };
        }

        if (videoTypes.includes(file.mimetype)) {
            if (file.size > this.maxVideoSize) {
                throw new BadRequestException('Video size must be under 20MB');
            }
            return { fileType: 'VIDEO' };
        }

        throw new BadRequestException(
            'Invalid file type. Only JPEG, PNG, WEBP, GIF images and MP4 videos are allowed',
        );
    }

    private generateMediaFileName(originalName: string, partnerId: string): string {
        const timestamp = Date.now();
        const randomString = crypto.randomBytes(8).toString('hex');
        const extension = originalName.split('.').pop()?.toLowerCase();
        return `${partnerId}-${timestamp}-${randomString}.${extension}`;
    }

    // ─── Signed URL ──────────────────────────────────────────────────────────

    /**
     * Generate a pre-signed GET URL for a private R2 media file.
     * @param key       The R2 object key (s3Key stored in DB)
     * @param expiresIn TTL in seconds (default 3600 = 1 hour)
     */
    async getSignedUrl(key: string, expiresIn = 3600): Promise<string> {
        if (!key) return key;
        const command = new GetObjectCommand({ Bucket: this.bucketName, Key: key });
        return getSignedUrl(this.r2Client, command, { expiresIn });
    }

    // ─── Upload ───────────────────────────────────────────────────────────────

    /**
     * Upload a media file to R2.
     * Returns:
     *   - s3Key:    Always the R2 object key (used for signed URLs and deletion)
     *   - s3Url:    Public URL for public files; empty string for private files
     *   - fileName: Generated filename
     *   - fileType: IMAGE | VIDEO
     */
    async uploadMediaFile(
        file: Express.Multer.File,
        partnerId: string,
        isPublic = false,
    ): Promise<{
        s3Url: string;
        s3Key: string;
        fileName: string;
        fileType: 'IMAGE' | 'VIDEO';
    }> {
        const { fileType } = this.validateMediaFile(file);
        const fileName = this.generateMediaFileName(file.originalname, partnerId);
        const visibility = isPublic ? 'Public' : 'Private';
        const mediaType = fileType.toLowerCase();
        const key = `Ecommerce/${visibility}/Seller/MediaCenter/${partnerId}/${mediaType}s/${fileName}`;

        try {
            await this.r2Client.send(
                new PutObjectCommand({
                    Bucket: this.bucketName,
                    Key: key,
                    Body: file.buffer,
                    ContentType: file.mimetype,
                    Metadata: {
                        'original-name': file.originalname,
                        'partner-id': partnerId,
                        'file-type': fileType,
                        'upload-timestamp': Date.now().toString(),
                    },
                }),
            );

            // Public files get a permanent URL; private files get empty s3Url
            // (access via getSignedUrl using s3Key)
            const s3Url = isPublic ? `${this.publicUrl}/${key}` : '';
            this.logger.log(`Media file uploaded: ${key} (${isPublic ? 'public' : 'private'})`);

            return { s3Url, s3Key: key, fileName, fileType };
        } catch (error) {
            this.logger.error(`Failed to upload media file: ${error.message}`, error.stack);
            throw new BadRequestException('Failed to upload media file');
        }
    }

    // ─── Delete ───────────────────────────────────────────────────────────────

    async deleteMediaFile(s3Key: string): Promise<void> {
        try {
            await this.r2Client.send(
                new DeleteObjectCommand({ Bucket: this.bucketName, Key: s3Key }),
            );
            this.logger.log(`Media file deleted: ${s3Key}`);
        } catch (error) {
            this.logger.error(`Failed to delete media file: ${error.message}`, error.stack);
            throw new BadRequestException('Failed to delete media file');
        }
    }

    // ─── Copy ─────────────────────────────────────────────────────────────────

    async copyMediaFile(
        sourceS3Key: string,
        partnerId: string,
        originalFileName: string,
        fileType: 'IMAGE' | 'VIDEO',
        isPublic: boolean,
        mimeType: string,
    ): Promise<{ s3Url: string; s3Key: string; fileName: string }> {
        try {
            const fileName = this.generateMediaFileName(originalFileName, partnerId);
            const visibility = isPublic ? 'Public' : 'Private';
            const mediaType = fileType.toLowerCase();
            const newKey = `Ecommerce/${visibility}/Seller/MediaCenter/${partnerId}/${mediaType}s/${fileName}`;

            await this.r2Client.send(
                new CopyObjectCommand({
                    Bucket: this.bucketName,
                    CopySource: `${this.bucketName}/${sourceS3Key}`,
                    Key: newKey,
                    ContentType: mimeType,
                    Metadata: {
                        'original-name': originalFileName,
                        'partner-id': partnerId,
                        'file-type': fileType,
                        'copy-timestamp': Date.now().toString(),
                    },
                    MetadataDirective: 'REPLACE',
                }),
            );

            const s3Url = isPublic ? `${this.publicUrl}/${newKey}` : '';
            this.logger.log(`Media file copied: ${sourceS3Key} → ${newKey}`);

            return { s3Url, s3Key: newKey, fileName };
        } catch (error) {
            this.logger.error(`Failed to copy media file: ${error.message}`, error.stack);
            throw new BadRequestException('Failed to copy media file');
        }
    }

    // ─── Update visibility (move between Public/Private paths) ───────────────

    async updateFileVisibility(
        currentS3Key: string,
        partnerId: string,
        fileName: string,
        fileType: 'IMAGE' | 'VIDEO',
        isPublic: boolean,
        mimeType: string,
    ): Promise<string> {
        try {
            const visibility = isPublic ? 'Public' : 'Private';
            const mediaType = fileType.toLowerCase();
            const newKey = `Ecommerce/${visibility}/Seller/MediaCenter/${partnerId}/${mediaType}s/${fileName}`;

            if (currentS3Key === newKey) {
                return isPublic ? `${this.publicUrl}/${newKey}` : '';
            }

            // Step 1: Copy to new path
            await this.r2Client.send(
                new CopyObjectCommand({
                    Bucket: this.bucketName,
                    CopySource: `${this.bucketName}/${currentS3Key}`,
                    Key: newKey,
                    ContentType: mimeType,
                    Metadata: {
                        'partner-id': partnerId,
                        'file-type': fileType,
                        'visibility-updated': Date.now().toString(),
                    },
                    MetadataDirective: 'REPLACE',
                }),
            );

            // Step 2: Delete from old path
            await this.r2Client.send(
                new DeleteObjectCommand({ Bucket: this.bucketName, Key: currentS3Key }),
            );

            const newUrl = isPublic ? `${this.publicUrl}/${newKey}` : '';
            this.logger.log(`File visibility updated: ${currentS3Key} → ${newKey}`);
            return newUrl;
        } catch (error) {
            this.logger.error(`Failed to update file visibility: ${error.message}`, error.stack);
            throw new BadRequestException('Failed to update file visibility');
        }
    }
}
