/**
 * src/lib/nav.ts — what the console's sidebar shows, decided apart from how
 * ui-web's SidebarNav draws it.
 *
 * What would make these fail: a link shown to an admin without its
 * permission (it 403s when clicked); a platform link shown to a society admin;
 * an empty section heading left behind; two links marked as the current page
 * ("Staff" and "Staff Leaves" were both highlighted on /staff/leaves); the
 * pending-residents count drawn without saying what it counts.
 */
import { describe, expect, it } from 'vitest';

import { buildNavSections } from '@/lib/nav';
import { PERMISSIONS, type Permission } from '@/lib/permissions';

const everything = () => true;
const only =
  (...held: Permission[]) =>
  (...wanted: Permission[]) =>
    wanted.every((p) => held.includes(p));

const labels = (sections: ReturnType<typeof buildNavSections>) =>
  sections.flatMap((s) => s.items.map((i) => i.label));
const active = (sections: ReturnType<typeof buildNavSections>) =>
  sections.flatMap((s) => s.items.filter((i) => i.active).map((i) => i.label));

describe('buildNavSections', () => {
  it('hides a link the admin has no permission for, and keeps unmapped ones', () => {
    const sections = buildNavSections({
      pathname: '/dashboard',
      can: only(PERMISSIONS.NOTICES_PUBLISH),
      isSuperAdmin: false,
      pendingResidents: 0,
    });
    expect(labels(sections)).toContain('Notices');
    expect(labels(sections)).toContain('Dashboard');
    expect(labels(sections)).not.toContain('Residents');
    expect(labels(sections)).not.toContain('Maintenance');
  });

  it('shows platform links to a super admin only', () => {
    const admin = buildNavSections({
      pathname: '/dashboard',
      can: everything,
      isSuperAdmin: false,
      pendingResidents: 0,
    });
    const superAdmin = buildNavSections({
      pathname: '/dashboard',
      can: everything,
      isSuperAdmin: true,
      pendingResidents: 0,
    });
    expect(labels(admin)).not.toContain('Societies');
    expect(labels(admin)).not.toContain('Platform');
    expect(labels(superAdmin)).toContain('Societies');
  });

  it('drops a section with nothing left in it', () => {
    const sections = buildNavSections({
      pathname: '/dashboard',
      can: () => false,
      isSuperAdmin: false,
      pendingResidents: 0,
    });
    for (const s of sections) expect(s.items.length).toBeGreaterThan(0);
  });

  it.each([
    ['/staff/leaves', 'Staff Leaves'],
    ['/staff/abc-123', 'Staff'],
    ['/settings/admins', 'Admins & Roles'],
    ['/settings', 'Settings'],
    ['/notices', 'Notices'],
  ])('marks exactly one link current on %s', (pathname, expected) => {
    const sections = buildNavSections({
      pathname,
      can: everything,
      isSuperAdmin: true,
      pendingResidents: 0,
    });
    expect(active(sections)).toEqual([expected]);
  });

  it('marks nothing current on a page outside the menu', () => {
    const sections = buildNavSections({
      pathname: '/staffroom',
      can: everything,
      isSuperAdmin: true,
      pendingResidents: 0,
    });
    expect(active(sections)).toEqual([]);
  });

  it('says what the residents count is counting', () => {
    const sections = buildNavSections({
      pathname: '/dashboard',
      can: everything,
      isSuperAdmin: false,
      pendingResidents: 3,
    });
    const residents = sections.flatMap((s) => s.items).find((i) => i.label === 'Residents');
    expect(residents?.badge).toEqual({ count: 3, label: 'waiting for approval' });
  });

  it('keeps the top links untitled and names the rest', () => {
    const sections = buildNavSections({
      pathname: '/dashboard',
      can: everything,
      isSuperAdmin: true,
      pendingResidents: 0,
    });
    expect(sections[0].title).toBeUndefined();
    expect(sections.slice(1).map((s) => s.title)).toEqual([
      'Operations',
      'Finance',
      'Community',
      'System',
    ]);
  });
});
