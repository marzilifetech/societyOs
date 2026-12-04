import { HttpModule } from '@nestjs/axios';
import { Module } from '@nestjs/common';

import { MarziEventsClient } from './marzi-events.client';
import { MarziEventsController } from './marzi-events.controller';
import { MarziEventsService } from './marzi-events.service';

/**
 * Marzi's events for residents. AuthRedis (which holds each resident's parked
 * Marzi access token) is provided globally by JwtCoreModule.
 */
@Module({
  imports: [HttpModule], // outbound HTTP to the Marzi events API
  controllers: [MarziEventsController],
  providers: [MarziEventsClient, MarziEventsService],
})
export class MarziEventsModule {}
