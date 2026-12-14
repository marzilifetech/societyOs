import { UserRole } from '@prisma/client';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import { CompleteRoundDto, ReportIncidentDto, UpdateIncidentDto } from './dto/security.dto';
import { SecurityController } from './security.controller';
import { SecurityService } from './security.service';

/**
 * A guard reports an incident (BRD §3.1.1). HIGH and CRITICAL ones reach the
 * society's admins at once, through the urgent channel; LOW and MEDIUM wait
 * in Admin → Security.
 *
 * What would make these fail: a serious incident that tells nobody; every
 * small one buzzing the committee; an alert sent to another society's admins;
 * an unknown type or a one-word description stored; the routes back to
 * inline bodies the ValidationPipe skips.
 */
describe('reporting an incident', () => {
  const prisma = {
    securityIncident: { create: jest.fn() },
    user: { findUnique: jest.fn() },
  };
  const push = { sendToSociety: jest.fn() };
  let service: SecurityService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new SecurityService(prisma as any, push as any);
    prisma.securityIncident.create.mockImplementation(async ({ data }: any) => ({
      id: 'inc-1',
      ...data,
    }));
    prisma.user.findUnique.mockResolvedValue({ name: 'Suresh' });
    push.sendToSociety.mockResolvedValue({ sent: 2, failed: 0, cleaned: 0 });
  });

  const flush = () => new Promise((r) => setImmediate(r));

  it.each(['HIGH', 'CRITICAL'] as const)('%s alerts this society’s admins', async (severity) => {
    await service.reportIncident('soc1', 'guard-1', {
      type: 'THEFT',
      severity,
      description: 'Bicycle taken from the B block stand',
    });
    await flush();
    expect(push.sendToSociety).toHaveBeenCalledTimes(1);
    const [societyId, roles, notification, data] = push.sendToSociety.mock.calls[0];
    expect(societyId).toBe('soc1');
    expect(roles).toEqual([UserRole.ADMIN, UserRole.BUILDING_ADMIN]);
    expect(notification).toMatchObject({ category: 'notices_urgent' });
    expect(notification.title).toMatch(/^Theft reported/);
    expect(notification.body).toContain('Bicycle taken from the B block stand');
    expect(notification.body).toContain('Suresh');
    expect(data).toMatchObject({ type: 'SECURITY_INCIDENT', entityId: 'inc-1' });
  });

  it.each(['LOW', 'MEDIUM', undefined] as const)('%p alerts nobody', async (severity) => {
    await service.reportIncident('soc1', 'guard-1', {
      type: 'OTHER',
      severity,
      description: 'Gate light flickering at night',
    });
    await flush();
    expect(push.sendToSociety).not.toHaveBeenCalled();
  });

  it('is stored for this society, as reported, LOW when no severity is given', async () => {
    await service.reportIncident('soc1', 'guard-1', {
      type: 'VANDALISM',
      description: 'Lift mirror scratched',
    });
    expect(prisma.securityIncident.create).toHaveBeenCalledWith({
      data: {
        societyId: 'soc1',
        reportedBy: 'guard-1',
        type: 'VANDALISM',
        description: 'Lift mirror scratched',
        severity: 'LOW',
      },
    });
  });

  it('a failed alert never fails the report', async () => {
    push.sendToSociety.mockResolvedValue({ sent: 0, failed: 2, cleaned: 0 });
    await expect(
      service.reportIncident('soc1', 'guard-1', {
        type: 'EMERGENCY',
        severity: 'CRITICAL',
        description: 'Smoke from the generator room',
      }),
    ).resolves.toMatchObject({ id: 'inc-1' });
  });
});

describe('ReportIncidentDto', () => {
  const good = { type: 'THEFT', description: 'Bicycle taken from the stand', severity: 'HIGH' };
  const fields = async (body: object) =>
    (await validate(plainToInstance(ReportIncidentDto, body))).map((e) => e.property).sort();

  it('accepts a typed incident with ten or more characters of description', async () => {
    expect(await fields(good)).toEqual([]);
    expect(await fields({ ...good, severity: undefined })).toEqual([]);
  });

  it.each([
    ['an unknown type', { ...good, type: 'NOISE' }, ['type']],
    ['a description under ten characters', { ...good, description: 'Theft' }, ['description']],
    [
      'a description over 2000 characters',
      { ...good, description: 'x'.repeat(2001) },
      ['description'],
    ],
    ['an unknown severity', { ...good, severity: 'SEVERE' }, ['severity']],
    ['no type', { description: good.description }, ['type']],
  ])('refuses %s', async (_label, body, expected) => {
    expect(await fields(body)).toEqual(expected);
  });
});

describe('UpdateIncidentDto and CompleteRoundDto', () => {
  it('take what admin-web and the guard send, and refuse an unknown status', async () => {
    const ok = await validate(
      plainToInstance(UpdateIncidentDto, { status: 'RESOLVED', resolution: 'Bicycle found' }),
    );
    expect(ok).toHaveLength(0);
    const bad = await validate(plainToInstance(UpdateIncidentDto, { status: 'DONE' }));
    expect(bad.map((e) => e.property)).toEqual(['status']);
    expect(await validate(plainToInstance(CompleteRoundDto, { notes: 'All clear' }))).toHaveLength(
      0,
    );
    const long = await validate(plainToInstance(CompleteRoundDto, { notes: 'x'.repeat(1001) }));
    expect(long.map((e) => e.property)).toEqual(['notes']);
  });
});

describe('SecurityController bodies are validated', () => {
  const paramTypes = (method: string) =>
    Reflect.getMetadata('design:paramtypes', SecurityController.prototype, method) as unknown[];

  it.each([
    ['reportIncident', ReportIncidentDto],
    ['updateIncident', UpdateIncidentDto],
    ['completeRound', CompleteRoundDto],
  ] as const)('%s takes its DTO', (method, dto) => {
    expect(paramTypes(method)).toContain(dto);
  });
});
