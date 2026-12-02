import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';

import { SosController, AdminSosController } from './sos.controller';
import { SosGateway } from './sos.gateway';
import { SosService } from './sos.service';
import { RealtimeModule } from '../../common/realtime/realtime.module';

@Module({
  imports: [
    RealtimeModule,
    // SosGateway verifies the socket's access token (same secret as the API).
    JwtModule.registerAsync({
      imports: [ConfigModule],
      useFactory: (config: ConfigService) => ({ secret: config.get('JWT_SECRET') }),
      inject: [ConfigService],
    }),
  ],
  controllers: [SosController, AdminSosController],
  providers: [SosService, SosGateway],
})
export class SosModule {}
