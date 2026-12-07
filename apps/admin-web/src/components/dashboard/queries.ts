'use client';

import { useQuery } from '@tanstack/react-query';

import { api } from '@/lib/api';
import type { DashboardEvent } from '@/lib/dashboard';
import { useLiveRefresh } from '@/lib/live';
import { SOS_FALLBACK_POLL_SECONDS } from '@/lib/sos';
import { useAuthStore } from '@/store/auth.store';

/**
 * The dashboard's reads, one hook each. Panels that need the same data call
 * the same hook: react-query shares one request per key, so the inbox and the
 * stat grid do not fetch the stats twice.
 */

export type DashboardStats = {
  totalResidents: number;
  totalStaff: number;
  openServiceRequests: number;
  pendingComplaints: number;
  todayVisitors: number;
  overdueMaintenanceBills: number;
  activeAlerts: number;
  occupancyRate: number;
};

export type PendingResident = { id: string; name?: string | null; phone?: string | null };
export type BirthdayItem = { id: string; name: string; flat: string | null; age: number };
export type NoticeItem = { id: string; title: string; publishedAt?: string; isPinned?: boolean };
export type ActivityItem = {
  id: string;
  type: 'VISITOR' | 'SERVICE_REQUEST' | 'COMPLAINT' | 'SOS';
  label: string;
  createdAt: string;
};
export type RecentServiceRequest = {
  id: string;
  category: string;
  description?: string | null;
  status: string;
  createdAt: string;
};
export type AttendanceSummary = {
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
};

function useSocietyId() {
  return useAuthStore(
    (s: { user: { societyId: string } | null }) => s.user?.societyId ?? 'default',
  );
}

export function useDashboardStats() {
  return useQuery({
    queryKey: ['dashboard-stats'],
    queryFn: () => api.get<DashboardStats>('/admin/dashboard/stats'),
    refetchInterval: 30_000,
  });
}

/** Same key as the sidebar's badge, so the two share one request. */
export function usePendingResidents() {
  return useQuery({
    queryKey: ['residents-pending'],
    queryFn: () => api.get<PendingResident[]>('/admin/residents/pending'),
    refetchInterval: 60_000,
  });
}

/**
 * Same key as the SOS page, so opening either shows the other's latest. Like
 * the page, it refetches the moment the server announces an alert, and polls
 * only as the fallback for a dropped connection.
 */
export function useActiveSos() {
  const query = useQuery({
    queryKey: ['active-sos'],
    queryFn: () => api.get<unknown[]>('/sos/active'),
    refetchInterval: SOS_FALLBACK_POLL_SECONDS * 1000,
  });
  useLiveRefresh('sos:new', ['active-sos']);
  return query;
}

export function useBirthdaysToday() {
  const societyId = useSocietyId();
  return useQuery({
    queryKey: ['dashboard-birthdays', societyId],
    queryFn: () => api.get<BirthdayItem[]>('/admin/dashboard/birthdays?on=today'),
    staleTime: 10 * 60_000,
  });
}

export function useDashboardNotices() {
  const societyId = useSocietyId();
  return useQuery({
    queryKey: ['dashboard-notices', societyId],
    queryFn: () => api.get<NoticeItem[]>('/notices'),
    staleTime: 60_000,
  });
}

export function useAdminEvents() {
  const societyId = useSocietyId();
  return useQuery({
    queryKey: ['events-upcoming', societyId],
    queryFn: () => api.get<DashboardEvent[]>('/admin/events'),
  });
}

export function useRecentActivity() {
  const societyId = useSocietyId();
  return useQuery({
    queryKey: ['activity', societyId],
    queryFn: () => api.get<ActivityItem[]>('/admin/activity'),
  });
}

export function useRecentServiceRequests() {
  return useQuery({
    queryKey: ['recent-service-requests'],
    queryFn: () => api.get<RecentServiceRequest[]>('/service-requests?limit=5'),
  });
}

/**
 * Who is on site right now, from staff-app check-ins. Polled because "who is
 * here" is a live question; before this widget, a check-in changed nothing on
 * the dashboard.
 */
export function useAttendanceToday() {
  const societyId = useSocietyId();
  return useQuery({
    queryKey: ['staff-attendance-today', societyId],
    queryFn: () => api.get<AttendanceSummary>('/admin/staff/attendance/today'),
    refetchInterval: 60_000,
    staleTime: 30_000,
  });
}

export function useComplaintsByCategory() {
  const societyId = useSocietyId();
  return useQuery({
    queryKey: ['dashboard-complaints-by-category', societyId],
    queryFn: () =>
      api.get<{ category: string; count: number }[]>('/admin/dashboard/complaints-by-category'),
  });
}

export function useServiceRequestTrend() {
  const societyId = useSocietyId();
  return useQuery({
    queryKey: ['dashboard-sr-trend', societyId],
    queryFn: () => api.get<{ day: string; count: number }[]>('/admin/dashboard/sr-trend'),
  });
}
