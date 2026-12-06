import { AppShell } from '@marzi/ui-web';

import { AuthGuard } from '@/components/auth/AuthGuard';
import { CrossTabSocietySync } from '@/components/layout/CrossTabSocietySync';
import { Sidebar } from '@/components/layout/Sidebar';
import { TopBar } from '@/components/layout/TopBar';
import { OfflineBanner } from '@/components/ui/OfflineBanner';
import { AccessProvider } from '@/lib/useAccess';

// Opt the entire authed route segment OUT of static generation. These pages
// are runtime-only dashboards: every child component reads from React Query,
// localStorage, useSearchParams, etc. — none of it is statically pre-renderable
// and Next.js 15 will deopt the build (`useSearchParams() should be wrapped
// in a Suspense boundary`) the moment any child uses one of those hooks
// without Suspense. Rather than chase Suspense wrappers across 40+ pages,
// declare the segment dynamic. Amplify is provisioned as WEB_COMPUTE (SSR),
// so dynamic rendering is the supported and intended runtime mode here.
//
// See: https://nextjs.org/docs/app/api-reference/file-conventions/route-segment-config#dynamic
export const dynamic = 'force-dynamic';

export default function AuthedLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthGuard>
      {/* INSIDE AuthGuard on purpose: the access query needs a session, and
          mounting it above the guard fires a 401 on every unauthenticated
          paint. */}
      <AccessProvider>
        {/* OfflineBanner renders nothing when online; absolutely-positioned at
            top when offline so users get honest network feedback instead of
            opaque "Something went wrong" errors. */}
        <OfflineBanner />
        {/* Reload this tab when another tab switches the active society —
            prevents stale React Query cache from leaking the previous tenant's
            data into the current tab. */}
        <CrossTabSocietySync />
        {/* ui-web's frame: skip link, the sidebar inline on a wide screen and
            in a drawer on a narrow one, the top bar, and the page as <main>.
            Pages pad themselves, so the shell does not. */}
        <AppShell sidebar={<Sidebar />} topBar={<TopBar />} contentPadding="none">
          <div className="overflow-x-hidden">{children}</div>
        </AppShell>
      </AccessProvider>
    </AuthGuard>
  );
}
