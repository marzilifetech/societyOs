/**
 * A resident opening the app: the Home screen's reads, then a pause while
 * they read it. The most frequent thing anyone does.
 *
 *   k6 run resident-home.js            (VUS=… HOLD=… to change the load)
 */
import { sleep } from 'k6';

import { actor, options as ramp, screen, SEED } from './lib.js';

export const options = ramp(400);

const HOME = [
  ['/residents/me', 'GET /v1/residents/me'],
  ['/service-requests/my', 'GET /v1/service-requests/my'],
  ['/notices?pinned=true&limit=1', 'GET /v1/notices'],
  ['/notifications/unread-count', 'GET /v1/notifications/unread-count'],
  ['/events', 'GET /v1/events'],
  ['/visitors/my', 'GET /v1/visitors/my'],
];

export default function residentHome() {
  screen(actor(SEED.residents).token, HOME);
  sleep(5 + Math.random() * 10);
}
