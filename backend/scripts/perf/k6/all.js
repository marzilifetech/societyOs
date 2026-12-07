/**
 * The four scenarios together at 500 virtual users — the mix one large
 * society produces at its busiest: 400 residents on Home, 60 guards at the
 * gate, 20 admins on the dashboard, 20 SOS alerts in flight.
 *
 *   k6 run all.js                      (HOLD=10m for a longer soak)
 */
import { THRESHOLDS } from './target.mjs';

export { default as residentHome } from './resident-home.js';
export { default as staffGate } from './staff-gate.js';
export { default as adminDashboard } from './admin-dashboard.js';
export { default as sos } from './sos.js';

const hold = __ENV.HOLD || '5m';
const ramp = (exec, target) => ({
  executor: 'ramping-vus',
  exec,
  stages: [
    { duration: '1m', target },
    { duration: hold, target },
    { duration: '30s', target: 0 },
  ],
});

export const options = {
  thresholds: THRESHOLDS,
  scenarios: {
    residentHome: ramp('residentHome', 400),
    staffGate: ramp('staffGate', 60),
    adminDashboard: ramp('adminDashboard', 20),
    sos: ramp('sos', 20),
  },
};
