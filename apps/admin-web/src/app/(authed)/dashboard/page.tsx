'use client';

import { useQuery } from '@tanstack/react-query';
import {
  Users,
  HardHat,
  Wrench,
  KeyRound,
  Banknote,
  ClipboardList,
  Home,
  Siren,
  Clock,
  Megaphone,
  PartyPopper,
  X,
  Cake,
  CalendarDays,
  Pin,
  ArrowRight,
} from 'lucide-react';
import Link from 'next/link';
import { useState, useEffect } from 'react';
import {
  BarChart,
  Bar,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';

import { Stat, Card } from '@/components/primitives';
import { ErrorState } from '@/components/ui/ErrorState';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { useAuthStore } from '@/store/auth.store';

interface DashboardStats {
  totalResidents: number;
  totalStaff: number;
  openServiceRequests: number;
  pendingComplaints: number;
  todayVisitors: number;
  overdueMaintenanceBills: number;
  activeAlerts: number;
  occupancyRate: number;
}

interface FinancialSnapshot {
  collected: number;
  outstanding: number;
  overdue: number;
  period: string;
}

interface ActivityItem {
  id: string;
  type: 'VISITOR' | 'SERVICE_REQUEST' | 'COMPLAINT' | 'SOS';
  label: string;
  createdAt: string;
}

interface EventItem {
  id: string;
  title: string;
  startAt: string;
  venue: string;
  registeredCount: number;
  maxAttendees: number;
  status?: string;
  /** Server-derived: PUBLISHED and still in the future. Cancelled is never upcoming. */
  isUpcoming?: boolean;
  isCancelled?: boolean;
}

/** Society-wide staff attendance for today (GET /admin/staff/attendance/today). */
interface AttendanceSummary {
  summary: {
    date: string;
    totalStaff: number;
    onDuty: number;
    checkedOut: number;
    onLeave: number;
    absent: number;
    late: number;
    present: number;
    attendanceRate: number;
  };
  staff: Array<{
    staffId: string;
    name: string;
    designation: string;
    state: 'ON_DUTY' | 'CHECKED_OUT' | 'ON_LEAVE' | 'ABSENT';
    checkInIst: string | null;
    checkOutIst: string | null;
    isLate: boolean;
  }>;
}

interface ComplaintCategoryDatum {
  category: string;
  count: number;
}

interface SrTrendDatum {
  day: string;
  count: number;
}

interface BirthdayItem {
  id: string;
  name: string;
  flat: string | null;
  age: number;
}

interface NoticeItem {
  id: string;
  title: string;
  publishedAt?: string;
  isPinned?: boolean;
}

const ACTIVITY_DOT: Record<string, string> = {
  VISITOR: 'bg-blue-500',
  SERVICE_REQUEST: 'bg-primary-500',
  COMPLAINT: 'bg-amber-500',
  SOS: 'bg-red-500',
};

function relativeTime(isoString: string): string {
  const diffMs = Date.now() - new Date(isoString).getTime();
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

function formatEventDate(isoString: string): string {
  return new Date(isoString).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

const SOS_DISMISS_TTL_MS = 10 * 60 * 1000; // 10 minutes

export default function DashboardPage() {
  const societyId = useAuthStore(
    (s: { user: { societyId: string } | null }) => s.user?.societyId ?? 'default',
  );

  const {
    data: stats,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['dashboard-stats'],
    queryFn: () => api.get<DashboardStats>('/admin/dashboard/stats'),
    refetchInterval: 30_000,
  });

  const { data: recentSR } = useQuery({
    queryKey: ['recent-service-requests'],
    queryFn: () => api.get<any[]>('/service-requests?limit=5'),
  });

  const { data: activeAlerts } = useQuery({
    queryKey: ['active-sos'],
    queryFn: () => api.get<any[]>('/sos/active'),
    refetchInterval: 30_000,
  });

  const { data: pendingResidents } = useQuery({
    queryKey: ['residents-pending'],
    queryFn: () => api.get<any[]>('/admin/residents/pending'),
    refetchInterval: 60_000,
  });

  const { data: financial } = useQuery({
    queryKey: ['financial', societyId],
    queryFn: () => api.get<FinancialSnapshot>('/admin/dashboard/financial'),
  });

  const { data: activity } = useQuery({
    queryKey: ['activity', societyId],
    queryFn: () => api.get<ActivityItem[]>('/admin/activity'),
  });

  const { data: events } = useQuery({
    queryKey: ['events-upcoming', societyId],
    queryFn: () => api.get<EventItem[]>('/admin/events'),
  });

  /**
   * Staff on duty right now.
   *
   * Check-in wrote a StaffAttendance row correctly, but nothing on the
   * dashboard ever READ it — there was no endpoint and no widget, so a staff
   * member could check in and the dashboard looked identical. Polled on a short
   * interval because "who is on site" is a live operational question.
   */
  const { data: attendance } = useQuery({
    queryKey: ['staff-attendance-today', societyId],
    queryFn: () => api.get<AttendanceSummary>('/admin/staff/attendance/today'),
    refetchInterval: 60_000,
    staleTime: 30_000,
  });

  const { data: complaintChartData } = useQuery({
    queryKey: ['dashboard-complaints-by-category', societyId],
    queryFn: () => api.get<ComplaintCategoryDatum[]>('/admin/dashboard/complaints-by-category'),
  });

  const { data: srTrendData } = useQuery({
    queryKey: ['dashboard-sr-trend', societyId],
    queryFn: () => api.get<SrTrendDatum[]>('/admin/dashboard/sr-trend'),
  });

  // F6: today's birthdays — drives both the inbox + Today @ Society widgets.
  const { data: birthdays = [] } = useQuery({
    queryKey: ['dashboard-birthdays', societyId],
    queryFn: () => api.get<BirthdayItem[]>('/admin/dashboard/birthdays?on=today'),
    staleTime: 10 * 60_000,
  });

  // Notices — used to surface pinned count and recency on Today @ Society.
  const { data: notices = [] } = useQuery({
    queryKey: ['dashboard-notices', societyId],
    queryFn: () => api.get<NoticeItem[]>('/notices'),
    staleTime: 60_000,
  });

  // SOS banner dismissal
  const sosDismissKey = `sos-dismissed-${societyId}`;
  const [sosDismissed, setSosDismissed] = useState(false);

  useEffect(() => {
    const stored = localStorage.getItem(sosDismissKey);
    if (stored) {
      const ts = parseInt(stored, 10);
      if (Date.now() - ts < SOS_DISMISS_TTL_MS) {
        setSosDismissed(true);
      } else {
        localStorage.removeItem(sosDismissKey);
        setSosDismissed(false);
      }
    }
  }, [sosDismissKey]);

  function handleSosDismiss() {
    localStorage.setItem(sosDismissKey, String(Date.now()));
    setSosDismissed(true);
  }

  const showSosBanner = (activeAlerts?.length ?? 0) > 0 && !sosDismissed;

  // Upcoming events: PUBLISHED and in the future, soonest first, top 3.
  //
  // This filtered on the date alone, so cancelling an event left it sitting
  // under "Upcoming Events" until its date passed. `isUpcoming` is derived
  // server-side (see AdminService.getAdminEvents) so every surface agrees;
  // the status fallback covers a cached response from an older API.
  const upcomingEvents = (events ?? [])
    .filter(
      (e) =>
        e.isUpcoming ??
        (e.status !== 'CANCELLED' && e.status !== 'DRAFT' && new Date(e.startAt) > new Date()),
    )
    .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime())
    .slice(0, 3);

  const STAT_CARDS: Array<{
    label: string;
    value: number | string | undefined;
    Icon: typeof Users;
    color: string;
    href: string;
    alert?: boolean;
    subtitle?: string;
  }> = [
    {
      label: 'Residents',
      value: stats?.totalResidents,
      Icon: Users,
      color: 'bg-blue-50 text-blue-600',
      href: '/residents',
    },
    {
      label: 'Staff',
      value: stats?.totalStaff,
      Icon: HardHat,
      color: 'bg-purple-50 text-purple-600',
      href: '/staff',
    },
    {
      label: 'Open Requests',
      value: stats?.openServiceRequests,
      Icon: Wrench,
      color: 'bg-amber-50 text-amber-600',
      href: '/service-requests',
    },
    {
      label: 'Today Visitors',
      value: stats?.todayVisitors,
      Icon: KeyRound,
      color: 'bg-teal-50 text-teal-600',
      href: '/visitors',
    },
    {
      label: 'Overdue Bills',
      value: stats?.overdueMaintenanceBills,
      Icon: Banknote,
      color: 'bg-red-50 text-red-600',
      href: '/maintenance',
    },
    {
      label: 'Pending Complaints',
      value: stats?.pendingComplaints,
      Icon: ClipboardList,
      color: 'bg-orange-50 text-orange-600',
      href: '/complaints',
    },
    {
      label: 'Occupancy',
      value: stats ? `${stats.occupancyRate}%` : undefined,
      Icon: Home,
      color: 'bg-green-50 text-green-600',
      href: '/residents',
    },
    {
      label: 'SOS Alerts',
      value: stats?.activeAlerts,
      Icon: Siren,
      color: 'bg-red-50 text-red-600',
      href: '/sos',
      alert: (stats?.activeAlerts ?? 0) > 0,
    },
    {
      label: 'Pending Approvals',
      value: pendingResidents?.length,
      Icon: Clock,
      color: 'bg-amber-50 text-amber-600',
      href: '/residents',
      subtitle: 'Residents awaiting approval',
      alert: (pendingResidents?.length ?? 0) > 0,
    },
  ];

  const QUICK_ACTIONS: Array<{
    label: string;
    href: string;
    Icon: typeof Megaphone;
    color: string;
  }> = [
    { label: 'Post Notice', href: '/notices', Icon: Megaphone, color: 'bg-blue-500' },
    { label: 'Create Event', href: '/events', Icon: PartyPopper, color: 'bg-purple-500' },
    { label: 'Send Alert', href: '/sos', Icon: Siren, color: 'bg-red-500' },
    { label: 'Generate Bills', href: '/maintenance', Icon: Banknote, color: 'bg-green-500' },
  ];

  return (
    <div className="p-6 lg:p-8">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
        <p className="mt-1 text-sm text-gray-500">
          {new Date().toLocaleDateString('en-IN', {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
            year: 'numeric',
          })}
        </p>
      </div>

      {/* Active SOS banner */}
      {showSosBanner && (
        <div className="mb-6 flex items-center justify-between rounded-2xl bg-red-500 px-6 py-4 text-white">
          <div className="flex items-center gap-3">
            <Siren className="h-7 w-7 animate-pulse" />
            <div>
              <p className="font-bold">
                {activeAlerts!.length} Active SOS Alert{activeAlerts!.length > 1 ? 's' : ''}
              </p>
              <p className="text-sm text-red-100">Immediate attention required</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <a
              href="/sos"
              className="rounded-xl bg-white px-4 py-2 text-sm font-semibold text-red-600 transition-colors hover:bg-red-50"
            >
              View Now
            </a>
            <button
              onClick={handleSosDismiss}
              aria-label="Dismiss SOS banner"
              className="rounded-xl bg-red-600 p-2 text-sm font-semibold text-white transition-colors hover:bg-red-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Quick Actions */}
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {QUICK_ACTIONS.map((action) => (
          <a
            key={action.label}
            href={action.href}
            className={cn(
              'flex items-center gap-3 rounded-2xl px-4 py-3 text-sm font-medium text-white transition-opacity hover:opacity-90',
              action.color,
            )}
          >
            <action.Icon className="h-5 w-5" />
            {action.label}
          </a>
        ))}
      </div>

      {isError && (
        <ErrorState
          onRetry={refetch}
          message="Dashboard stats couldn't be loaded. Your data is safe — please try again."
        />
      )}

      {/* F3: Today's Inbox + Today @ Society widgets */}
      <div className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <TodaysInbox
          pendingResidents={pendingResidents ?? []}
          openComplaints={stats?.pendingComplaints ?? 0}
          overdueBills={stats?.overdueMaintenanceBills ?? 0}
          activeSos={stats?.activeAlerts ?? 0}
          birthdaysToday={birthdays.length}
        />
        <TodayAtSociety
          birthdays={birthdays}
          upcomingEvent={upcomingEvents[0]}
          pinnedNoticesCount={notices.filter((n) => n.isPinned).length}
        />
      </div>

      {/* Stats grid — restyled with the Stat primitive */}
      <div className="mb-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {STAT_CARDS.map((card) => (
          <Link key={card.label} href={card.href} className="block">
            <Stat
              label={card.label}
              value={isLoading ? '…' : (card.value ?? 0)}
              hint={card.subtitle}
              className={cn(
                'transition-colors hover:border-gray-300',
                card.alert && 'border-red-300',
                card.label === 'Pending Approvals' && card.alert && 'border-amber-300',
              )}
            />
          </Link>
        ))}
      </div>

      {/* Financial Snapshot */}
      <div className="mb-8 grid grid-cols-3 gap-4">
        <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
          <p className="mb-1 text-sm text-gray-500">Collected</p>
          {financial ? (
            <p className="text-2xl font-bold text-green-600">
              ₹{financial.collected.toLocaleString()}
            </p>
          ) : (
            <div className="h-8 w-24 animate-pulse rounded bg-gray-200" />
          )}
          {financial && <p className="mt-1 text-xs text-gray-400">{financial.period}</p>}
        </div>
        <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
          <p className="mb-1 text-sm text-gray-500">Outstanding</p>
          {financial ? (
            <p className="text-2xl font-bold text-amber-500">
              ₹{financial.outstanding.toLocaleString()}
            </p>
          ) : (
            <div className="h-8 w-24 animate-pulse rounded bg-gray-200" />
          )}
          {financial && <p className="mt-1 text-xs text-gray-400">{financial.period}</p>}
        </div>
        <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
          <p className="mb-1 text-sm text-gray-500">Overdue</p>
          {financial ? (
            <p className="text-2xl font-bold text-red-500">₹{financial.overdue.toLocaleString()}</p>
          ) : (
            <div className="h-8 w-24 animate-pulse rounded bg-gray-200" />
          )}
          {financial && <p className="mt-1 text-xs text-gray-400">{financial.period}</p>}
        </div>
      </div>

      {/* Recent service requests */}
      <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4">
          <h2 className="font-semibold text-gray-900">Recent Service Requests</h2>
          <Link href="/service-requests" className="text-sm text-primary-500 hover:underline">
            View all
          </Link>
        </div>
        <div className="divide-y divide-gray-50">
          {!recentSR?.length ? (
            <p className="px-6 py-8 text-center text-sm text-gray-400">No service requests</p>
          ) : (
            recentSR.map((sr) => <ServiceRequestRow key={sr.id} sr={sr} />)
          )}
        </div>
      </div>

      {/* Charts */}
      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
          <h3 className="mb-4 font-semibold text-gray-900">Complaints by Category</h3>
          {complaintChartData === undefined ? (
            <div className="flex h-[200px] items-center justify-center text-sm text-gray-400">
              Loading…
            </div>
          ) : complaintChartData.length === 0 ? (
            <div className="flex h-[200px] items-center justify-center text-sm text-gray-400">
              No complaints recorded
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={complaintChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                <XAxis
                  dataKey="category"
                  tick={{ fontSize: 11, fill: '#6B7280' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#6B7280' }}
                  axisLine={false}
                  tickLine={false}
                  allowDecimals={false}
                />
                <Tooltip
                  contentStyle={{
                    background: '#FFFFFF',
                    border: '1px solid #E5E7EB',
                    borderRadius: 10,
                    color: '#111827',
                  }}
                />
                <Bar dataKey="count" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
        <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
          <h3 className="mb-4 font-semibold text-gray-900">Service Requests (Last 30 days)</h3>
          {srTrendData === undefined ? (
            <div className="flex h-[200px] items-center justify-center text-sm text-gray-400">
              Loading…
            </div>
          ) : srTrendData.every((d) => d.count === 0) ? (
            <div className="flex h-[200px] items-center justify-center text-sm text-gray-400">
              No service requests in the last 30 days
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={200}>
              <AreaChart data={srTrendData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                <XAxis
                  dataKey="day"
                  tick={{ fontSize: 11, fill: '#6B7280' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#6B7280' }}
                  axisLine={false}
                  tickLine={false}
                  allowDecimals={false}
                />
                <Tooltip
                  contentStyle={{
                    background: '#FFFFFF',
                    border: '1px solid #E5E7EB',
                    borderRadius: 10,
                    color: '#111827',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="count"
                  stroke="hsl(var(--primary))"
                  strokeWidth={2}
                  fill="rgba(130,26,82,0.10)"
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Staff on duty — reflects check-ins from the staff app in near real time */}
      <div className="mt-4 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="font-semibold text-gray-900">Staff On Duty</h3>
            <p className="mt-0.5 text-xs text-gray-400">
              Live from staff app check-ins{attendance ? ` · ${attendance.summary.date}` : ''}
            </p>
          </div>
          <Link
            href="/staff"
            className="text-xs font-medium text-primary-600 hover:text-primary-700"
          >
            View staff
          </Link>
        </div>

        {!attendance ? (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-16 animate-pulse rounded-xl bg-gray-100" />
            ))}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {[
                {
                  label: 'On duty',
                  value: attendance.summary.onDuty,
                  tone: 'bg-green-50 text-green-700',
                },
                {
                  label: 'Checked out',
                  value: attendance.summary.checkedOut,
                  tone: 'bg-gray-50 text-gray-600',
                },
                {
                  label: 'On leave',
                  value: attendance.summary.onLeave,
                  tone: 'bg-blue-50 text-blue-700',
                },
                {
                  label: 'Absent',
                  value: attendance.summary.absent,
                  tone: 'bg-red-50 text-red-700',
                },
              ].map((card) => (
                <div key={card.label} className={cn('rounded-xl px-4 py-3', card.tone)}>
                  <p className="text-2xl font-bold leading-tight">{card.value}</p>
                  <p className="mt-0.5 text-xs font-medium">{card.label}</p>
                </div>
              ))}
            </div>

            <div className="mt-3 flex items-center gap-4 text-xs text-gray-500">
              <span>
                <span className="font-semibold text-gray-900">{attendance.summary.present}</span>
                {' of '}
                {attendance.summary.totalStaff} present ({attendance.summary.attendanceRate}%)
              </span>
              {attendance.summary.late > 0 && (
                <span className="font-medium text-amber-600">{attendance.summary.late} late</span>
              )}
            </div>

            {attendance.staff.filter((s) => s.state === 'ON_DUTY').length > 0 && (
              <ul className="mt-3 max-h-44 divide-y divide-gray-50 overflow-y-auto">
                {attendance.staff
                  .filter((s) => s.state === 'ON_DUTY')
                  .map((s) => (
                    <li key={s.staffId} className="flex items-center justify-between py-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-gray-900">{s.name}</p>
                        <p className="truncate text-xs text-gray-400">{s.designation}</p>
                      </div>
                      <div className="ml-3 shrink-0 text-right">
                        <p className="text-xs text-gray-500">In {s.checkInIst?.slice(11) ?? '—'}</p>
                        {s.isLate && <p className="text-[11px] font-medium text-amber-600">Late</p>}
                      </div>
                    </li>
                  ))}
              </ul>
            )}

            {attendance.summary.totalStaff === 0 && (
              <p className="mt-3 text-sm text-gray-400">No staff on record yet.</p>
            )}
          </>
        )}
      </div>

      {/* Activity Feed + Upcoming Events */}
      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Activity Feed */}
        <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
          <h3 className="mb-4 font-semibold text-gray-900">Recent Activity</h3>
          {!activity?.length ? (
            <div className="py-8 text-center">
              <ClipboardList className="mx-auto mb-2 h-8 w-8 text-gray-300" />
              <p className="text-sm text-gray-400">No recent activity yet</p>
            </div>
          ) : (
            <ul className="space-y-3">
              {activity.slice(0, 10).map((item) => (
                <li key={item.id} className="flex items-start gap-3">
                  <span
                    className={cn(
                      'mt-1.5 h-2 w-2 shrink-0 rounded-full',
                      ACTIVITY_DOT[item.type] ?? 'bg-gray-400',
                    )}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm text-gray-900">{item.label}</p>
                  </div>
                  <span className="shrink-0 text-xs text-gray-400">
                    {relativeTime(item.createdAt)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Upcoming Events */}
        <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
          <h3 className="mb-4 font-semibold text-gray-900">Upcoming Events</h3>
          {!upcomingEvents.length ? (
            <div className="py-8 text-center">
              <PartyPopper className="mx-auto mb-2 h-8 w-8 text-gray-300" />
              <p className="text-sm text-gray-400">No upcoming events</p>
            </div>
          ) : (
            <ul className="space-y-3">
              {upcomingEvents.map((event) => (
                <li
                  key={event.id}
                  className="flex items-start gap-3 rounded-xl border border-gray-100 bg-white px-4 py-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-gray-900">{event.title}</p>
                    <p className="mt-0.5 truncate text-xs text-gray-400">{event.venue}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-xs font-medium text-primary-600">
                      {formatEventDate(event.startAt)}
                    </p>
                    <p className="mt-0.5 text-xs text-gray-400">
                      {event.registeredCount} / {event.maxAttendees} registered
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

const STATUS_META: Record<string, { label: string; color: string }> = {
  PENDING: { label: 'Pending', color: 'bg-blue-100 text-blue-700' },
  ASSIGNED: { label: 'Assigned', color: 'bg-purple-100 text-purple-700' },
  IN_PROGRESS: { label: 'In Progress', color: 'bg-amber-100 text-amber-700' },
  COMPLETED: { label: 'Completed', color: 'bg-green-100 text-green-700' },
  REJECTED: { label: 'Rejected', color: 'bg-red-100 text-red-700' },
};

function ServiceRequestRow({ sr }: { sr: any }) {
  const meta = STATUS_META[sr.status] ?? STATUS_META.PENDING;
  return (
    <div className="flex items-center gap-4 px-6 py-3.5">
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-gray-900">{sr.category}</p>
        <p className="mt-0.5 truncate text-xs text-gray-400">{sr.description}</p>
      </div>
      <div className="flex shrink-0 items-center gap-3">
        <span className={cn('rounded-full px-2.5 py-1 text-xs font-medium', meta.color)}>
          {meta.label}
        </span>
        <span className="text-xs text-gray-400">
          {new Date(sr.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
        </span>
      </div>
    </div>
  );
}

// F3: "Today's Inbox" surfaces the 5 most-urgent items needing admin
// attention. We grade by impact (active SOS > overdue bills > pending
// residents > open complaints > today's birthdays) and cap at 5 — anything
// past that belongs on the relevant detail page.
function TodaysInbox({
  pendingResidents,
  openComplaints,
  overdueBills,
  activeSos,
  birthdaysToday,
}: {
  pendingResidents: any[];
  openComplaints: number;
  overdueBills: number;
  activeSos: number;
  birthdaysToday: number;
}) {
  type Row = { id: string; icon: typeof Siren; label: string; href: string; tone: string };
  const rows: Row[] = [];
  if (activeSos > 0) {
    rows.push({
      id: 'sos',
      icon: Siren,
      label: `${activeSos} active SOS alert${activeSos === 1 ? '' : 's'}`,
      href: '/sos',
      tone: 'text-red-600',
    });
  }
  if (overdueBills > 0) {
    rows.push({
      id: 'bills',
      icon: Banknote,
      label: `${overdueBills} overdue maintenance bill${overdueBills === 1 ? '' : 's'}`,
      href: '/maintenance',
      tone: 'text-amber-600',
    });
  }
  pendingResidents.slice(0, 3).forEach((r) => {
    rows.push({
      id: `resident-${r.id}`,
      icon: Clock,
      label: `Approve resident: ${r.name ?? r.phone ?? 'pending'}`,
      href: `/residents/${r.id}`,
      tone: 'text-amber-600',
    });
  });
  if (openComplaints > 0) {
    rows.push({
      id: 'complaints',
      icon: ClipboardList,
      label: `${openComplaints} pending complaint${openComplaints === 1 ? '' : 's'}`,
      href: '/complaints',
      tone: 'text-orange-600',
    });
  }
  if (birthdaysToday > 0) {
    rows.push({
      id: 'birthdays',
      icon: Cake,
      label: `${birthdaysToday} resident birthday${birthdaysToday === 1 ? '' : 's'} today`,
      href: '#today-at-society',
      tone: 'text-pink-600',
    });
  }

  const limited = rows.slice(0, 5);
  return (
    <Card>
      <div className="mb-3 flex items-start justify-between">
        <div>
          <h2 className="text-[15px] font-semibold text-gray-950">Today&apos;s Inbox</h2>
          <p className="mt-0.5 text-[12px] text-gray-500">Items that need your attention now.</p>
        </div>
      </div>
      {limited.length === 0 ? (
        <div className="py-8 text-center">
          <ClipboardList className="mx-auto mb-2 h-7 w-7 text-gray-300" />
          <p className="text-[13px] text-gray-500">Inbox zero — nothing urgent today.</p>
        </div>
      ) : (
        <ul className="-mx-1 divide-y divide-gray-100">
          {limited.map((row) => (
            <li key={row.id}>
              <Link
                href={row.href}
                className="flex items-center gap-3 rounded-lg px-1 py-2.5 transition-colors hover:bg-gray-50"
              >
                <row.icon className={cn('h-4 w-4 shrink-0', row.tone)} />
                <span className="flex-1 truncate text-[13px] text-gray-800">{row.label}</span>
                <ArrowRight className="h-3.5 w-3.5 text-gray-300 group-hover:text-gray-500" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

// F3: "Today @ Society" — celebratory + community-flavoured glance card.
// Birthdays first (event-of-the-day), then the next upcoming event in the
// week, then pinned notices count as a quick civic-attention signal.
function TodayAtSociety({
  birthdays,
  upcomingEvent,
  pinnedNoticesCount,
}: {
  birthdays: BirthdayItem[];
  upcomingEvent: EventItem | undefined;
  pinnedNoticesCount: number;
}) {
  const eventInSevenDays =
    upcomingEvent && new Date(upcomingEvent.startAt).getTime() - Date.now() < 7 * 86_400_000
      ? upcomingEvent
      : undefined;
  return (
    <Card>
      <div className="mb-3 flex items-start justify-between">
        <div>
          <h2 className="text-[15px] font-semibold text-gray-950" id="today-at-society">
            Today @ Society
          </h2>
          <p className="mt-0.5 text-[12px] text-gray-500">
            A quick civic glance — birthdays, events, pinned notices.
          </p>
        </div>
      </div>
      <div className="space-y-3">
        <div className="flex items-start gap-3 px-1 py-2">
          <Cake className="mt-0.5 h-4 w-4 shrink-0 text-pink-600" />
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-medium text-gray-900">
              {birthdays.length === 0
                ? 'No birthdays today'
                : `${birthdays.length} birthday${birthdays.length === 1 ? '' : 's'} today`}
            </p>
            {birthdays.length > 0 && (
              <p className="mt-0.5 truncate text-[12px] text-gray-500">
                {birthdays
                  .slice(0, 3)
                  .map((b) => b.name)
                  .join(', ')}
                {birthdays.length > 3 && `, +${birthdays.length - 3} more`}
              </p>
            )}
          </div>
        </div>
        <div className="flex items-start gap-3 px-1 py-2">
          <CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-purple-600" />
          <div className="min-w-0 flex-1">
            {eventInSevenDays ? (
              <Link href="/events" className="block">
                <p className="truncate text-[13px] font-medium text-gray-900">
                  {eventInSevenDays.title}
                </p>
                <p className="mt-0.5 text-[12px] text-gray-500">
                  {new Date(eventInSevenDays.startAt).toLocaleDateString('en-IN', {
                    weekday: 'short',
                    day: 'numeric',
                    month: 'short',
                  })}
                  {' · '}
                  {eventInSevenDays.venue}
                </p>
              </Link>
            ) : (
              <p className="text-[13px] font-medium text-gray-900">No events in the next 7 days</p>
            )}
          </div>
        </div>
        <Link
          href="/notices"
          className="flex items-start gap-3 rounded-lg px-1 py-2 transition-colors hover:bg-gray-50"
        >
          <Pin className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-medium text-gray-900">
              {pinnedNoticesCount === 0
                ? 'No pinned notices'
                : `${pinnedNoticesCount} pinned notice${pinnedNoticesCount === 1 ? '' : 's'}`}
            </p>
            <p className="mt-0.5 text-[12px] text-gray-500">Open the noticeboard</p>
          </div>
        </Link>
      </div>
    </Card>
  );
}
