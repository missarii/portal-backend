import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

@Injectable()
export class WishlistRedisClient implements OnModuleInit, OnModuleDestroy {
    private readonly logger = new Logger(WishlistRedisClient.name);
    readonly client: Redis | null;

    constructor(private readonly config: ConfigService) {
        const enabled = this.config.get<string>('WISHLIST_CACHE_ENABLED', 'true') === 'true';
        const url = this.config.get<string>('REDIS_URL');

        if (!enabled) {
            this.client = null;
            return;
        }

        if (!url) {
            throw new Error('REDIS_URL is required when WISHLIST_CACHE_ENABLED=true');
        }

        const redis = new Redis(url, {
            maxRetriesPerRequest: 3,
            lazyConnect: true,
        });

        redis.on('error', (err) => {
            this.logger.warn(`Redis error: ${err.message}`);
        });

        this.client = redis;
    }

    async onModuleInit() {
        if (!this.client) return;

        const required = this.config.get<string>('WISHLIST_CACHE_REDIS_REQUIRED', 'false') === 'true';

        try {
            await this.client.connect();
        } catch (err: any) {
            const message = `Failed to connect to Redis: ${err?.message ?? err}`;
            if (required) {
                throw new Error(message);
            }
            this.logger.warn(`${message} — wishlist cache will fall back to DB`);
        }
    }

    async onModuleDestroy() {
        if (!this.client || this.client.status === 'end' || this.client.status === 'close') return;
        await this.client.quit();
    }
}
