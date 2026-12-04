import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';

import { NotificationsDiagnosticsService } from './diagnostics.service';
import { RequirePermission } from '../../common/decorators/require-permission.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { SocietyId } from '../../common/decorators/society.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { PERMISSIONS } from '../../common/permissions/permissions';

/** Society admins' view of push delivery for their own society. */
@ApiTags('notifications')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
@Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
@Controller('admin/notifications')
export class NotificationsAdminController {
  constructor(private diagnostics: NotificationsDiagnosticsService) {}

  /**
   * Phones registered per platform and app, active people with no phone
   * (in-app only), and the last day's delivery outcomes and top failure
   * reasons — scoped to the caller's society.
   */
  @Get('health')
  @RequirePermission(PERMISSIONS.REPORTS_READ)
  health(@SocietyId() societyId: string) {
    return this.diagnostics.forSociety(societyId);
  }
}
