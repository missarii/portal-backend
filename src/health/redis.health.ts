import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  HealthIndicatorResult,
  HealthIndicatorService,
} from '@nestjs/terminus';
import Redis from 'ioredis';

@Injectable()
export class RedisHealthIndicator {
  constructor(
    private readonly healthIndicatorService: HealthIndicatorService,
    private readonly config: ConfigService,
  ) {}

  async pingCheck(key: string): Promise<HealthIndicatorResult> {
    const check = this.healthIndicatorService.check(key);
    const url = this.config.get<string>('REDIS_URL');

    if (!url) {
      return check.down({ message: 'REDIS_URL is not configured' });
    }

    const redis = new Redis(url, {
      maxRetriesPerRequest: 1,
      connectTimeout: 1000,
      lazyConnect: true,
    });

    try {
      await redis.connect();
      const result = await redis.ping();
      if (result === 'PONG') {
        return check.up();
      }
      return check.down({ message: 'Unexpected ping response' });
    } catch (error) {
      return check.down({
        message: error instanceof Error ? error.message : 'Redis ping failed',
      });
    } finally {
      redis.disconnect();
    }
  }
}
