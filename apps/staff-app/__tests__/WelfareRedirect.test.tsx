/**
 * Home → Notices opened /welfare, which reads GET /staff/notices — StaffNotice
 * rows, which nothing ever writes — so it was always "No notices yet". The
 * working list is Community → Notices (staff notices plus the society's
 * emergency broadcasts, with who posted them). Old links land there.
 *
 * What would make this fail: /welfare showing its own (always empty) list
 * again.
 */
import { render } from '@testing-library/react-native';

const mockRedirects: string[] = [];
jest.mock('expo-router', () => ({
  Redirect: ({ href }: { href: string }) => {
    mockRedirects.push(href);
    return null;
  },
  router: { push: jest.fn(), back: jest.fn() },
}));

import WelfareRedirect from '../app/welfare';

it('sends /welfare to the notices list that has notices', () => {
  render(<WelfareRedirect />);
  expect(mockRedirects).toEqual(['/community/notices']);
});
