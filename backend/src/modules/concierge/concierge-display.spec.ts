/**
 * What a resident reads about their help requests. A request for something
 * without a type of its own is stored as OTHER, with "— Category: … —
 * Preferred: …" appended to the description. The screens read "Other Help"
 * and printed those notes inside the description.
 *
 * What would make these fail: the notes left in the description; the
 * category missing, or left as a code.
 */
import { ConciergeService } from './concierge.service';

function service(rows: unknown[]) {
  const prisma = {
    resident: { findFirst: jest.fn().mockResolvedValue({ id: 'res-1' }) },
    conciergeRequest: { findMany: jest.fn().mockResolvedValue(rows) },
    staffMember: { findMany: jest.fn().mockResolvedValue([]) },
  };
  return new ConciergeService(prisma as any, {} as any);
}

const row = (type: string, description: string) => ({
  id: 'h1',
  type,
  description,
  assignedStaffId: null,
  createdAt: new Date('2026-12-05T10:00:00.000Z'),
});

it('reads the category and the preferred time out of the description', async () => {
  const [r] = (await service([
    row('OTHER', 'Heavy Lifting — Category: HEAVY_LIFTING — Preferred: Within 1 hour'),
  ]).getMyRequests('user-1')) as any[];
  expect(r).toMatchObject({
    category: 'Heavy Lifting',
    description: null,
    preferredTime: 'Within 1 hour',
  });
});

it('keeps the resident’s own words as the description', async () => {
  const [r] = (await service([row('OTHER', 'Two sofas — Category: Heavy Lifting')]).getMyRequests(
    'user-1',
  )) as any[];
  expect(r).toMatchObject({ category: 'Heavy Lifting', description: 'Two sofas' });
});

it('a request with a type of its own is left as written', async () => {
  const [r] = (await service([row('COURIER', 'Parcel at the gate')]).getMyRequests(
    'user-1',
  )) as any[];
  expect(r).toMatchObject({ category: null, description: 'Parcel at the gate' });
});
