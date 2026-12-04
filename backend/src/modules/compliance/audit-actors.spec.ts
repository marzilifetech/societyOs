/**
 * The audit log names who did each thing. AuditLog stores only actorId (no
 * relation), and the list returned raw rows, so the console's Actor column
 * showed a user UUID.
 *
 * What would make these fail: a lookup per row instead of one per page; a
 * name attached to the wrong row; a row with no actor (a system job) getting
 * a name; a query made when there is no one to look up.
 */
import { withActorNames } from './audit-actors';

const rows = [
  { id: 'a-1', actorId: 'u-1', action: 'UPDATE' },
  { id: 'a-2', actorId: 'u-2', action: 'DELETE' },
  { id: 'a-3', actorId: 'u-1', action: 'CREATE' },
  { id: 'a-4', actorId: null, action: 'CRON' },
];

it("adds each actor's name, looked up once for the page's distinct actors", async () => {
  const findMany = jest.fn().mockResolvedValue([
    { id: 'u-1', name: 'Priya Sharma' },
    { id: 'u-2', name: 'Ravi Kumar' },
  ]);

  const out = await withActorNames({ user: { findMany } }, rows);

  expect(findMany).toHaveBeenCalledTimes(1);
  expect(findMany).toHaveBeenCalledWith({
    where: { id: { in: ['u-1', 'u-2'] } },
    select: { id: true, name: true },
  });
  expect(out.map((r) => r.actorName)).toEqual(['Priya Sharma', 'Ravi Kumar', 'Priya Sharma', null]);
  expect(out[1]).toMatchObject({ id: 'a-2', action: 'DELETE' });
});

it('an actor who no longer exists has no name, rather than a wrong one', async () => {
  const findMany = jest.fn().mockResolvedValue([{ id: 'u-1', name: 'Priya Sharma' }]);
  const out = await withActorNames({ user: { findMany } }, rows.slice(0, 2));
  expect(out.map((r) => r.actorName)).toEqual(['Priya Sharma', null]);
});

it('makes no query when no row has an actor', async () => {
  const findMany = jest.fn();
  const out = await withActorNames({ user: { findMany } }, [rows[3]]);
  expect(findMany).not.toHaveBeenCalled();
  expect(out).toEqual([{ ...rows[3], actorName: null }]);
});
