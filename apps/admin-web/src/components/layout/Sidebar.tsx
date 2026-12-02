'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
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
  ChevronRight,
  LogOut,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { SocietySwitcher } from '@/components/layout/SocietySwitcher';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { PERMISSIONS, type Permission } from '@/lib/permissions';
import { signOut } from '@/lib/session';
import { useAccess } from '@/lib/useAccess';
import { useAuthStore } from '@/store/auth.store';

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

function NavItem({ href, icon: Icon, label, badge }: Item & { badge?: number }) {
  const pathname = usePathname();
  const active = pathname === href || pathname.startsWith(`${href}/`);

  return (
    <Link
      href={href}
      className={cn(
        'mb-0.5 flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
        active
          ? 'bg-primary-50 text-primary-700'
          : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900',
      )}
    >
      <Icon className={cn('h-4 w-4 shrink-0', active ? 'text-primary-500' : 'text-gray-400')} />
      <span className="truncate">{label}</span>
      {badge != null && badge > 0 && (
        <span className="ml-auto rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold leading-none text-amber-700">
          {badge}
        </span>
      )}
      {active && badge == null && <ChevronRight className="ml-auto h-3.5 w-3.5 text-primary-500" />}
    </Link>
  );
}

export function Sidebar() {
  const { user } = useAuthStore();
  const queryClient = useQueryClient();
  const { can, isBlockScoped, blocks, access } = useAccess();
  const initials =
    user?.name
      ?.split(' ')
      .map((n) => n[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() ?? 'A';

  // SUPER_ADMIN sits in the Platform society which has no residents; polling
  // every 60s would return zero and waste a request per minute per tab.
  const { data: pendingResidents } = useQuery({
    queryKey: ['residents-pending'],
    queryFn: () => api.get<any[]>('/admin/residents/pending'),
    refetchInterval: 60_000,
    enabled: !!user && user.role !== 'SUPER_ADMIN',
  });
  const pendingCount = pendingResidents?.length ?? 0;

  return (
    <aside className="sticky top-0 flex h-screen w-60 shrink-0 flex-col border-r border-gray-200 bg-white">
      {/* Logo */}
      <div className="border-b border-gray-200 px-5 py-5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary-500">
            <span className="text-sm font-bold text-white">S</span>
          </div>
          <div>
            <h1 className="text-sm font-bold tracking-tight text-gray-900">SocietyOS</h1>
            <p className="-mt-0.5 text-[10px] uppercase tracking-wide text-gray-400">Admin</p>
          </div>
        </div>
      </div>

      <SocietySwitcher />

      {/* Standing reminder that this account does not see the whole society.
          Without it, a block-scoped admin reads partial lists as missing data
          and reports it as a bug. */}
      {isBlockScoped && (
        <div className="mx-3 mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-amber-700">
            Limited to
          </p>
          <p className="mt-0.5 text-xs text-amber-900">
            {blocks.length === 1 ? 'Block ' : 'Blocks '}
            {blocks.join(', ')}
          </p>
        </div>
      )}
      {access?.roleName && !access.isSuperAdmin && (
        <p className="px-5 pt-2 text-[10px] uppercase tracking-widest text-gray-400">
          {access.roleName}
        </p>
      )}

      {/* Nav */}
      <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-3">
        {NAV_ITEMS.filter((item) => !item.permission || can(item.permission)).map((item) => (
          <NavItem
            key={item.href}
            {...item}
            badge={item.href === '/residents' ? pendingCount : undefined}
          />
        ))}

        {NAV_SECTIONS.map((section) => {
          const items = section.items.filter(
            (item) =>
              (!SUPER_ADMIN_ONLY.has(item.href) || user?.role === 'SUPER_ADMIN') &&
              (!item.permission || can(item.permission)),
          );
          if (items.length === 0) return null;
          return (
            <div key={section.label} className="pt-4">
              <p className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-widest text-gray-400">
                {section.label}
              </p>
              {items.map((item) => (
                <NavItem key={item.href} {...item} />
              ))}
            </div>
          );
        })}
      </nav>

      {/* User */}
      <div className="border-t border-gray-200 px-3 py-3">
        <div className="mb-1 flex items-center gap-2.5 rounded-lg bg-gray-50 px-2 py-2">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary-500 text-xs font-bold text-white">
            {initials}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-medium text-gray-900">{user?.name ?? 'Admin'}</p>
            <p className="truncate text-[10px] text-gray-500">
              {user?.role?.replace('_', ' ') ?? 'Administrator'}
            </p>
          </div>
        </div>
        <button
          onClick={() => void signOut(queryClient)}
          className="flex w-full items-center justify-center gap-1.5 py-1.5 text-xs text-gray-500 transition-colors hover:text-red-600"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign out
        </button>
      </div>
    </aside>
  );
}
