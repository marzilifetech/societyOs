/** The author fields the API returns with each notice (name only). */
export type NoticeAuthorFields = { createdBy?: { name: string | null } | null };

/**
 * Who posted a notice, for "Posted by …". Notices from before the backend
 * recorded the author (and any whose author has no name yet) are from the
 * society office — never a blank or "undefined".
 */
export function noticeAuthor(notice: NoticeAuthorFields): string {
  const name = notice.createdBy?.name?.trim();
  return name || 'Society office';
}
