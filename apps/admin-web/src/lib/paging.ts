/**
 * Paging for lists whose totals the client never sees: the API sends
 * `{ data, meta: { totalPages } }` and the envelope unwrap keeps only `data`.
 * A full page is the only sign there may be another.
 */
export function hasNextPage(rowsOnPage: number, pageSize: number): boolean {
  return rowsOnPage > 0 && rowsOnPage >= pageSize;
}
