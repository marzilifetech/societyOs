/**
 * GET /admin/complaints — who filed each complaint.
 *
 * What would make these fail:
 * - an anonymous complaint leaving the server with its author: the console
 *   hid the name, but the response carried the resident, their flat and their
 *   whole User row, so "anonymous" held only in a screen that remembered;
 * - the list going back to the resident's whole User row (PAN and Aadhaar
 *   URLs, date of birth, notes) instead of a name, phone and flat.
 */
import { Test, TestingModule } from '@nestjs/testing';

import { AdminService } from './admin.service';
import { AuditService } from '../../common/audit/audit.service';
import { PushService } from '../../common/notification/push.service';
import { RESIDENT_BRIEF } from '../../common/prisma-selects';
import { MarziMediaSigner } from '../../common/storage/marzi-media-signer.service';
import { PrismaService } from '../../prisma/prisma.service';
import { ComplianceService } from '../compliance/compliance.service';
import { NotificationService } from '../notification/notification.service';
import { SocietySeederService } from '../society/society-seeder.service';

const prisma = { complaint: { findMany: jest.fn() } };

const resident = {
  id: 'res-1',
  userId: 'u-1',
  flatId: 'f-1',
  user: { id: 'u-1', name: 'Asha Rao', phone: '+919800000001' },
  flat: { id: 'f-1', block: 'A', number: '101' },
};

describe('AdminService.getComplaints', () => {
  let service: AdminService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AdminService,
        { provide: PrismaService, useValue: prisma },
        { provide: NotificationService, useValue: {} },
        { provide: PushService, useValue: {} },
        { provide: ComplianceService, useValue: {} },
        { provide: AuditService, useValue: { write: jest.fn() } },
        { provide: SocietySeederService, useValue: {} },
        { provide: MarziMediaSigner, useValue: {} },
      ],
    }).compile();
    service = module.get(AdminService);
  });

  it('asks for the resident by name, phone and flat only', async () => {
    prisma.complaint.findMany.mockResolvedValue([]);
    await service.getComplaints('soc-1');

    const args = prisma.complaint.findMany.mock.calls[0][0];
    expect(args.where).toEqual({ societyId: 'soc-1' });
    expect(args.include.resident).toEqual(RESIDENT_BRIEF);
    expect(JSON.stringify(args)).not.toContain('"user":true');
  });

  it('sends an anonymous complaint without its author', async () => {
    prisma.complaint.findMany.mockResolvedValue([
      { id: 'c-1', isAnonymous: true, residentId: 'res-1', resident, assignedTo: null },
      { id: 'c-2', isAnonymous: false, residentId: 'res-1', resident, assignedTo: null },
    ]);

    const [anon, named] = (await service.getComplaints('soc-1')) as Array<Record<string, unknown>>;

    expect(anon).toEqual({ id: 'c-1', isAnonymous: true, resident: null, assignedTo: null });
    expect(named.resident).toEqual(resident);
    expect(named.residentId).toBe('res-1');
  });

  it('still names the staff member it is assigned to', async () => {
    prisma.complaint.findMany.mockResolvedValue([
      {
        id: 'c-1',
        isAnonymous: true,
        residentId: 'res-1',
        resident,
        assignedTo: { id: 'sm-1', user: { id: 'u-9', name: 'Ramesh Kumar' } },
      },
    ]);

    const [row] = (await service.getComplaints('soc-1')) as Array<Record<string, unknown>>;

    expect(row.assignedTo).toEqual({ id: 'sm-1', name: 'Ramesh Kumar' });
  });
});
