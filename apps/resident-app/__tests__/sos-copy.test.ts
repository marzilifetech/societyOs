/**
 * What the SOS screen says in each phase, kept out of the screen so it can be
 * pinned here.
 *
 * What would make these fail: the countdown line not counting (or saying
 * "1 seconds"), a phase showing another phase's heading, an alert's length or
 * response time shown in a format that misreads ("00:42" next to "00 min 12
 * sec"), a response time invented for an alert nobody acknowledged, the
 * location claiming "Locating…" after the alert went out, or the cancel note
 * sent with stray spaces or a dangling separator.
 */
import { cancelNote, durationLabel, locationLabel, sosHeading } from '../src/utils/sos';

describe('sosHeading', () => {
  it('asks before anything is sent', () => {
    expect(sosHeading('form', 5)).toEqual({
      title: 'Emergency alert',
      subtitle: 'Send an instant alert to security and nearby responders.',
    });
  });

  it('counts down while it can still be cancelled', () => {
    expect(sosHeading('sending', 3).subtitle).toBe(
      'Sending in 3 seconds. Cancel if this is a mistake.',
    );
    expect(sosHeading('sending', 1).subtitle).toBe(
      'Sending in 1 second. Cancel if this is a mistake.',
    );
  });

  it('says who has been told, then that help is coming once someone answers', () => {
    expect(sosHeading('active', 0)).toEqual({
      title: 'Alert sent',
      subtitle: 'Security and responders have your alert. Stay where you are if you can.',
    });
    expect(sosHeading('active', 0, true).subtitle).toBe(
      'Security has seen your alert. Help is on the way.',
    );
  });

  it('closes with the outcome', () => {
    expect(sosHeading('resolved', 0).title).toBe('Emergency resolved');
    expect(sosHeading('cancelled', 0)).toEqual({
      title: 'Alert cancelled',
      subtitle: 'Responders have been told it was a false alarm.',
    });
  });
});

describe('durationLabel', () => {
  it.each([
    [undefined, null],
    [0, '0 sec'],
    [42_400, '42 sec'],
    [60_000, '1 min'],
    [65_000, '1 min 5 sec'],
    [-3_000, '0 sec'],
  ])('%p ms reads %p', (ms, label) => expect(durationLabel(ms)).toBe(label));
});

describe('locationLabel', () => {
  it('shows the fix when there is one', () => {
    expect(locationLabel({ lat: 12.97159, lng: 77.59456 }, 'active')).toBe(
      '12.9716° N, 77.5946° E',
    );
  });

  it('says what is happening when there is none', () => {
    expect(locationLabel(null, 'form')).toBeNull();
    expect(locationLabel(null, 'sending')).toBe('Finding your location…');
    expect(locationLabel(null, 'active')).toBe('Not available');
  });
});

describe('cancelNote', () => {
  it('joins the reason and the comment', () => {
    expect(cancelNote('Help already here', '  Neighbour came  ')).toBe(
      'Help already here — Neighbour came',
    );
  });

  it('sends whichever one was given, or nothing', () => {
    expect(cancelNote('Accidental press', '   ')).toBe('Accidental press');
    expect(cancelNote(null, 'Wrong button')).toBe('Wrong button');
    expect(cancelNote(null, '  ')).toBe('');
  });
});
