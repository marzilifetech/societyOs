import { Global, Module } from '@nestjs/common';

import { ConsentService } from './consent.service';
import { PrismaModule } from '../../prisma/prisma.module';

@Global()
@Module({
  imports: [PrismaModule],
  providers: [ConsentService],
  exports: [ConsentService],
})
export class ConsentModule {}
