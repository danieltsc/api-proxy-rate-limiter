import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash } from 'node:crypto';
import { getPositiveInt } from '../config/config.utils';
import { RedisService } from '../redis/redis.service';

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetMs: number;
}

@Injectable()
export class RateLimiterService {
  private readonly limit: number;
  private readonly windowMs: number;

  constructor(
    private readonly redisService: RedisService,
    configService: ConfigService,
  ) {
    this.limit = getPositiveInt(configService, 'RATE_LIMIT_MAX_REQUESTS', 5);
    this.windowMs =
      getPositiveInt(configService, 'RATE_LIMIT_WINDOW_SECONDS', 60) * 1000;
  }

  async consume(userId: string): Promise<RateLimitResult> {
    const key = `rate-limit:user:${this.hashUserId(userId)}`;
    const counter = await this.redisService.incrementFixedWindowCounter(
      key,
      this.windowMs,
    );
    const resetMs = counter.ttlMs > 0 ? counter.ttlMs : this.windowMs;

    return {
      allowed: counter.value <= this.limit,
      limit: this.limit,
      remaining: Math.max(this.limit - counter.value, 0),
      resetMs,
    };
  }

  private hashUserId(userId: string): string {
    return createHash('sha256').update(userId).digest('hex');
  }
}
