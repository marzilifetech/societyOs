/**
 * src/utils/subscription.ts — newspaper and milk deliveries: their words, what
 * a resident can do with each, and the body the add form sends.
 *
 * What would make these fail: the request body changing shape (the API takes
 * type, provider, quantity, frequency as codes); a blank or nonsense quantity
 * sent as NaN instead of 1; an unknown status shown as "Active"; Pause or
 * Resume offered in a state the API refuses; a cancelled delivery offered any
 * action at all.
 */
import {
  splitSubscriptions,
  subscriptionActions,
  subscriptionLine,
  subscriptionRequest,
  subscriptionStatus,
} from '../src/utils/subscription';

describe('subscriptionRequest', () => {
  it('sends the codes, the trimmed provider and a whole quantity', () => {
    expect(
      subscriptionRequest({
        type: 'MILK',
        provider: '  Mother Dairy ',
        quantity: '2',
        frequency: 'DAILY',
      }),
    ).toEqual({ type: 'MILK', provider: 'Mother Dairy', quantity: 2, frequency: 'DAILY' });
  });

  it('a blank or unreadable quantity is sent as 1', () => {
    expect(
      subscriptionRequest({
        type: 'NEWSPAPER',
        provider: 'The Hindu',
        quantity: '',
        frequency: 'WEEKLY',
      }).quantity,
    ).toBe(1);
    expect(
      subscriptionRequest({
        type: 'NEWSPAPER',
        provider: 'The Hindu',
        quantity: 'two',
        frequency: 'WEEKLY',
      }).quantity,
    ).toBe(1);
  });
});

describe('subscriptionStatus', () => {
  it('names each state', () => {
    expect(subscriptionStatus('ACTIVE')).toEqual({ label: 'Active', tone: 'success' });
    expect(subscriptionStatus('PAUSED')).toEqual({ label: 'Paused', tone: 'progress' });
    expect(subscriptionStatus('CANCELLED')).toEqual({ label: 'Stopped', tone: 'neutral' });
  });
  it('shows an unknown state as it came, never as Active', () => {
    expect(subscriptionStatus('EXPIRED')).toEqual({ label: 'EXPIRED', tone: 'neutral' });
  });
});

describe('subscriptionActions', () => {
  it('active can be paused or stopped; paused can be resumed or stopped', () => {
    expect(subscriptionActions('ACTIVE')).toEqual({ pause: true, resume: false, cancel: true });
    expect(subscriptionActions('PAUSED')).toEqual({ pause: false, resume: true, cancel: true });
  });
  it('a cancelled delivery has nothing left to do', () => {
    expect(subscriptionActions('CANCELLED')).toEqual({
      pause: false,
      resume: false,
      cancel: false,
    });
  });
});

describe('subscriptionLine', () => {
  it('reads as words, not codes', () => {
    expect(subscriptionLine({ type: 'NEWSPAPER', quantity: 1, frequency: 'DAILY' })).toBe(
      'Newspaper · Quantity 1 · Daily',
    );
    expect(subscriptionLine({ type: 'FLOWERS', quantity: 3, frequency: 'MONTHLY' })).toBe(
      'FLOWERS · Quantity 3 · Monthly',
    );
  });
});

describe('splitSubscriptions', () => {
  it('puts cancelled deliveries apart, keeping the order', () => {
    const s = splitSubscriptions([
      { id: 'a', status: 'ACTIVE' },
      { id: 'b', status: 'CANCELLED' },
      { id: 'c', status: 'PAUSED' },
    ]);
    expect(s.current.map((x) => x.id)).toEqual(['a', 'c']);
    expect(s.cancelled.map((x) => x.id)).toEqual(['b']);
  });
  it('copes with nothing loaded', () => {
    expect(splitSubscriptions(undefined)).toEqual({ current: [], cancelled: [] });
  });
});
