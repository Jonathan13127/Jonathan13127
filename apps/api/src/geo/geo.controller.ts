import { Controller, Get, Query } from '@nestjs/common';
import { GeocodingService } from './geocoding.service.js';
import { RoutingService } from './routing.service.js';
import { routeQuerySchema, searchQuerySchema, type RouteQuery, type SearchQuery } from './geo.schemas.js';

@Controller()
export class GeoController {
  constructor(
    private readonly geocoding: GeocodingService,
    private readonly routing: RoutingService,
  ) {}

  @Get('search')
  search(@Query({ schema: searchQuerySchema }) query: SearchQuery) {
    return this.geocoding.search(query);
  }

  @Get('route')
  route(@Query({ schema: routeQuerySchema }) query: RouteQuery) {
    return this.routing.route(query);
  }
}
