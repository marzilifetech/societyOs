'use client';

import { PageHeader } from '@marzi/ui-web';

import { ActivityAndEvents } from '@/components/dashboard/ActivityAndEvents';
import { DashboardCharts } from '@/components/dashboard/DashboardCharts';
import { FinancialSnapshot } from '@/components/dashboard/FinancialSnapshot';
import { QuickActions } from '@/components/dashboard/QuickActions';
import { RecentServiceRequests } from '@/components/dashboard/RecentServiceRequests';
import { SosBanner } from '@/components/dashboard/SosBanner';
import { StaffOnDuty } from '@/components/dashboard/StaffOnDuty';
import { StatGrid } from '@/components/dashboard/StatGrid';
import { TodayAtSociety, TodaysInbox } from '@/components/dashboard/TodayPanels';
import { dashboardDate } from '@/lib/dashboard';

/**
 * The admin's first screen: an open SOS above everything, then what needs
 * them today, the society in numbers, and the detail below. Each section
 * fetches its own data and handles its own loading, so one slow endpoint
 * never blanks the page.
 */
export default function DashboardPage() {
  return (
    <div className="flex flex-col gap-5 p-5 lg:px-8 lg:py-6">
      <PageHeader
        title="Dashboard"
        description={dashboardDate(new Date())}
        actions={<QuickActions />}
      />
      <SosBanner />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <TodaysInbox />
        <TodayAtSociety />
      </div>
      <StatGrid />
      <FinancialSnapshot />
      <RecentServiceRequests />
      <DashboardCharts />
      <StaffOnDuty />
      <ActivityAndEvents />
    </div>
  );
}
