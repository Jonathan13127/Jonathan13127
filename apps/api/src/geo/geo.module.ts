import { Module } from '@nestjs/common';
import { GeoController } from './geo.controller.js';
import { GeocodingService } from './geocoding.service.js';
import { RoutingService } from './routing.service.js';

@Module({
  controllers: [GeoController],
  providers: [GeocodingService, RoutingService],
})
export class GeoModule {}
