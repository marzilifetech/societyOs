import { redirect } from 'next/navigation';

/**
 * Complaints are handled in the list, where each one opens in place to
 * change its status or assign it. This page loaded through the
 * residents-only GET /complaints/:id, so it never opened for an admin, sent
 * its assignee to a route that ignores it, and nothing linked here. An old
 * bookmark lands on the list instead of an error.
 */
export default function ComplaintDetailRedirect() {
  redirect('/complaints');
}
