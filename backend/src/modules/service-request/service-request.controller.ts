import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  Query,
  UseGuards,
  Header,
  StreamableFile,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { ServiceRequestStatus, UserRole } from '@prisma/client';

import {
  CreateServiceRequestDto,
  UpdateServiceRequestStatusDto,
  RateServiceRequestDto,
  ServicePhotoUploadQueryDto,
  ConfirmServicePhotoDto,
  AddServiceTaskNoteDto,
  CompleteServiceRequestDto,
  DisputeResponseDto,
  ProofServiceRequestDto,
  RaiseDisputeDto,
  AssignWithScheduleDto,
  RejectTaskDto,
  ServiceRequestListQueryDto,
} from './dto/service-request.dto';
import { ServiceRequestService } from './service-request.service';
import { CurrentUser, JwtPayload } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { SocietyId } from '../../common/decorators/society.decorator';
import { ActiveUserGuard } from '../../common/guards/active-user.guard';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { toPage } from '../../common/pagination/pagination';

@ApiTags('service-requests')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, ActiveUserGuard, RolesGuard)
@Controller('service-requests')
export class ServiceRequestController {
  constructor(private srService: ServiceRequestService) {}

  @Post()
  @Roles(UserRole.RESIDENT)
  create(
    @CurrentUser() user: JwtPayload,
    @SocietyId() societyId: string,
    @Body() dto: CreateServiceRequestDto,
  ) {
    return this.srService.create(user.sub, societyId, dto);
  }

  @Get('my')
  @Roles(UserRole.RESIDENT)
  myRequests(@CurrentUser() user: JwtPayload, @SocietyId() societyId: string) {
    return this.srService.findByResident(user.sub, societyId);
  }

  @Patch(':id/cancel')
  @Roles(UserRole.RESIDENT)
  cancelMine(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
    @SocietyId() societyId: string,
  ) {
    return this.srService.cancelByResident(user.sub, societyId, id);
  }

  @Get('assigned')
  @Roles(UserRole.STAFF)
  assignedRequests(@CurrentUser() user: JwtPayload, @SocietyId() societyId: string) {
    return this.srService.findByStaff(user.sub, societyId);
  }

  @Get()
  @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
  async allRequests(
    @SocietyId() societyId: string,
    @CurrentUser() user: JwtPayload,
    @Query() query: ServiceRequestListQueryDto,
  ) {
    const rows = await this.srService.findBySociety(
      societyId,
      query.status as ServiceRequestStatus | undefined,
      user.managedBlocks,
      query,
    );
    return toPage(rows, query);
  }

  /**
   * Full CSV export for the current filters.
   *
   * Declared BEFORE the `:id`-shaped routes below: Nest/Express match in
   * declaration order, so a `:id` route placed first would swallow
   * `/service-requests/export` and try to load a request with id "export".
   */
  @Get('export')
  @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
  @Header('Content-Type', 'text/csv')
  @Header('Content-Disposition', 'attachment; filename="service-requests.csv"')
  async exportCsv(
    @SocietyId() societyId: string,
    @CurrentUser() user: JwtPayload,
    @Query('status') status?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ): Promise<StreamableFile> {
    const csv = await this.srService.exportCsv(societyId, {
      status,
      from,
      to,
      managedBlocks: user.managedBlocks,
    });
    return new StreamableFile(Buffer.from(csv, 'utf8'));
  }

  @Get(':id/photo-upload-url')
  @Roles(UserRole.STAFF)
  photoUploadUrl(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
    @SocietyId() societyId: string,
    @Query() q: ServicePhotoUploadQueryDto,
  ) {
    return this.srService.getPhotoUploadUrl(id, user.sub, societyId, q.phase, q.contentType);
  }

  @Get(':id/photos/presign')
  @Roles(UserRole.STAFF)
  photosPresign(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
    @SocietyId() societyId: string,
    @Query() q: ServicePhotoUploadQueryDto,
  ) {
    return this.srService.getPhotoUploadUrl(id, user.sub, societyId, q.phase, q.contentType);
  }

  @Get(':id/voice-upload-url')
  @Roles(UserRole.STAFF)
  voiceUploadUrl(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
    @SocietyId() societyId: string,
    @Query('contentType') contentType?: string,
  ) {
    return this.srService.getVoiceUploadUrl(id, user.sub, societyId, contentType);
  }

  @Get(':id')
  @Roles(UserRole.RESIDENT, UserRole.ADMIN, UserRole.SUPER_ADMIN, UserRole.STAFF)
  findOne(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
    @SocietyId() societyId: string,
  ) {
    // @SocietyId(), not the token's home society: a super admin who switched
    // society got SOCIETY_MISMATCH opening every request in the list.
    if (user.role === UserRole.RESIDENT) {
      return this.srService.findOne(id, { residentUserId: user.sub, societyId });
    }
    // Staff only see tasks assigned to them (with the resident's contact
    // details); this returned any request in the society.
    if (user.role === UserRole.STAFF) {
      return this.srService.findOneForStaff(id, user.sub, societyId);
    }
    return this.srService.findOne(id, { societyId });
  }

  /**
   * Accept / decline an assigned task.
   *
   * These back the "Accept" and "Decline" buttons on the task-assignment push.
   * The app previously called `/tasks/:id/accept` and `/tasks/:id/reject`,
   * which do not exist on any controller — there is no `/tasks` prefix in this
   * API — so every lockscreen action was a silent 404.
   */
  @Post(':id/accept')
  @Roles(UserRole.STAFF)
  acceptTask(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
    @SocietyId() societyId: string,
  ) {
    return this.srService.acceptTask(id, user.sub, societyId);
  }

  @Post(':id/reject')
  @Roles(UserRole.STAFF)
  rejectTask(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
    @SocietyId() societyId: string,
    @Body() dto: RejectTaskDto,
  ) {
    return this.srService.rejectTask(id, user.sub, societyId, dto?.reason);
  }

  @Post(':id/photos')
  @Roles(UserRole.STAFF)
  confirmPhoto(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
    @SocietyId() societyId: string,
    @Body() dto: ConfirmServicePhotoDto,
  ) {
    return this.srService.confirmPhoto(
      id,
      user.sub,
      societyId,
      dto.key,
      dto.phase,
      dto.lat,
      dto.lng,
      dto.takenAt,
    );
  }

  @Post(':id/notes')
  @Roles(UserRole.STAFF)
  addNote(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
    @SocietyId() societyId: string,
    @Body() dto: AddServiceTaskNoteDto,
  ) {
    return this.srService.addTaskNote(id, user.sub, societyId, dto.body, dto.voiceUrl);
  }

  @Post(':id/proof')
  @Roles(UserRole.STAFF)
  proof(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
    @SocietyId() societyId: string,
    @Body() dto: ProofServiceRequestDto,
  ) {
    return this.srService.proof(id, user.sub, societyId, dto.photoUrl);
  }

  @Patch(':id/complete')
  @Roles(UserRole.STAFF)
  complete(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
    @SocietyId() societyId: string,
    @Body() dto: CompleteServiceRequestDto,
  ) {
    return this.srService.completeWork(id, user.sub, societyId, dto.photoUrls, dto.notes);
  }

  @Post(':id/dispute-response')
  @Roles(UserRole.STAFF)
  disputeResponse(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
    @SocietyId() societyId: string,
    @Body() dto: DisputeResponseDto,
  ) {
    return this.srService.disputeResponse(
      id,
      user.sub,
      societyId,
      dto.response,
      dto.photoUrls ?? [],
    );
  }

  @Patch(':id/status')
  @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN, UserRole.STAFF)
  updateStatus(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
    @SocietyId() societyId: string,
    @Body() dto: UpdateServiceRequestStatusDto,
  ) {
    return this.srService.updateStatus(id, societyId, dto, { userId: user.sub, role: user.role });
  }

  @Patch(':id/assign')
  @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
  assign(
    @Param('id') id: string,
    @SocietyId() societyId: string,
    @Body() dto: AssignWithScheduleDto,
  ) {
    const staffIds = dto.staffIds?.length ? dto.staffIds : dto.staffId ? [dto.staffId] : [];
    return this.srService.assignStaffWithSchedule(id, societyId, staffIds, dto.scheduledTime);
  }

  @Post(':id/auto-assign')
  @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
  autoAssign(
    @Param('id') id: string,
    @SocietyId() societyId: string,
    @Body() body: { scheduledTime?: string },
  ) {
    return this.srService.autoAssign(id, societyId, body.scheduledTime);
  }

  @Post(':id/confirm')
  @Roles(UserRole.RESIDENT)
  confirm(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
    @SocietyId() societyId: string,
  ) {
    return this.srService.confirmCompletion(id, user.sub, societyId);
  }

  @Post(':id/dispute')
  @Roles(UserRole.RESIDENT)
  dispute(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
    @SocietyId() societyId: string,
    @Body() dto: RaiseDisputeDto,
  ) {
    return this.srService.raiseDispute(id, user.sub, societyId, dto.reason);
  }

  @Post(':id/rate')
  @Roles(UserRole.RESIDENT)
  rate(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
    @SocietyId() societyId: string,
    @Body() dto: RateServiceRequestDto,
  ) {
    return this.srService.rate(id, user.sub, societyId, dto);
  }
}
