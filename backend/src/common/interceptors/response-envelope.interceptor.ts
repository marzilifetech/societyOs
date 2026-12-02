import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
  StreamableFile,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

import { stripSecrets } from '../utils/strip-secrets';

const SKIP_ENVELOPE_PATHS = ['/health', '/readyz', '/api/docs', '/metrics'];

export function shouldSkipEnvelope(path: string | undefined): boolean {
  if (!path) return false;
  return SKIP_ENVELOPE_PATHS.some(
    (p) => path === p || path.startsWith(`${p}/`) || path.startsWith(`${p  }?`),
  );
}

@Injectable()
export class ResponseEnvelopeInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();

    if (shouldSkipEnvelope(req.path)) {
      return next.handle();
    }

    const requestId =
      (req as any).id ?? (req.headers['x-request-id'] as string | undefined);

    return next.handle().pipe(
      map((raw: any) => {
        // Never wrap binary/file downloads. A StreamableFile (CSV exports &
        // import templates for flats/residents/staff/infrastructure, etc.) must
        // stream its raw bytes with the Content-Type/Content-Disposition the
        // handler set — JSON-enveloping it produced a `{data,meta,error}` blob
        // saved as a .csv, which is what broke the Flats/Residents downloads.
        if (raw instanceof StreamableFile) {
          return raw;
        }
        // Backstop against secrets in ANY response — see strip-secrets.ts.
        const payload = stripSecrets(raw);

        // If handler already returned an envelope shape, pass-through.
        if (
          payload &&
          typeof payload === 'object' &&
          'data' in payload &&
          'meta' in payload &&
          'error' in payload
        ) {
          return payload;
        }

        // Pagination handlers may return { data, meta } already; preserve meta.
        if (
          payload &&
          typeof payload === 'object' &&
          'data' in payload &&
          'meta' in payload &&
          !('error' in payload)
        ) {
          return {
            data: payload.data,
            meta: { ...payload.meta, requestId, timestamp: new Date().toISOString() },
            error: null,
          };
        }

        return {
          data: payload ?? null,
          meta: { requestId, timestamp: new Date().toISOString() },
          error: null,
        };
      }),
    );
  }
}
