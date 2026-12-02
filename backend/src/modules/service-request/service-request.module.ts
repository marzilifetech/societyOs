import { Module } from '@nestjs/common';

import { ServiceRequestReminderScheduler } from './service-request-reminder.scheduler';
import { ServiceRequestController } from './service-request.controller';
import { ServiceRequestGateway } from './service-request.gateway';
import { ServiceRequestService } from './service-request.service';
import { StorageModule } from '../../common/storage/storage.module';
import { NotificationModule } from '../notification/notification.module';

@Module({
  imports: [StorageModule, NotificationModule],
  controllers: [ServiceRequestController],
  providers: [ServiceRequestService, ServiceRequestGateway, ServiceRequestReminderScheduler],
  exports: [ServiceRequestService],
})
export class ServiceRequestModule {}
