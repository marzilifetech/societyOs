/**
 * Something filed anonymously (feedback, a complaint) leaves the server
 * without its author: no `resident`, no `residentId`. Hiding the name in the
 * screen is not enough — the response is what reaches the device.
 */
export function withoutAnonymousAuthor<T extends { isAnonymous: boolean; residentId: string }>(
  row: T,
) {
  if (!row.isAnonymous) return row;
  const {
    residentId: _residentId,
    resident: _resident,
    ...rest
  } = row as T & {
    resident?: unknown;
  };
  return { ...rest, resident: null };
}
