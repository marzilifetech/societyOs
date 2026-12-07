/**
 * An admin on the dashboard: every panel's read at once, then the minute
 * the dashboard sits open before its next refresh.
 *
 *   k6 run admin-dashboard.js
 */
import { sleep } from 'k6';

import { actor, options as ramp, screen, SEED } from './lib.js';

export const options = ramp(20);

const DASHBOARD = [
  ['/admin/dashboard/stats', 'GET /v1/admin/dashboard/stats'],
  ['/admin/residents/pending', 'GET /v1/admin/residents/pending'],
  ['/sos/active', 'GET /v1/sos/active'],
  ['/admin/dashboard/birthdays?on=today', 'GET /v1/admin/dashboard/birthdays'],
  ['/notices', 'GET /v1/notices'],
  ['/admin/events', 'GET /v1/admin/events'],
  ['/admin/activity', 'GET /v1/admin/activity'],
  ['/service-requests?limit=5', 'GET /v1/service-requests'],
  ['/admin/staff/attendance/today', 'GET /v1/admin/staff/attendance/today'],
  ['/admin/dashboard/complaints-by-category', 'GET /v1/admin/dashboard/complaints-by-category'],
  ['/admin/dashboard/sr-trend', 'GET /v1/admin/dashboard/sr-trend'],
];

export default function adminDashboard() {
  screen(actor(SEED.admins).token, DASHBOARD);
  sleep(60);
}
