import { BadRequestException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import { CreateAtGateVisitorDto } from './dto/visitor.dto';
import { VisitorService } from './visitor.service';

/**
 * A cab, a service visit and daily help at the gate (BRD §3.1.1). The schema's
 * VisitorType has only GUEST and DELIVERY, so these are GUEST rows whose
 * purpose leads with the kind ("Cab · Uber"), and the resident's push names
 * the kind instead of the generic "Visitor at the gate".
 *
 * What would make these fail: the kind dropped on the floor (stored as a
 * plain guest, push says "Visitor"); a kind turning a row into a DELIVERY
 * (three-button courier push, courier validation); a courier sent with a
 * cab kind accepted; any string accepted as a kind.
 */
describe('VisitorService.createAtGate — entry kinds', () => {
  const resident = {
    id: 'r1',
    userId: 'resident-user-1',
    flat: { id: 'flat-1', societyId: 'soc1' },
    user: { name: 'Asha Rao' },
  };
  const mockPrisma = {
    resident: { findFirst: jest.fn(), findMany: jest.fn() },
    visitor: { create: jest.fn() },
  };
  const mockGateway = { emitVisitorArrived: jest.fn(), emitToHousehold: jest.fn() };
  const mockPush = { send: jest.fn().mockResolvedValue({ ok: true }) };
  let service: VisitorService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new VisitorService(mockPrisma as any, mockGateway as any, mockPush as any);
    mockPrisma.resident.findFirst.mockResolvedValue(resident);
    mockPrisma.visitor.create.mockImplementation(async ({ data }: any) => ({
      id: 'v-new',
      ...data,
      resident,
    }));
  });

  const pushOf = async () => {
    await new Promise((r) => setImmediate(r));
    const [, payload, data] = mockPush.send.mock.calls[0];
    return { payload, data };
  };

  it.each([
    ['CAB', 'Uber', 'Cab · Uber'],
    ['CAB', undefined, 'Cab'],
    ['CAB', '   ', 'Cab'],
    ['SERVICE', ' Plumber ', 'Service · Plumber'],
    ['DAILY_HELP', 'Cook', 'Daily help · Cook'],
  ] as const)(
    '%s with purpose %p is a GUEST row with purpose %p',
    async (kind, purpose, stored) => {
      await service.createAtGate('guard-1', 'soc1', {
        residentId: 'r1',
        name: 'Ravi Verma',
        purpose,
        entryKind: kind,
      });
      expect(mockPrisma.visitor.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ type: 'GUEST', purpose: stored, deliveryPartner: null }),
        }),
      );
    },
  );

  it.each([
    ['CAB', 'Uber', 'Cab (Uber) at the gate'],
    ['CAB', undefined, 'Cab at the gate'],
    ['SERVICE', 'Plumber', 'Service (Plumber) at the gate'],
    ['DAILY_HELP', 'Cook', 'Daily help (Cook) at the gate'],
  ] as const)('the resident’s push names the kind: %s %p → %p', async (kind, purpose, title) => {
    await service.createAtGate('guard-1', 'soc1', {
      residentId: 'r1',
      name: 'Ravi Verma',
      purpose,
      entryKind: kind,
    });
    const { payload, data } = await pushOf();
    expect(payload.title).toBe(title);
    expect(payload.body).toBe('Ravi Verma is at the gate. Approve entry?');
    // Still the two-button visitor approval, never the courier one.
    expect(payload.category).toBe('visitors_gate');
    expect(payload.actions.map((a: any) => a.id)).toEqual(['APPROVE', 'REJECT']);
    expect(data).toMatchObject({ type: 'VISITOR_APPROVAL_REQUEST' });
  });

  it('a plain guest is unchanged: purpose as typed, the generic title', async () => {
    await service.createAtGate('guard-1', 'soc1', {
      residentId: 'r1',
      name: 'Ravi Verma',
      purpose: 'Birthday party',
    });
    expect(mockPrisma.visitor.create.mock.calls[0][0].data.purpose).toBe('Birthday party');
    const { payload } = await pushOf();
    expect(payload.title).toBe('Visitor at the gate');
  });

  it('refuses a kind on a delivery, and creates nothing', async () => {
    await expect(
      service.createAtGate('guard-1', 'soc1', {
        residentId: 'r1',
        name: 'Courier',
        type: 'DELIVERY',
        deliveryPartner: 'Amazon',
        entryKind: 'CAB',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(mockPrisma.visitor.create).not.toHaveBeenCalled();
  });
});

describe('CreateAtGateVisitorDto.entryKind', () => {
  const errorsFor = async (entryKind: unknown) => {
    const dto = plainToInstance(CreateAtGateVisitorDto, {
      residentId: 'r1',
      name: 'Ravi Verma',
      ...(entryKind === undefined ? {} : { entryKind }),
    });
    return (await validate(dto)).filter((e) => e.property === 'entryKind');
  };

  it('is optional', async () => {
    expect(await errorsFor(undefined)).toHaveLength(0);
  });

  it.each(['CAB', 'SERVICE', 'DAILY_HELP'])('accepts %s', async (kind) => {
    expect(await errorsFor(kind)).toHaveLength(0);
  });

  it.each(['UBER', 'cab', 'DELIVERY', 'GUEST', '', 7])('rejects %p', async (kind) => {
    expect(await errorsFor(kind)).toHaveLength(1);
  });
});
