import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';
import { WISHLIST_CACHE } from './cache/wishlist-cache.port';
import { RedisWishlistCache } from './cache/redis-wishlist.cache';
import { WishlistRedisClient } from './cache/redis-client.provider';
import { WishlistController } from './controllers/wishlist.controller';
import { ProductIdResolver } from './services/product-id.resolver';
import { WishlistItemMapper } from './services/wishlist-item.mapper';
import { WishlistRepository } from './services/wishlist.repository';
import { WishlistService } from './services/wishlist.service';

@Module({
    imports: [PrismaModule, AuthModule, ConfigModule],
    controllers: [WishlistController],
    providers: [
        WishlistRedisClient,
        WishlistService,
        WishlistRepository,
        ProductIdResolver,
        WishlistItemMapper,
        { provide: WISHLIST_CACHE, useClass: RedisWishlistCache },
    ],
    exports: [WishlistService],
})
export class WishlistModule {}
