import { HttpModule } from '@nestjs/axios';
import { Module } from '@nestjs/common';

import { MarziMediaClient } from './marzi-media.client';
import { MediaController } from './media.controller';

/**
 * Proxy module for the external Marzi media service. AuthRedis (which holds the
 * parked Marzi access token) is provided globally by JwtCoreModule, so it does
 * not need re-importing here.
 */
@Module({
  imports: [HttpModule], // outbound HTTP to the Marzi media API
  controllers: [MediaController],
  providers: [MarziMediaClient],
  exports: [MarziMediaClient],
})
export class MediaModule {}
