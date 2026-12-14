import type { Metadata } from 'next';
import QRCode from 'qrcode';

import { StaffAppDownload } from '@/components/staff-app/StaffAppDownload';
import { fetchLatest, STAFF_APK_LATEST_URL, STAFF_APP_PAGE_URL } from '@/lib/staff-app-release';

// Public: the staff app's direct APK download (Play is the alternative). It
// sits outside (authed) on purpose — guards open it from a link before they
// have any account here. The staff app's update prompt points at it too.
export const metadata: Metadata = {
  title: 'Marzi Staff app — download for Android',
  description:
    'Download the Marzi Staff app for Android: attendance, tasks, the gate and shifts for staff at Marzi communities.',
  robots: { index: false },
};

// latest.json is re-read at most every 5 minutes (STAFF_APK_REVALIDATE_S).
export const revalidate = 300;

async function qrSvg(): Promise<string | null> {
  try {
    return await QRCode.toString(STAFF_APP_PAGE_URL, { type: 'svg', margin: 0 });
  } catch (err) {
    console.error('staff-app: QR code failed', err);
    return null;
  }
}

export default async function StaffAppPage() {
  const [result, qr] = await Promise.all([fetchLatest(STAFF_APK_LATEST_URL), qrSvg()]);
  if (!result.ok && STAFF_APK_LATEST_URL) {
    console.warn(`staff-app: latest.json unavailable — ${result.reason}`);
  }
  return <StaffAppDownload result={result} qrSvg={qr} />;
}
