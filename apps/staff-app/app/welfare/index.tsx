import { Redirect } from 'expo-router';

/**
 * Old links to /welfare land on Community → Notices. This screen read
 * GET /staff/notices — StaffNotice rows, which nothing ever writes — so it
 * was always empty; the notices list there has staff notices and the
 * society's emergency broadcasts, with who posted them.
 */
export default function WelfareRedirect() {
  return <Redirect href="/community/notices" />;
}
