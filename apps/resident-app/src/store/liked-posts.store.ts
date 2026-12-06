import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

/** Enough for months of a society's feed; the oldest are dropped first. */
const MAX_REMEMBERED = 500;

interface LikedPostsState {
  likedIds: string[];
  markLiked: (id: string) => void;
  unmarkLiked: (id: string) => void;
}

/**
 * Community posts this phone has liked. The server keeps only a count (no
 * per-person likes until the schema has a table for them), so every tap used
 * to add another like. Remembering them here lets a like count once, from
 * this phone.
 */
export const useLikedPostsStore = create<LikedPostsState>()(
  persist(
    (set) => ({
      likedIds: [],
      markLiked: (id) =>
        set((s) =>
          s.likedIds.includes(id) ? s : { likedIds: [...s.likedIds, id].slice(-MAX_REMEMBERED) },
        ),
      unmarkLiked: (id) => set((s) => ({ likedIds: s.likedIds.filter((x) => x !== id) })),
    }),
    { name: 'community-liked-posts', storage: createJSONStorage(() => AsyncStorage) },
  ),
);
