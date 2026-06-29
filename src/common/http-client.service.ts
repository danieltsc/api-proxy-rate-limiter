import { Injectable, InternalServerErrorException, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { getPositiveInt } from '../config/config.utils';

@Injectable()
export class HttpClientService {
  private readonly logger = new Logger(HttpClientService.name);
  private readonly timeoutMs: number;

  constructor(private readonly configService: ConfigService) {
    this.timeoutMs = getPositiveInt(
      this.configService,
      'EXTERNAL_API_TIMEOUT_MS',
      5000,
    );
  }

  async getJson<T>(
    url: URL,
    headers: Record<string, string> = {},
  ): Promise<T> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await fetch(url, {
        method: 'GET',
        headers,
        signal: controller.signal,
      });

      if (!response.ok) {
        this.logger.warn(
          `External API returned ${response.status} for ${url.origin}${url.pathname}`,
        );
        throw new InternalServerErrorException('External API request failed');
      }

      return (await response.json()) as T;
    } catch (error) {
      if (error instanceof InternalServerErrorException) {
        throw error;
      }

      this.logger.error(
        `External API request failed for ${url.origin}${url.pathname}`,
        error instanceof Error ? error.stack : undefined,
      );
      throw new InternalServerErrorException('External API request failed');
    } finally {
      clearTimeout(timeout);
    }
  }
}
