/**
 * An SOS from start to finish: raised by a resident, seen by responders,
 * acknowledged by a guard, resolved by an admin. Rare, but the one path
 * that must stay fast under everything else's load.
 *
 *   k6 run sos.js
 */
import { sleep } from 'k6';

import { actor, body, call, options as ramp, SEED } from './lib.js';

export const options = ramp(20);

export default function sos() {
  const resident = actor(SEED.residents);
  const guard = SEED.guards[Math.floor(Math.random() * SEED.guards.length)].token;
  const admin = SEED.admins[0].token;

  const raised = call('POST', '/sos/trigger', resident.token, 'POST /v1/sos/trigger', {
    lat: 18.52,
    lng: 73.85,
  });
  const id = raised.status < 300 ? body(raised)?.id : null;
  call('GET', '/sos/active', guard, 'GET /v1/sos/active');
  if (!id) return;
  sleep(2);
  call('PATCH', `/sos/${id}/acknowledge`, guard, 'PATCH /v1/sos/:id/acknowledge', {});
  sleep(5);
  call('PATCH', `/sos/${id}/resolve`, admin, 'PATCH /v1/sos/:id/resolve', {});
  // At most one alert per resident a minute: the trigger allows five.
  sleep(60);
}
