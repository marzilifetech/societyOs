import { Module } from '@nestjs/common';

import { ComplaintController } from './complaint.controller';
import { ComplaintGateway } from './complaint.gateway';
import { ComplaintService } from './complaint.service';

@Module({
  controllers: [ComplaintController],
  providers: [ComplaintService, ComplaintGateway],
})
export class ComplaintModule {}
