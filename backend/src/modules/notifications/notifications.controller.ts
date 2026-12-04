import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';

import { DevicesService } from './devices.service';
import { NotificationsDiagnosticsService } from './diagnostics.service';
import {
  InboxListQueryDto,
  RegisterDeviceDto,
  UpdatePreferencesDto,
} from './dto/notifications.dto';
import { InboxService } from './inbox.service';
import { PreferencesService } from './preferences.service';
import { CurrentUser, JwtPayload } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { NotificationAudience } from '../../common/notification/notification-categories';

/**
 * The audience whose categories a user manages. Only the two apps have a
 * preferences screen, so someone who lives in the society manages resident
 * categories even when their role is ADMIN (a committee member could not mute
 * resident categories before).
 */
function audienceOf(user: Pick<JwtPayload, 'role' | 'isResident'>): NotificationAudience {
  if (user.role !== 'STAFF' && user.isResident) return 'resident';
  return roleToAudience(user.role);
}

/** Maps a user role to the audience used by the notification category registry. */
function roleToAudience(role: string): NotificationAudience {
  switch (role) {
    case 'STAFF':
      return 'staff';
    case 'ADMIN':
    case 'BUILDING_ADMIN':
    case 'SUPER_ADMIN':
      return 'admin';
    case 'RESIDENT':
    default:
      return 'resident';
  }
}

@ApiTags('notifications')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('notifications')
export class NotificationsController {
  constructor(
    private devices: DevicesService,
    private preferences: PreferencesService,
    private inbox: InboxService,
    private diagnostics: NotificationsDiagnosticsService,
  ) {}

  /** My registered phones, my last 20 notifications with their delivery outcome, provider status. */
  @Get('diagnostics')
  myDiagnostics(@CurrentUser() user: JwtPayload) {
    return this.diagnostics.forUser(user.sub);
  }

  /**
   * "Test my notifications": a real push to each of my phones, with what each
   * provider answered. Throttled: it sends to every device the user has.
   */
  @Post('test')
  @HttpCode(200)
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  testMyNotifications(@CurrentUser() user: JwtPayload) {
    return this.diagnostics.testForUser(user.sub);
  }

  @Post('devices')
  registerDevice(@CurrentUser() user: JwtPayload, @Body() dto: RegisterDeviceDto) {
    return this.devices.registerDevice(user.sub, dto);
  }

  @Get('devices')
  listDevices(@CurrentUser() user: JwtPayload) {
    return this.devices.listDevices(user.sub);
  }

  @Delete('devices/:token')
  removeDevice(@CurrentUser() user: JwtPayload, @Param('token') token: string) {
    return this.devices.removeDevice(user.sub, token);
  }

  @Get('preferences')
  getPreferences(@CurrentUser() user: JwtPayload) {
    return this.preferences.getPreferences(user.sub, audienceOf(user));
  }

  @Patch('preferences')
  setPreferences(@CurrentUser() user: JwtPayload, @Body() dto: UpdatePreferencesDto) {
    return this.preferences.setPreferences(user.sub, audienceOf(user), dto.prefs);
  }

  /** Server-backed inbox — last 20 notifications for the current user. */
  @Get()
  listInbox(@CurrentUser() user: JwtPayload, @Query() query: InboxListQueryDto) {
    const limit = query.limit ? Number(query.limit) : undefined;
    return this.inbox.list(user.sub, { cursor: query.cursor, limit });
  }

  @Get('unread-count')
  unreadCount(@CurrentUser() user: JwtPayload) {
    return this.inbox.unreadCount(user.sub);
  }

  @Patch(':id/read')
  markRead(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.inbox.markRead(user.sub, id);
  }

  @Patch('read-all')
  markAllRead(@CurrentUser() user: JwtPayload) {
    return this.inbox.markAllRead(user.sub);
  }
}
