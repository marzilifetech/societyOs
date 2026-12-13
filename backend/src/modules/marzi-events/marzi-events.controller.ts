import {
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';

import { ListMarziEventsQueryDto } from './dto/list-marzi-events.query';
import { MarziEventsService } from './marzi-events.service';
import { CurrentUser, JwtPayload } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';

/**
 * Marzi's events (the ones on the Marzi website), for the resident app's
 * Marzi tab. Every call acts as the signed-in resident through the Marzi
 * session the backend holds for them. See {@link MarziEventsService}.
 */
@ApiTags('marzi-events')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('marzi-events')
export class MarziEventsController {
  constructor(private readonly events: MarziEventsService) {}

  @Get()
  list(@CurrentUser() user: JwtPayload, @Query() query: ListMarziEventsQueryDto) {
    return this.events.list(user.sub, { page: query.page, city: query.city });
  }

  @Get(':id')
  detail(@CurrentUser() user: JwtPayload, @Param('id', ParseUUIDPipe) id: string) {
    return this.events.detail(user.sub, id);
  }

  /**
   * A one-time link that opens this event's register page on the Marzi
   * website already signed in, for paid events. The phone is the caller's
   * own (from their token); nothing in the request can choose it.
   */
  @Post(':id/booking-link')
  @HttpCode(201)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  bookingLink(@CurrentUser() user: JwtPayload, @Param('id', ParseUUIDPipe) id: string) {
    return this.events.bookingLink({ sub: user.sub, phone: user.phone }, id);
  }

  /** Books one seat at a free event. Paid events are booked on the Marzi website. */
  @Post(':id/bookings')
  @HttpCode(201)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  book(@CurrentUser() user: JwtPayload, @Param('id', ParseUUIDPipe) id: string) {
    return this.events.book(user.sub, id);
  }
}
