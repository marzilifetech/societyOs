import { HttpModule } from '@nestjs/axios';
import { Module } from '@nestjs/common';

import { MarziBookingLinkClient } from './marzi-booking-link.client';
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
  providers: [MarziEventsClient, MarziBookingLinkClient, MarziEventsService],
})
export class MarziEventsModule {}
