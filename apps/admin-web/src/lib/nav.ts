import {
  LayoutDashboard,
  Users,
  UserCircle,
  Trophy,
  CalendarOff,
  UserCheck,
  Clock,
  Wrench,
  FileText,
  MessageSquareWarning,
  Receipt,
  Megaphone,
  CalendarDays,
  Siren,
  UtensilsCrossed,
  Stethoscope,
  Shirt,
  ConciergeBell,
  Sparkles,
  ShieldCheck,
  HandPlatter,
  ParkingSquare,
  Plane,
  Package,
  Bug,
  Wallet,
  PiggyBank,
  Store,
  BarChart3,
  Home,
  Vote,
  Building2,
  MessagesSquare,
  Settings,
  ScrollText,
  UserCog,
  Layers,
  type LucideIcon,
} from 'lucide-react';

import { PERMISSIONS, type Permission } from '@/lib/permissions';

/**
 * `permission` gates visibility. An item WITHOUT one is considered universally
 * visible to any admin — used for the dashboard landing page and for screens
 * that have not been mapped to a permission yet. That default is deliberate:
 * a missing mapping should degrade to "visible but server-enforced", never to
 * "invisible", or rolling this out would silently hide half the product.
 */
type Item = { href: string; icon: LucideIcon; label: string; permission?: Permission };

const NAV_ITEMS: Item[] = [
  { href: '/dashboard', icon: LayoutDashboard, label: 'Dashboard' },
  { href: '/residents', icon: Users, label: 'Residents', permission: PERMISSIONS.RESIDENTS_READ },
  { href: '/flats', icon: Building2, label: 'Flats & Blocks' },
  { href: '/staff', icon: UserCircle, label: 'Staff', permission: PERMISSIONS.STAFF_READ },
  {
    href: '/staff/leaderboard',
    icon: Trophy,
    label: 'Leaderboard',
    permission: PERMISSIONS.STAFF_READ,
  },
  {
    href: '/staff/leaves',
    icon: CalendarOff,
    label: 'Staff Leaves',
    permission: PERMISSIONS.STAFF_LEAVES_APPROVE,
  },
  {
    href: '/staff/shift-timings',
    icon: Clock,
    label: 'Shift Timings',
    permission: PERMISSIONS.STAFF_WRITE,
  },
  { href: '/visitors', icon: UserCheck, label: 'Visitors', permission: PERMISSIONS.VISITORS_READ },
  {
    href: '/service-requests',
    icon: Wrench,
    label: 'Service Requests',
    permission: PERMISSIONS.SERVICE_REQUESTS_READ,
  },
  { href: '/document-requests', icon: FileText, label: 'Document Requests' },
  {
    href: '/complaints',
    icon: MessageSquareWarning,
    label: 'Complaints',
    permission: PERMISSIONS.COMPLAINTS_READ,
  },
  {
    href: '/maintenance',
    icon: Receipt,
    label: 'Maintenance',
    permission: PERMISSIONS.BILLING_READ,
  },
  { href: '/notices', icon: Megaphone, label: 'Notices', permission: PERMISSIONS.NOTICES_PUBLISH },
  { href: '/events', icon: CalendarDays, label: 'Events', permission: PERMISSIONS.EVENTS_MANAGE },
  { href: '/sos', icon: Siren, label: 'SOS Alerts', permission: PERMISSIONS.SOS_READ },
];

const NAV_SECTIONS: { label: string; items: Item[] }[] = [
  {
    label: 'Operations',
    items: [
      { href: '/canteen', icon: UtensilsCrossed, label: 'Canteen' },
      { href: '/medical', icon: Stethoscope, label: 'Medical' },
      { href: '/laundry', icon: Shirt, label: 'Laundry' },
      { href: '/concierge', icon: ConciergeBell, label: 'Concierge' },
      { href: '/housekeeping', icon: Sparkles, label: 'Housekeeping' },
      { href: '/security', icon: ShieldCheck, label: 'Security' },
      { href: '/domestic-help', icon: HandPlatter, label: 'Domestic Help' },
      { href: '/parking', icon: ParkingSquare, label: 'Parking' },
      { href: '/travel', icon: Plane, label: 'Travel Pauses' },
      { href: '/packages', icon: Package, label: 'Packages' },
      { href: '/pest-control', icon: Bug, label: 'Pest Control' },
    ],
  },
  {
    label: 'Finance',
    items: [
      { href: '/wallet', icon: Wallet, label: 'Wallet Activity' },
      { href: '/budget', icon: PiggyBank, label: 'Society Budget' },
      { href: '/vendors', icon: Store, label: 'Vendors' },
    ],
  },
  {
    label: 'Community',
    items: [
      { href: '/polls', icon: Vote, label: 'Polls' },
      { href: '/property', icon: Home, label: 'Property' },
      { href: '/agm', icon: ScrollText, label: 'AGM / Meetings' },
      { href: '/community', icon: MessagesSquare, label: 'Community Posts' },
      { href: '/infrastructure', icon: Building2, label: 'Infrastructure' },
      { href: '/feedback', icon: BarChart3, label: 'Feedback' },
    ],
  },
  {
    label: 'System',
    items: [
      { href: '/platform', icon: Layers, label: 'Platform' },
      { href: '/societies', icon: Building2, label: 'Societies' },
      { href: '/building-admins', icon: UserCog, label: 'Admins' },
      { href: '/audit', icon: ScrollText, label: 'Audit Log' },
      {
        href: '/settings/admins',
        icon: UserCog,
        label: 'Admins & Roles',
        permission: PERMISSIONS.ADMINS_MANAGE,
      },
      { href: '/settings', icon: Settings, label: 'Settings' },
    ],
  },
];

// Items only super-admins should see.
const SUPER_ADMIN_ONLY = new Set(['/platform', '/societies', '/building-admins']);

/** One link as the sidebar draws it: ui-web's NavItem, with the icon as a component. */
export type NavLink = {
  href: string;
  label: string;
  icon: LucideIcon;
  active: boolean;
  badge?: { count: number; label: string };
};

export type NavLinkSection = { title?: string; items: NavLink[] };

type NavInput = {
  pathname: string;
  can: (...permissions: Permission[]) => boolean;
  isSuperAdmin: boolean;
  /** Residents waiting for approval; shown on the Residents link. */
  pendingResidents: number;
};

const matches = (pathname: string, href: string) =>
  pathname === href || pathname.startsWith(`${href}/`);

/**
 * What the console's sidebar shows for this admin on this page. Exactly one
 * link is current — the most specific one — so /staff/leaves marks "Staff
 * Leaves" and not "Staff" as well. A section with nothing visible is dropped
 * with its heading.
 */
export function buildNavSections({
  pathname,
  can,
  isSuperAdmin,
  pendingResidents,
}: NavInput): NavLinkSection[] {
  const visible = (item: Item, platformGated: boolean) =>
    (!platformGated || !SUPER_ADMIN_ONLY.has(item.href) || isSuperAdmin) &&
    (!item.permission || can(item.permission));

  const raw: { title?: string; items: Item[] }[] = [
    { items: NAV_ITEMS.filter((item) => visible(item, false)) },
    ...NAV_SECTIONS.map((s) => ({
      title: s.label,
      items: s.items.filter((item) => visible(item, true)),
    })),
  ].filter((s) => s.items.length > 0);

  const current = raw
    .flatMap((s) => s.items)
    .filter((item) => matches(pathname, item.href))
    .reduce<string | null>(
      (best, item) => (best === null || item.href.length > best.length ? item.href : best),
      null,
    );

  return raw.map((s) => ({
    title: s.title,
    items: s.items.map((item) => ({
      href: item.href,
      label: item.label,
      icon: item.icon,
      active: item.href === current,
      badge:
        item.href === '/residents' && pendingResidents > 0
          ? { count: pendingResidents, label: 'waiting for approval' }
          : undefined,
    })),
  }));
}
