import { Module } from '@nestjs/common';

import { DailyHelpGateService } from './daily-help-gate.service';
import { StaffController } from './staff.controller';
import { StaffService } from './staff.service';
import { VisitorModule } from '../visitor/visitor.module';

@Module({
  imports: [VisitorModule],
  controllers: [StaffController],
  providers: [StaffService, DailyHelpGateService],
  exports: [StaffService],
})
export class StaffModule {}
