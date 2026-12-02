import { Module } from '@nestjs/common';

import { DirectoryController } from './directory.controller';
import { ResidentController } from './resident.controller';
import { ResidentService } from './resident.service';
import { NotificationModule } from '../notification/notification.module';

@Module({
  imports: [NotificationModule],
  controllers: [ResidentController, DirectoryController],
  providers: [ResidentService],
  exports: [ResidentService],
})
export class ResidentModule {}
