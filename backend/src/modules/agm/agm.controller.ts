import { Controller, Get, Post, Patch, Body, Param, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';

import { AgmService } from './agm.service';
import {
  VoteDto,
  CastResolutionVoteDto,
  AssignProxyDto,
  CreateResolutionDto,
  CreateAgmMeetingDto,
  UpdateAgmMeetingDto,
} from './dto/agm.dto';
import { CurrentUser, JwtPayload } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { SocietyId } from '../../common/decorators/society.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';

@ApiTags('agm')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('agm')
export class AgmController {
  constructor(private agmService: AgmService) {}

  @Get('meetings')
  getMeetings(@SocietyId() societyId: string, @CurrentUser() user: JwtPayload) {
    return this.agmService.getMeetings(societyId, user.sub);
  }

  @Post('meetings')
  @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
  createMeeting(@SocietyId() societyId: string, @Body() dto: CreateAgmMeetingDto) {
    return this.agmService.createMeeting(societyId, dto);
  }

  @Patch('meetings/:id')
  @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
  updateMeeting(
    @Param('id') id: string,
    @SocietyId() societyId: string,
    @Body() dto: UpdateAgmMeetingDto,
  ) {
    return this.agmService.updateMeeting(id, societyId, dto);
  }

  @Get('meetings/:id/results')
  getResults(@Param('id') id: string, @SocietyId() societyId: string) {
    return this.agmService.getResults(id, societyId);
  }

  @Post('meetings/:id/vote')
  @Roles(UserRole.RESIDENT)
  vote(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
    @SocietyId() societyId: string,
    @Body() dto: VoteDto,
  ) {
    return this.agmService.vote(id, user.sub, societyId, dto);
  }

  @Get('meetings/:id')
  @Roles(UserRole.RESIDENT, UserRole.ADMIN, UserRole.SUPER_ADMIN)
  getMeeting(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
    @SocietyId() societyId: string,
  ) {
    return this.agmService.getMeetingWithMyVotes(id, user.sub, societyId);
  }

  @Post('resolutions')
  @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
  createResolution(@SocietyId() societyId: string, @Body() dto: CreateResolutionDto) {
    return this.agmService.createResolution(societyId, dto);
  }

  @Post('resolutions/:id/vote')
  @Roles(UserRole.RESIDENT)
  castVote(
    @Param('id') resolutionId: string,
    @CurrentUser() user: JwtPayload,
    @SocietyId() societyId: string,
    @Body() dto: CastResolutionVoteDto,
  ) {
    return this.agmService.castResolutionVote(resolutionId, user.sub, societyId, dto.vote);
  }

  @Post('resolutions/:id/proxy')
  @Roles(UserRole.RESIDENT)
  assignProxy(
    @Param('id') resolutionId: string,
    @CurrentUser() user: JwtPayload,
    @SocietyId() societyId: string,
    @Body() dto: AssignProxyDto,
  ) {
    return this.agmService.assignProxy(resolutionId, user.sub, societyId, dto.residentId);
  }
}
