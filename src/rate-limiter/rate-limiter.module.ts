import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { RateLimiterGuard } from './rate-limiter.guard';
import { RateLimiterService } from './rate-limiter.service';

@Module({
  providers: [
    RateLimiterService,
    RateLimiterGuard,
    {
      provide: APP_GUARD,
      useExisting: RateLimiterGuard,
    },
  ],
  exports: [RateLimiterService],
})
export class RateLimiterModule {}
