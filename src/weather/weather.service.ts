import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpClientService } from '../common/http-client.service';
import { getPositiveInt } from '../config/config.utils';
import { RedisService } from '../redis/redis.service';
import { WeatherResponseDto } from './dto/weather-response.dto';

interface NominatimLocation {
  lat: string;
  lon: string;
}

interface OpenMeteoCurrentWeather {
  temperature: number;
  windspeed: number;
  winddirection: number;
}

interface OpenMeteoResponse {
  current_weather?: OpenMeteoCurrentWeather;
}

@Injectable()
export class WeatherService {
  private readonly logger = new Logger(WeatherService.name);
  private readonly cacheTtlSeconds: number;
  private readonly nominatimBaseUrl: string;
  private readonly openMeteoBaseUrl: string;
  private readonly nominatimUserAgent: string;
  private readonly inFlightRequests = new Map<
    string,
    Promise<WeatherResponseDto>
  >();

  constructor(
    private readonly redisService: RedisService,
    private readonly httpClientService: HttpClientService,
    configService: ConfigService,
  ) {
    this.cacheTtlSeconds = getPositiveInt(
      configService,
      'WEATHER_CACHE_TTL_SECONDS',
      60,
    );
    this.nominatimBaseUrl =
      configService.get<string>('NOMINATIM_BASE_URL') ??
      'https://nominatim.openstreetmap.org/search';
    this.openMeteoBaseUrl =
      configService.get<string>('OPEN_METEO_BASE_URL') ??
      'https://api.open-meteo.com/v1/forecast';
    this.nominatimUserAgent =
      configService.get<string>('NOMINATIM_USER_AGENT') ??
      'api-proxy-rate-limiter/1.0';
  }

  async getWeather(city: string): Promise<WeatherResponseDto> {
    const normalizedCity = this.normalizeCity(city);
    const cacheKey = this.getCacheKey(normalizedCity);
    const cachedWeather = await this.getCachedWeather(cacheKey);

    if (cachedWeather) {
      return cachedWeather;
    }

    const inFlightRequest = this.inFlightRequests.get(cacheKey);
    if (inFlightRequest) {
      return inFlightRequest;
    }

    const request = this.fetchAndCacheWeather(normalizedCity, cacheKey).finally(
      () => {
        this.inFlightRequests.delete(cacheKey);
      },
    );

    this.inFlightRequests.set(cacheKey, request);
    return request;
  }

  private normalizeCity(city: string): string {
    const normalized = city.trim().replace(/\s+/g, ' ').toLowerCase();

    if (!normalized) {
      throw new BadRequestException('city query parameter is required');
    }

    return normalized;
  }

  private getCacheKey(normalizedCity: string): string {
    return `weather:city:${encodeURIComponent(normalizedCity)}`;
  }

  private async getCachedWeather(
    cacheKey: string,
  ): Promise<WeatherResponseDto | null> {
    const cached = await this.redisService.get(cacheKey);

    if (!cached) {
      return null;
    }

    try {
      return JSON.parse(cached) as WeatherResponseDto;
    } catch (error) {
      this.logger.warn(`Invalid cached weather payload for ${cacheKey}`);
      await this.redisService.del(cacheKey);
      return null;
    }
  }

  private async fetchAndCacheWeather(
    normalizedCity: string,
    cacheKey: string,
  ): Promise<WeatherResponseDto> {
    try {
      const coordinates = await this.fetchCoordinates(normalizedCity);
      const weather = await this.fetchWeather(
        coordinates.lat,
        coordinates.lon,
      );

      await this.redisService.setex(
        cacheKey,
        this.cacheTtlSeconds,
        JSON.stringify(weather),
      );

      return weather;
    } catch (error) {
      if (
        error instanceof BadRequestException ||
        error instanceof NotFoundException
      ) {
        throw error;
      }

      this.logger.error(
        `Failed to fetch weather data for city "${normalizedCity}"`,
        error instanceof Error ? error.stack : undefined,
      );
      throw new InternalServerErrorException('Failed to fetch weather data');
    }
  }

  private async fetchCoordinates(
    city: string,
  ): Promise<{ lat: string; lon: string }> {
    const url = new URL(this.nominatimBaseUrl);
    url.searchParams.set('q', city);
    url.searchParams.set('format', 'json');
    url.searchParams.set('limit', '1');

    const locations = await this.httpClientService.getJson<NominatimLocation[]>(
      url,
      {
        'User-Agent': this.nominatimUserAgent,
      },
    );

    const [location] = locations;
    if (!location?.lat || !location.lon) {
      throw new NotFoundException('City not found');
    }

    return {
      lat: location.lat,
      lon: location.lon,
    };
  }

  private async fetchWeather(
    latitude: string,
    longitude: string,
  ): Promise<WeatherResponseDto> {
    const url = new URL(this.openMeteoBaseUrl);
    url.searchParams.set('latitude', latitude);
    url.searchParams.set('longitude', longitude);
    url.searchParams.set('current_weather', 'true');

    const weatherResponse =
      await this.httpClientService.getJson<OpenMeteoResponse>(url);
    const currentWeather = weatherResponse.current_weather;

    if (!currentWeather) {
      throw new InternalServerErrorException('Open-Meteo response is missing current weather');
    }

    return {
      temperature: currentWeather.temperature,
      windspeed: currentWeather.windspeed,
      winddirection: currentWeather.winddirection,
    };
  }
}
