import { Controller, Get, Post, Patch, Delete, Body, Param, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';

import { CreateEventDto, UpdateEventDto } from './dto/event.dto';
import { EventService } from './event.service';
import { CurrentUser, JwtPayload } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { SocietyId } from '../../common/decorators/society.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';

@ApiTags('events')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('events')
export class EventController {
  constructor(private eventService: EventService) {}

  @Get()
  getEvents(@SocietyId() societyId: string, @CurrentUser() user: JwtPayload) {
    // `myRegistration` is personalisation, so it keys on whether the caller
    // actually lives here. A committee member holding role=ADMIN is still a
    // resident, and previously saw none of their own event registrations.
    const isResident = user.isResident || user.role === UserRole.RESIDENT;
    return this.eventService.getEvents(societyId, isResident ? user.sub : undefined);
  }

  @Get(':id')
  getEvent(
    @Param('id') id: string,
    @SocietyId() societyId: string,
    @CurrentUser() user: JwtPayload,
  ) {
    const isResident = user.isResident || user.role === UserRole.RESIDENT;
    return this.eventService.getEventForViewer(id, societyId, isResident ? user.sub : undefined);
  }

  @Post(':id/register')
  @Roles(UserRole.RESIDENT)
  register(@Param('id') eventId: string, @CurrentUser() user: JwtPayload) {
    return this.eventService.register(eventId, user.sub);
  }

  @Delete(':id/register')
  @Roles(UserRole.RESIDENT)
  cancelRegistrationDelete(@Param('id') eventId: string, @CurrentUser() user: JwtPayload) {
    return this.eventService.cancelRegistration(eventId, user.sub);
  }

  // PATCH alias used by resident-app
  @Patch(':id/cancel-registration')
  @Roles(UserRole.RESIDENT)
  cancelRegistrationPatch(@Param('id') eventId: string, @CurrentUser() user: JwtPayload) {
    return this.eventService.cancelRegistration(eventId, user.sub);
  }

  @Post()
  @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
  create(@SocietyId() societyId: string, @Body() dto: CreateEventDto) {
    return this.eventService.create(societyId, dto);
  }

  @Patch(':id/cancel')
  @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
  cancel(@Param('id') id: string, @SocietyId() societyId: string) {
    return this.eventService.cancelEvent(id, societyId);
  }

  @Patch('admin/:id')
  @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
  update(@Param('id') id: string, @SocietyId() societyId: string, @Body() dto: UpdateEventDto) {
    return this.eventService.update(id, dto, societyId);
  }

  @Delete('admin/:id')
  @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
  remove(@Param('id') id: string, @SocietyId() societyId: string) {
    return this.eventService.remove(id, societyId);
  }

  @Post(':id/feedback')
  @Roles(UserRole.RESIDENT)
  submitFeedback(
    @Param('id') eventId: string,
    @CurrentUser() user: JwtPayload,
    @Body('rating') rating?: number,
    @Body('ratings') ratings?: { overall?: number },
    @Body('comment') comment?: string,
    @Body('feedback') feedback?: string,
  ) {
    const resolvedRating = rating ?? ratings?.overall ?? 0;
    const resolvedComment = comment ?? feedback;
    return this.eventService.submitFeedback(eventId, user.sub, resolvedRating, resolvedComment);
  }
}
