/**
 * The gate: a guard's Home, a visitor logged at the gate, the guard's
 * "waiting for the resident" checks (at the app's 5 s fallback), and the
 * resident's answer — the write path every society runs all day.
 *
 *   k6 run staff-gate.js
 */
import { sleep } from 'k6';

import { actor, body, call, options as ramp, screen, SEED } from './lib.js';

export const options = ramp(60);

const GUARD_HOME = [
  ['/staff/summary', 'GET /v1/staff/summary'],
  ['/staff/visitors?approvalStatus=PENDING', 'GET /v1/staff/visitors'],
  ['/service-requests/assigned', 'GET /v1/service-requests/assigned'],
  ['/staff/shifts?range=today', 'GET /v1/staff/shifts'],
  ['/notifications/unread-count', 'GET /v1/notifications/unread-count'],
  ['/sos/active', 'GET /v1/sos/active'],
];
const NAMES = ['Ravi Kumar', 'Meena Iyer', 'Suresh Patil', 'Farah Khan', 'Joseph Dsouza'];

export default function staffGate() {
  const guard = actor(SEED.guards).token;
  screen(guard, GUARD_HOME);

  const resident = SEED.residents[Math.floor(Math.random() * SEED.residents.length)];
  const delivery = Math.random() < 0.4;
  const entry = call('POST', '/visitors/at-gate', guard, 'POST /v1/visitors/at-gate', {
    residentId: resident.residentId,
    name: NAMES[Math.floor(Math.random() * NAMES.length)],
    type: delivery ? 'DELIVERY' : 'GUEST',
    deliveryPartner: delivery ? 'Swiggy' : undefined,
  });
  const id = entry.status < 300 ? body(entry)?.id : null;
  if (!id) return;

  for (let i = 0; i < 2; i++) {
    sleep(5);
    call('GET', `/staff/visitors/${id}`, guard, 'GET /v1/staff/visitors/:id');
  }
  call('POST', `/visitors/${id}/decision`, resident.token, 'POST /v1/visitors/:id/decision', {
    action: Math.random() < 0.85 ? 'APPROVE' : 'REJECT',
  });
  call('GET', `/staff/visitors/${id}`, guard, 'GET /v1/staff/visitors/:id');
  sleep(10 + Math.random() * 20);
}
