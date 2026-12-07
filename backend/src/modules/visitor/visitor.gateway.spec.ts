/**
 * VisitorGateway — the rooms a household's and a guard's apps are in.
 *
 * What would make this fail: emitting to a room nobody joins. EventsGateway
 * puts each resident's connection in `society:<societyId>:resident:<userId>`
 * and each staff member's in `society:<societyId>:staff:<userId>`; an event
 * sent anywhere else is silently dropped.
 */
import { VisitorGateway } from './visitor.gateway';

it("emits once, to each household member's own room in the society", () => {
  const realtime = { emit: jest.fn(), emitMany: jest.fn() };
  const gateway = new VisitorGateway(realtime as any);

  gateway.emitToHousehold('soc1', ['u1', 'u2'], 'visitor:pending', { visitorId: 'v1' });

  expect(realtime.emitMany).toHaveBeenCalledWith(
    ['society:soc1:resident:u1', 'society:soc1:resident:u2'],
    'visitor:pending',
    { visitorId: 'v1' },
  );
});

it('emits nothing for an empty household', () => {
  const realtime = { emit: jest.fn(), emitMany: jest.fn() };
  new VisitorGateway(realtime as any).emitToHousehold('soc1', [], 'visitor:pending', {});
  expect(realtime.emitMany).not.toHaveBeenCalled();
});

it("emits to the guard's own room in the society", () => {
  const realtime = { emit: jest.fn(), emitMany: jest.fn() };
  new VisitorGateway(realtime as any).emitToStaff('soc1', 'g1', 'visitor:decided', {
    visitorId: 'v1',
  });
  expect(realtime.emit).toHaveBeenCalledWith('society:soc1:staff:g1', 'visitor:decided', {
    visitorId: 'v1',
  });
});
