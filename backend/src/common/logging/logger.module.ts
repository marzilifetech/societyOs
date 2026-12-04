import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';
import { LoggerModule } from 'nestjs-pino';

import { routeTemplate } from '../metrics/route-template';

const PII_REDACT_PATHS = [
  // Headers
  'req.headers.authorization',
  'req.headers.cookie',
  'req.headers["x-api-key"]',
  // Body / response PII
  '*.phone',
  '*.email',
  '*.aadhaar',
  '*.password',
  '*.totpSecret',
  '*.otp',
  '*.token',
  '*.refreshToken',
  '*.fcmToken',
  // Nested
  '*.*.phone',
  '*.*.email',
  '*.*.aadhaar',
  '*.*.password',
  '*.*.totpSecret',
];

@Module({
  imports: [
    LoggerModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const isProd = config.get('NODE_ENV') === 'production';
        return {
          pinoHttp: {
            level: config.get('LOG_LEVEL', isProd ? 'info' : 'debug'),
            // Use the request id set by RequestIdMiddleware
            genReqId: (req: any, _res: any) => req.id ?? req.headers['x-request-id'],
            // The route TEMPLATE (`/v1/notices/:id`) once one matched, so the
            // "request completed" lines group by endpoint for the latency
            // report (scripts/perf/latency-report.ts). pino-http re-reads
            // this when the response finishes, after routing.
            customProps: (req: Request) => {
              const route = routeTemplate(req);
              return { requestId: (req as any).id, ...(route ? { route } : {}) };
            },
            redact: {
              paths: PII_REDACT_PATHS,
              censor: '[REDACTED]',
              remove: false,
            },
            serializers: {
              req: (req: any) => ({
                id: req.id,
                method: req.method,
                url: req.url,
                remoteAddress: req.remoteAddress,
              }),
              res: (res: any) => ({
                statusCode: res.statusCode,
              }),
            },
            transport: isProd
              ? undefined
              : {
                  target: 'pino-pretty',
                  options: {
                    singleLine: true,
                    translateTime: 'SYS:HH:MM:ss.l',
                    ignore: 'pid,hostname',
                  },
                },
            // Skip noise on health/metrics
            autoLogging: {
              ignore: (req: any) =>
                req.url === '/health' || req.url === '/readyz' || req.url?.startsWith('/api/docs'),
            },
          },
        };
      },
    }),
  ],
  exports: [LoggerModule],
})
export class AppLoggerModule {}
