import { Module } from '@nestjs/common';

import { MissedDeliveryAlerts } from './missed-delivery.alerts';
import { VisitorController } from './visitor.controller';
import { VisitorGateway } from './visitor.gateway';
import { VisitorService } from './visitor.service';
import { PushModule } from '../../common/notification/push.module';

@Module({
  imports: [PushModule],
  controllers: [VisitorController],
  providers: [VisitorService, VisitorGateway, MissedDeliveryAlerts],
  exports: [VisitorService],
})
export class VisitorModule {}
