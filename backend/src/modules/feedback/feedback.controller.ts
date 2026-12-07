import { Controller, Get, Post, Patch, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';

import { SubmitFeedbackDto } from './dto/feedback.dto';
import { FeedbackService } from './feedback.service';
import { CurrentUser, JwtPayload } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { SocietyId } from '../../common/decorators/society.decorator';
import { ActiveUserGuard } from '../../common/guards/active-user.guard';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';

@ApiTags('feedback')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, ActiveUserGuard, RolesGuard)
@Controller('feedback')
export class FeedbackController {
  constructor(private feedbackService: FeedbackService) {}

  @Post()
  @Roles(UserRole.RESIDENT)
  submitFeedback(
    @CurrentUser() user: JwtPayload,
    @SocietyId() societyId: string,
    @Body() dto: SubmitFeedbackDto,
  ) {
    return this.feedbackService.submitFeedback(user.sub, societyId, dto);
  }

  @Get('my')
  @Roles(UserRole.RESIDENT)
  getMyFeedback(@CurrentUser() user: JwtPayload) {
    return this.feedbackService.getMyFeedback(user.sub);
  }

  @Get('/admin/feedback')
  @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
  getAll(@SocietyId() societyId: string, @Query('status') status?: string) {
    return this.feedbackService.getAll(societyId, status);
  }

  @Patch('/admin/feedback/:id/review')
  @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
  markReviewed(
    @Param('id') id: string,
    @SocietyId() societyId: string,
    @Body('adminReply') adminReply?: string,
  ) {
    return this.feedbackService.markReviewed(id, societyId, adminReply);
  }

  @Patch('/admin/feedback/:id/resolve')
  @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
  resolve(
    @Param('id') id: string,
    @SocietyId() societyId: string,
    @Body('adminReply') adminReply?: string,
  ) {
    return this.feedbackService.resolve(id, societyId, adminReply);
  }
}
