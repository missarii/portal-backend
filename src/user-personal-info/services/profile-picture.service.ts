import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
    DeleteObjectCommand,
    PutObjectCommand,
    S3Client,
} from '@aws-sdk/client-s3';
import * as crypto from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class ProfilePictureService {
    private readonly logger = new Logger(ProfilePictureService.name);
    private readonly r2Client: S3Client;
    private readonly bucketName: string;
    private readonly publicUrl: string;

    constructor(
        private readonly prisma: PrismaService,
        private readonly config: ConfigService,
    ) {
        const accountId = this.config.get<string>('R2_ACCOUNT_ID', '');
        this.bucketName = this.config.get<string>('R2_BUCKET_NAME', 'portal-lk-bucket');
        this.publicUrl = this.config.get<string>('R2_PUBLIC_URL', '').replace(/\/$/, '');

        this.r2Client = new S3Client({
            region: 'auto',
            endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
            credentials: {
                accessKeyId: this.config.get<string>('R2_ACCESS_KEY_ID', ''),
                secretAccessKey: this.config.get<string>('R2_SECRET_ACCESS_KEY', ''),
            },
        });
    }

    // ─── Upload / replace ─────────────────────────────────────────────────────

    async upload(userId: string, file: Express.Multer.File) {
        this.validateFile(file);

        const user = await this.prisma.user.findUnique({
            where: { id: userId },
            select: { profilePictureUrl: true },
        });

        const url = await this.uploadToR2(file, userId);

        // Delete old R2 object only if it was uploaded by us (not a social provider URL)
        if (user?.profilePictureUrl && this.isOurUrl(user.profilePictureUrl)) {
            await this.deleteFromR2(this.extractKey(user.profilePictureUrl));
        }

        await this.prisma.user.update({
            where: { id: userId },
            data: { profilePictureUrl: url },
        });

        return { profilePictureUrl: url };
    }

    // ─── Remove ───────────────────────────────────────────────────────────────

    async remove(userId: string) {
        const user = await this.prisma.user.findUnique({
            where: { id: userId },
            select: { profilePictureUrl: true },
        });

        if (!user?.profilePictureUrl) {
            return { message: 'No profile picture to remove' };
        }

        if (this.isOurUrl(user.profilePictureUrl)) {
            await this.deleteFromR2(this.extractKey(user.profilePictureUrl));
        }

        await this.prisma.user.update({
            where: { id: userId },
            data: { profilePictureUrl: null },
        });

        return { message: 'Profile picture removed' };
    }

    // ─── Private helpers ──────────────────────────────────────────────────────

    private validateFile(file: Express.Multer.File) {
        if (!file) throw new BadRequestException('No file provided');

        const allowed = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
        if (!allowed.includes(file.mimetype)) {
            throw new BadRequestException('Only JPEG, PNG, and WebP images are allowed');
        }
        if (file.size > 5 * 1024 * 1024) {
            throw new BadRequestException('Profile picture must be under 5MB');
        }
    }

    private async uploadToR2(file: Express.Multer.File, userId: string): Promise<string> {
        const ext = file.originalname.split('.').pop()?.toLowerCase() ?? 'jpg';
        const key = `Ecommerce/Public/Buyer/Profile/${userId}/${crypto.randomUUID()}.${ext}`;

        try {
            await this.r2Client.send(
                new PutObjectCommand({
                    Bucket: this.bucketName,
                    Key: key,
                    Body: file.buffer,
                    ContentType: file.mimetype,
                    Metadata: {
                        'user-id': userId,
                        'upload-timestamp': Date.now().toString(),
                    },
                }),
            );
        } catch (error) {
            this.logger.error(`Failed to upload profile picture: ${error.message}`, error.stack);
            throw new BadRequestException('Failed to upload profile picture');
        }

        return `${this.publicUrl}/${key}`;
    }

    private async deleteFromR2(key: string) {
        try {
            await this.r2Client.send(
                new DeleteObjectCommand({ Bucket: this.bucketName, Key: key }),
            );
        } catch (error) {
            // Non-fatal — log and continue
            this.logger.warn(`Failed to delete old profile picture: ${error.message}`);
        }
    }

    // Returns true only if the URL belongs to our R2 bucket (not Google/Facebook CDN)
    private isOurUrl(url: string): boolean {
        return !!this.publicUrl && url.startsWith(this.publicUrl);
    }

    private extractKey(url: string): string {
        return url.replace(`${this.publicUrl}/`, '');
    }
}
