import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { WISHLIST_EMPTY_SENTINEL } from '../wishlist.constants';
import { WishlistCachePort } from './wishlist-cache.port';
import { WishlistRedisClient } from './redis-client.provider';

@Injectable()
export class RedisWishlistCache implements WishlistCachePort {
    private readonly prefix: string;
    private readonly ttlSec: number;

    constructor(
        private readonly redis: WishlistRedisClient,
        config: ConfigService,
    ) {
        this.prefix = config.get<string>('WISHLIST_CACHE_KEY_PREFIX', 'wishlist');
        this.ttlSec = config.get<number>('WISHLIST_CACHE_TTL_SEC', 600);
    }

    private idsKey(userId: string) {
        return `${this.prefix}:ids:${userId}`;
    }

    private get redisClient() {
        if (!this.redis.client) throw new Error('Redis client is not available');
        return this.redis.client;
    }

    async getProductIds(userId: string): Promise<string[] | null> {
        const members = await this.redisClient.smembers(this.idsKey(userId));
        if (!members.length) return null;
        if (members.length === 1 && members[0] === WISHLIST_EMPTY_SENTINEL) return [];
        return members;
    }

    async setProductIds(userId: string, productIds: string[]) {
        const key = this.idsKey(userId);
        const pipeline = this.redisClient.pipeline();
        pipeline.del(key);
        if (productIds.length) {
            pipeline.sadd(key, ...productIds);
        } else {
            pipeline.sadd(key, WISHLIST_EMPTY_SENTINEL);
        }
        pipeline.expire(key, this.ttlSec);
        await pipeline.exec();
    }

    async isProductWishlisted(userId: string, productId: string): Promise<boolean | null> {
        const key = this.idsKey(userId);
        const exists = await this.redisClient.exists(key);
        if (!exists) return null;
        return (await this.redisClient.sismember(key, productId)) === 1;
    }

    async getCount(userId: string): Promise<number | null> {
        const key = this.idsKey(userId);
        const exists = await this.redisClient.exists(key);
        if (!exists) return null;

        const card = await this.redisClient.scard(key);
        if (card === 1 && (await this.redisClient.sismember(key, WISHLIST_EMPTY_SENTINEL)) === 1) {
            return 0;
        }
        return card;
    }

    async invalidate(userId: string) {
        await this.redisClient.del(this.idsKey(userId));
    }
}
