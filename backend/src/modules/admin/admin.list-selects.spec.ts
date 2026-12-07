/**
 * Admin lists load only the User fields they send.
 *
 * Each of these maps its rows to a fixed shape on the server, so the whole
 * User row (notification preferences, admin notes, date of birth, …) was read
 * from the database for every row and thrown away. What would make these
 * fail: any of them going back to `user: true`, or dropping a field the
 * mapping still reads (the second test of each checks the response).
 */
import { Test, TestingModule } from '@nestjs/testing';

import { AdminService } from './admin.service';
import { AuditService } from '../../common/audit/audit.service';
import { PushService } from '../../common/notification/push.service';
import { MarziMediaSigner } from '../../common/storage/marzi-media-signer.service';
import { PrismaService } from '../../prisma/prisma.service';
import { ComplianceService } from '../compliance/compliance.service';
import { NotificationService } from '../notification/notification.service';
import { SocietySeederService } from '../society/society-seeder.service';

const prisma = {
  resident: { findMany: jest.fn() },
  staffMember: { findMany: jest.fn() },
  leaveRequest: { findMany: jest.fn() },
  societyAdmin: { findMany: jest.fn() },
  event: { findFirst: jest.fn() },
  eventFeedback: { findMany: jest.fn() },
  eventRegistration: { findMany: jest.fn() },
};
const push = { send: jest.fn().mockResolvedValue({ ok: true }) };

const asksForWholeUser = (args: unknown) => JSON.stringify(args).includes('"user":true');
const argsOf = (fn: jest.Mock) => fn.mock.calls[0][0];

describe('AdminService — list selects', () => {
  let service: AdminService;

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma.societyAdmin.findMany.mockResolvedValue([]);
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AdminService,
        { provide: PrismaService, useValue: prisma },
        { provide: NotificationService, useValue: {} },
        { provide: PushService, useValue: push },
        { provide: ComplianceService, useValue: {} },
        { provide: AuditService, useValue: { write: jest.fn() } },
        { provide: SocietySeederService, useValue: {} },
        { provide: MarziMediaSigner, useValue: {} },
      ],
    }).compile();
    service = module.get(AdminService);
  });

  const flat = { id: 'f-1', block: 'A', number: '101', floor: 1 };
  const user = {
    name: 'Asha Rao',
    phone: '+919800000001',
    email: 'asha@example.com',
    status: 'ACTIVE',
    adminNote: 'called back',
  };

  it('residents: name, phone, email and status, and the flat', async () => {
    prisma.resident.findMany.mockResolvedValue([
      { id: 'r-1', userId: 'u-1', type: 'OWNER', user, flat, createdAt: new Date(0) },
    ]);
    const [row] = await service.getResidents('soc-1');

    const args = argsOf(prisma.resident.findMany);
    expect(args.include.user).toEqual({
      select: { name: true, phone: true, email: true, status: true },
    });
    expect(args.include.flat).toEqual({
      select: { id: true, block: true, number: true, floor: true },
    });
    expect(asksForWholeUser(args)).toBe(false);
    expect(row).toMatchObject({
      name: 'Asha Rao',
      phone: '+919800000001',
      email: 'asha@example.com',
      status: 'ACTIVE',
      flat,
    });
  });

  it('pending residents: the same, plus the admin note', async () => {
    prisma.resident.findMany.mockResolvedValue([
      { id: 'r-1', userId: 'u-1', user, flat, aadhaar: null, createdAt: new Date(0) },
    ]);
    const [row] = await service.getPendingResidents('soc-1');

    const args = argsOf(prisma.resident.findMany);
    expect(args.include.user).toEqual({
      select: { name: true, phone: true, email: true, status: true, adminNote: true },
    });
    expect(asksForWholeUser(args)).toBe(false);
    expect(row).toMatchObject({ name: 'Asha Rao', adminNote: 'called back', flat });
  });

  it('staff: name, phone and status', async () => {
    prisma.staffMember.findMany.mockResolvedValue([
      { id: 'sm-1', designation: 'Guard', categories: [], user, createdAt: new Date(0) },
    ]);
    const [row] = await service.getStaff('soc-1');

    const args = argsOf(prisma.staffMember.findMany);
    expect(args.include.user).toEqual({ select: { name: true, phone: true, status: true } });
    expect(row).toMatchObject({ name: 'Asha Rao', phone: '+919800000001', status: 'ACTIVE' });
  });

  it('leaves: the staff member’s name and role', async () => {
    prisma.leaveRequest.findMany.mockResolvedValue([
      { id: 'l-1', staff: { id: 'sm-1', designation: 'Guard', user: { name: 'Asha Rao' } } },
    ]);
    const [row] = await service.getLeaves('soc-1');

    const args = argsOf(prisma.leaveRequest.findMany);
    expect(args.include.staff).toEqual({
      select: { id: true, designation: true, user: { select: { name: true } } },
    });
    expect(row.staff).toEqual({ id: 'sm-1', name: 'Asha Rao', role: 'Guard' });
  });

  it('event feedback: the reviewer’s name', async () => {
    prisma.event.findFirst.mockResolvedValue({ id: 'e-1' });
    prisma.eventFeedback.findMany.mockResolvedValue([
      { rating: 4, comment: 'Lovely', resident: { user: { name: 'Asha Rao' } } },
    ]);
    const out = await service.getEventFeedback('soc-1', 'e-1');

    const args = argsOf(prisma.eventFeedback.findMany);
    expect(args.include.resident).toEqual({ select: { user: { select: { name: true } } } });
    expect(out.reviews[0].residentName).toBe('Asha Rao');
  });

  it('event update: only who to tell', async () => {
    prisma.event.findFirst.mockResolvedValue({ id: 'e-1', title: 'Diwali' });
    prisma.eventRegistration.findMany.mockResolvedValue([{ resident: { userId: 'u-1' } }]);
    await service.notifyEventRegistrants('soc-1', 'e-1', 'Moved to 7 PM');

    const args = argsOf(prisma.eventRegistration.findMany);
    expect(args.include.resident).toEqual({ select: { userId: true } });
    expect(push.send).toHaveBeenCalledWith('u-1', expect.anything(), expect.anything());
  });

  it('residents export: the columns it writes', async () => {
    prisma.resident.findMany.mockResolvedValue([{ type: 'OWNER', user, flat }]);
    const csv = await service.exportResidentsCsv('soc-1');

    const args = argsOf(prisma.resident.findMany);
    expect(args.include.user).toEqual({
      select: { name: true, phone: true, email: true, status: true },
    });
    expect(args.include.flat).toEqual({ select: { block: true, number: true } });
    expect(csv.split('\n')[1]).toBe('Asha Rao,+919800000001,asha@example.com,A,101,OWNER,ACTIVE');
  });
});
