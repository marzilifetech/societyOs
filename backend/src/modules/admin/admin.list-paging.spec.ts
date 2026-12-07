/**
 * Paging on the admin residents, complaints and service-request lists.
 *
 * What would make these fail: a request without `limit` no longer reading
 * the whole list, or answering with anything but the plain array every
 * shipped console build reads; a paged request reading the whole table
 * anyway (no `take`); the look-ahead row reaching the console; the cursor
 * not passed to the query; an order without the id tie-break.
 */
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { NEWEST_FIRST } from '../../common/pagination/pagination';
import { ServiceRequestController } from '../service-request/service-request.controller';
import { ServiceRequestService } from '../service-request/service-request.service';

const user = { sub: 'admin-1', managedBlocks: undefined } as never;
const rows = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `row-${i + 1}` }));

describe('admin list paging', () => {
  const admin = { getResidents: jest.fn(), getComplaints: jest.fn() };
  const sr = { findBySociety: jest.fn() };
  const adminController = new AdminController(admin as never, sr as never);
  const srController = new ServiceRequestController(sr as never);

  const routes = [
    {
      name: 'GET /admin/residents',
      service: admin.getResidents,
      call: (q: object) => adminController.getResidents('soc-1', user, q),
      pageArg: 3,
    },
    {
      name: 'GET /admin/complaints',
      service: admin.getComplaints,
      call: (q: object) => adminController.getComplaints('soc-1', q),
      pageArg: 2,
    },
    {
      name: 'GET /service-requests',
      service: sr.findBySociety,
      call: (q: object) => srController.allRequests('soc-1', user, q),
      pageArg: 3,
    },
  ];

  beforeEach(() => jest.clearAllMocks());

  describe.each(routes)('$name', ({ service, call, pageArg }) => {
    it('without a limit answers with the whole list, as before', async () => {
      service.mockResolvedValue(rows(3));
      await expect(call({ status: 'X' })).resolves.toEqual(rows(3));
      expect(service.mock.calls[0][pageArg]).toEqual({ status: 'X' });
    });

    it('with a limit answers one page and where the next starts', async () => {
      service.mockResolvedValue(rows(3));
      await expect(call({ limit: 2, cursor: 'row-0' })).resolves.toEqual({
        data: rows(2),
        meta: { limit: 2, nextCursor: 'row-2' },
      });
      expect(service.mock.calls[0][pageArg]).toMatchObject({ limit: 2, cursor: 'row-0' });
    });
  });
});

describe('admin list queries', () => {
  // The queries themselves, through each service with a stub Prisma and no
  // other collaborator: these three reads touch nothing else.
  const prisma = {
    resident: { findMany: jest.fn().mockResolvedValue([]) },
    societyAdmin: { findMany: jest.fn().mockResolvedValue([]) },
    complaint: { findMany: jest.fn().mockResolvedValue([]) },
    serviceRequest: { findMany: jest.fn().mockResolvedValue([]) },
    staffMember: { findMany: jest.fn().mockResolvedValue([]) },
    user: { findMany: jest.fn().mockResolvedValue([]) },
  };
  const adminService = Object.assign(Object.create(AdminService.prototype), { prisma });
  const srService = Object.assign(Object.create(ServiceRequestService.prototype), { prisma });

  beforeEach(() => jest.clearAllMocks());

  const queries = [
    {
      name: 'residents',
      findMany: prisma.resident.findMany,
      run: (page?: object) => adminService.getResidents('soc-1', undefined, undefined, page),
    },
    {
      name: 'complaints',
      findMany: prisma.complaint.findMany,
      run: (page?: object) => adminService.getComplaints('soc-1', undefined, page),
    },
    {
      name: 'service requests',
      findMany: prisma.serviceRequest.findMany,
      run: (page?: object) => srService.findBySociety('soc-1', undefined, undefined, page),
    },
  ];

  describe.each(queries)('$name', ({ findMany, run }) => {
    it('reads everything without a limit, newest first with a tie-break', async () => {
      await run();
      const args = findMany.mock.calls[0][0];
      expect(args.take).toBeUndefined();
      expect(args.cursor).toBeUndefined();
      expect(args.orderBy).toEqual(NEWEST_FIRST);
    });

    it('reads one page and a look-ahead row, after the cursor', async () => {
      await run({ limit: 25, cursor: 'row-25' });
      expect(findMany.mock.calls[0][0]).toMatchObject({
        take: 26,
        cursor: { id: 'row-25' },
        skip: 1,
        orderBy: NEWEST_FIRST,
      });
    });
  });
});
