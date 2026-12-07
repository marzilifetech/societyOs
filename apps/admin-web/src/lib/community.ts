/** The admin Community page: who wrote a post, its photos, and paging. */
import { flatLabel, personName } from '@/lib/display';

interface PostLike {
  isAnonymous: boolean;
  // GET /community/posts sends no author at all for an anonymous post.
  resident: {
    user: { name: string | null } | null;
    flat: { block: string; number: string } | null;
  } | null;
}

export function postAuthor(post: PostLike): { name: string; flat: string | null } {
  if (post.isAnonymous || !post.resident) return { name: 'Anonymous', flat: null };
  const flat = flatLabel(post.resident.flat);
  return { name: personName(post.resident, 'A resident'), flat: flat === '—' ? null : flat };
}

/** `photoUrls` is a JSON column: only its non-empty strings are photos. */
export function postPhotos(photoUrls: unknown): string[] {
  if (!Array.isArray(photoUrls)) return [];
  return photoUrls.filter((u): u is string => typeof u === 'string' && u.length > 0);
}

export function pageCount(total: number, pageSize: number): number {
  return Math.max(1, Math.ceil(total / pageSize));
}
