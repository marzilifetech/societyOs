/**
 * openCarePortal — how the app opens Marzi Care in its WebView.
 *
 * What would make these fail: a resident with senior mode on landing in the
 * portal at the default scale (thinner borders, fainter secondary text than
 * the app they came from); the handoff token dropped; a failed mint keeping
 * the portal closed instead of opening it for an OTP sign-in.
 */
const mockPush = jest.fn();
jest.mock('expo-router', () => ({ router: { push: (...a: unknown[]) => mockPush(...a) } }));
const mockPost = jest.fn();
jest.mock('../src/lib/api', () => ({ api: { post: (...a: unknown[]) => mockPost(...a) } }));

import { openCarePortal } from '../src/lib/care-portal';
import { useAccessibilityStore } from '../src/store/accessibility.store';

const openedUrl = () => new URL(mockPush.mock.calls[0][0].params.url as string);

beforeEach(() => {
  mockPush.mockClear();
  mockPost.mockReset();
  useAccessibilityStore.setState({ seniorMode: false });
});

it('signs the resident straight in with a handoff token', async () => {
  mockPost.mockResolvedValueOnce({ token: 'tok 1' });
  await openCarePortal();
  expect(openedUrl().pathname).toBe('/care/enter');
  expect(openedUrl().searchParams.get('t')).toBe('tok 1');
});

it('asks for the senior scale when senior mode is on', async () => {
  useAccessibilityStore.setState({ seniorMode: true });
  mockPost.mockResolvedValueOnce({ token: 'tok' });
  await openCarePortal();
  expect(openedUrl().searchParams.get('scale')).toBe('senior');
});

it('asks for the default scale when senior mode is off, so the portal forgets an earlier choice', async () => {
  mockPost.mockResolvedValueOnce({ token: 'tok' });
  await openCarePortal();
  expect(openedUrl().searchParams.get('scale')).toBe('default');
});

it('still opens the portal, at the right scale, when the token cannot be minted', async () => {
  useAccessibilityStore.setState({ seniorMode: true });
  mockPost.mockRejectedValueOnce(new Error('offline'));
  await openCarePortal();
  expect(openedUrl().pathname).toBe('/care');
  expect(openedUrl().searchParams.get('scale')).toBe('senior');
});
