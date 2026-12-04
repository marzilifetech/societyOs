import { Module } from '@nestjs/common';

import { DeviceReleaseController } from './device-release.controller';
import { DevicesService } from './devices.service';
import { NotificationsDiagnosticsService } from './diagnostics.service';
import { InboxService } from './inbox.service';
import { NotificationsAdminController } from './notifications-admin.controller';
import { NotificationsController } from './notifications.controller';
import { PreferencesService } from './preferences.service';
import { PrismaModule } from '../../prisma/prisma.module';

@Module({
  imports: [PrismaModule],
  controllers: [NotificationsController, NotificationsAdminController, DeviceReleaseController],
  providers: [DevicesService, PreferencesService, InboxService, NotificationsDiagnosticsService],
  exports: [DevicesService, PreferencesService, InboxService],
})
export class NotificationsModule {}
