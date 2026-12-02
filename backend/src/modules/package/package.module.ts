import { Module } from '@nestjs/common';

import { PackageController } from './package.controller';
import { PackageGateway } from './package.gateway';
import { PackageService } from './package.service';

@Module({
  controllers: [PackageController],
  providers: [PackageService, PackageGateway],
})
export class PackageModule {}
