import { Controller, Get, Post, Patch, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { LaundryBookingStatus, LaundryType, UserRole } from '@prisma/client';

import {
  CreateLaundryBookingDto,
  LaundryStatusQueryDto,
  MarkPickedUpDto,
  UpdateLaundryStatusDto,
} from './dto/laundry.dto';
import { LaundryService } from './laundry.service';
import { CurrentUser, JwtPayload } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { SocietyId } from '../../common/decorators/society.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';

@ApiTags('laundry')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('laundry')
export class LaundryController {
  constructor(private laundryService: LaundryService) {}

  @Get('slots')
  getSlots(@SocietyId() societyId: string, @Query('date') date: string) {
    return this.laundryService.getSlots(societyId, date);
  }

  @Post('bookings')
  @Roles(UserRole.RESIDENT)
  createBooking(
    @CurrentUser() user: JwtPayload,
    @SocietyId() societyId: string,
    @Body() dto: CreateLaundryBookingDto,
  ) {
    return this.laundryService.createBooking(user.sub, societyId, dto);
  }

  @Get('bookings/my')
  @Roles(UserRole.RESIDENT)
  getMyBookings(@CurrentUser() user: JwtPayload) {
    return this.laundryService.getMyBookings(user.sub);
  }

  @Patch('bookings/:id/cancel')
  @Roles(UserRole.RESIDENT)
  cancelBooking(
    @CurrentUser() user: JwtPayload,
    @SocietyId() societyId: string,
    @Param('id') id: string,
  ) {
    return this.laundryService.cancelBooking(user.sub, id, societyId);
  }

  @Get('/admin/laundry/bookings')
  @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
  getAll(@SocietyId() societyId: string, @Query('status') status?: LaundryBookingStatus) {
    return this.laundryService.getAll(societyId, status);
  }

  @Patch('/admin/laundry/bookings/:id/status')
  @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
  updateStatus(
    @Param('id') id: string,
    @SocietyId() societyId: string,
    @Body() body: UpdateLaundryStatusDto,
  ) {
    return this.laundryService.updateStatus(id, societyId, body.status);
  }

  /** Staff → Laundry pickups. Declared before `:id`, though two segments never match it. */
  @Get('staff/bookings')
  @Roles(UserRole.STAFF)
  getForStaff(@SocietyId() societyId: string, @Query() query: LaundryStatusQueryDto) {
    return this.laundryService.getForStaff(societyId, query.status);
  }

  @Get(':id')
  @Roles(UserRole.RESIDENT, UserRole.STAFF, UserRole.ADMIN, UserRole.SUPER_ADMIN)
  getBookingById(
    @Param('id') id: string,
    @SocietyId() societyId: string,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.laundryService.getBookingById(id, societyId, {
      userId: user.sub,
      role: user.role,
    });
  }

  @Patch(':id/pickup')
  @Roles(UserRole.STAFF, UserRole.ADMIN, UserRole.SUPER_ADMIN)
  markPickedUp(
    @Param('id') id: string,
    @SocietyId() societyId: string,
    @Body() dto: MarkPickedUpDto,
  ) {
    return this.laundryService.markPickedUp(id, societyId, dto);
  }

  @Get(':id/photo-upload-url')
  @Roles(UserRole.STAFF, UserRole.ADMIN, UserRole.SUPER_ADMIN)
  getPhotoUploadUrl(
    @Param('id') id: string,
    @SocietyId() societyId: string,
    @Query('contentType') contentType?: string,
  ) {
    return this.laundryService.getPhotoUploadUrl(id, societyId, contentType);
  }
}
