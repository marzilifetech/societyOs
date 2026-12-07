/**
 * The query DTOs of the paged admin lists, under the global ValidationPipe's
 * own rules (whitelist + forbidNonWhitelisted): a `@Query()` DTO refuses any
 * parameter it does not declare.
 *
 * What would make these fail: a parameter a shipped client sends today
 * being refused — the residents page sends `status`, the complaints page
 * `status`, the dashboard `/service-requests?limit=5` — or paging not
 * accepted beside the filter.
 */
import { ValidationPipe } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';

import { AdminComplaintsQueryDto, AdminResidentsQueryDto } from './dto/admin.dto';
import { ServiceRequestListQueryDto } from '../service-request/dto/service-request.dto';

const errors = (cls: new () => object, query: Record<string, string>) =>
  validateSync(plainToInstance(cls, query, { enableImplicitConversion: true }), {
    whitelist: true,
    forbidNonWhitelisted: true,
  }).map((e) => e.property);

describe.each([
  ['GET /admin/residents', AdminResidentsQueryDto, 'REJECTED'],
  ['GET /admin/complaints', AdminComplaintsQueryDto, 'OPEN'],
  ['GET /service-requests', ServiceRequestListQueryDto, 'PENDING'],
])('%s', (_route, Dto, status) => {
  it('takes what the console sends today', () => {
    expect(errors(Dto, {})).toEqual([]);
    expect(errors(Dto, { status })).toEqual([]);
  });

  it('takes paging beside the filter', () => {
    expect(errors(Dto, { status, limit: '5' })).toEqual([]);
    expect(errors(Dto, { limit: '50', cursor: 'row-50' })).toEqual([]);
  });

  it('refuses a bad limit', () => {
    expect(errors(Dto, { limit: '500' })).toEqual(['limit']);
  });
});

describe('through the global ValidationPipe, as main.container.ts builds it', () => {
  const pipe = new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    transformOptions: { enableImplicitConversion: true },
  });
  const run = (query: Record<string, string>) =>
    pipe.transform(query, { type: 'query', metatype: ServiceRequestListQueryDto });

  it("the dashboard's ?limit=5 arrives as the number 5", async () => {
    await expect(run({ limit: '5' })).resolves.toMatchObject({ limit: 5 });
  });

  it('an undeclared parameter is refused', async () => {
    await expect(run({ limit: '5', sort: 'name' })).rejects.toThrow();
  });
});
