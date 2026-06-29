import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { getPositiveInt } from '../config/config.utils';

export interface FixedWindowCounterResult {
  value: number;
  ttlMs: number;
}

@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private readonly client: Redis;

  constructor(configService: ConfigService) {
    const host = configService.get<string>('REDIS_HOST') ?? 'localhost';
    const port = getPositiveInt(configService, 'REDIS_PORT', 6379);
    const password = configService.get<string>('REDIS_PASSWORD') || undefined;

    this.client = new Redis({
      host,
      port,
      password,
      maxRetriesPerRequest: 3,
      enableReadyCheck: true,
    });

    this.client.on('error', (error) => {
      this.logger.error('Redis connection error', error.stack);
    });
  }

  get(key: string): Promise<string | null> {
    return this.client.get(key);
  }

  setex(key: string, seconds: number, value: string): Promise<'OK'> {
    return this.client.setex(key, seconds, value);
  }

  del(key: string): Promise<number> {
    return this.client.del(key);
  }

  async incrementFixedWindowCounter(
    key: string,
    windowMs: number,
  ): Promise<FixedWindowCounterResult> {
    const replies = await this.client
      .multi()
      .incr(key)
      .pexpire(key, windowMs, 'NX')
      .pttl(key)
      .exec();

    if (!replies || replies.length !== 3) {
      throw new Error('Unexpected Redis fixed-window counter response');
    }

    const value = this.getTransactionNumber(replies[0], 'INCR');
    const ttlMs = this.getTransactionNumber(replies[2], 'PTTL');

    return {
      value,
      ttlMs,
    };
  }

  async onModuleDestroy(): Promise<void> {
    await this.client.quit();
  }

  private getTransactionNumber(
    reply: [Error | null, unknown],
    command: string,
  ): number {
    const [error, value] = reply;

    if (error) {
      throw error;
    }

    const numericValue = Number(value);
    if (!Number.isFinite(numericValue)) {
      throw new Error(`Unexpected Redis ${command} response`);
    }

    return numericValue;
  }
}
