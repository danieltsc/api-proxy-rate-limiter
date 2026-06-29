import { ConfigService } from '@nestjs/config';

export function getPositiveInt(
  configService: ConfigService,
  key: string,
  fallback: number,
): number {
  const rawValue = configService.get<string>(key);
  const value = Number(rawValue);

  if (Number.isInteger(value) && value > 0) {
    return value;
  }

  return fallback;
}
