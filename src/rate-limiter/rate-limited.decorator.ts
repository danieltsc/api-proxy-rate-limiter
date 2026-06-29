import { SetMetadata } from '@nestjs/common';

export const RATE_LIMITED_KEY = 'rate_limited';

export const RateLimited = (): ClassDecorator & MethodDecorator =>
  SetMetadata(RATE_LIMITED_KEY, true);
