/**
 * "Posted by" on notices, in both apps. The backend records who posted a
 * notice since 024e5a1 (Notice.createdBy, name only); notices from before
 * that — and staff notices, which have no author — are from the society
 * office. What would make these fail: a blank, "undefined" or "null" where a
 * resident or guard expects a name.
 */
import { noticeAuthor } from '../notice-author';

it('is the poster’s name, trimmed', () => {
  expect(noticeAuthor({ createdBy: { name: ' Ravi Kumar ' } })).toBe('Ravi Kumar');
});

it.each([
  ['no author recorded (older notices, staff notices)', {}],
  ['an author with no name yet', { createdBy: { name: null } }],
  ['a blank name', { createdBy: { name: '   ' } }],
  ['the author was deleted', { createdBy: null }],
])('falls back to "Society office" for %s', (_case, input) => {
  expect(noticeAuthor(input as Parameters<typeof noticeAuthor>[0])).toBe('Society office');
});
