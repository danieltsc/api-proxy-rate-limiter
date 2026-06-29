import { Module } from '@nestjs/common';
import { HttpClientService } from '../common/http-client.service';
import { WeatherController } from './weather.controller';
import { WeatherService } from './weather.service';

@Module({
  controllers: [WeatherController],
  providers: [WeatherService, HttpClientService],
})
export class WeatherModule {}
