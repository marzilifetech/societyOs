import { Module } from '@nestjs/common';

import {
  ComplianceController,
  AdminAuditLogsController,
} from './compliance.controller';
import { ComplianceService } from './compliance.service';
import { AuditModule } from '../../common/audit/audit.module';
import { ConsentModule } from '../../common/consent/consent.module';
import { PrismaModule } from '../../prisma/prisma.module';

@Module({
  imports: [PrismaModule, ConsentModule, AuditModule],
  controllers: [ComplianceController, AdminAuditLogsController],
  providers: [ComplianceService],
  exports: [ComplianceService],
})
export class ComplianceModule {}
