import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';

interface AccessibilityState {
  seniorMode: boolean;
  /** Home has asked whether to turn senior mode on, and had an answer. */
  seniorPromptAnswered: boolean;
  /** The saved settings have loaded from storage. Not itself saved. */
  hydrated: boolean;
  toggleSeniorMode: () => void;
  setSeniorMode: (val: boolean) => void;
  /** Home's one-time question: answered, and senior mode on if `turnOn`. */
  answerSeniorPrompt: (turnOn: boolean) => void;
}

export const useAccessibilityStore = create<AccessibilityState>()(
  persist(
    (set) => ({
      // Default OFF: the 2026 redesign baseline matches the Figma (default
      // scale). Senior Mode (larger/higher-contrast tokens) remains an opt-in
      // toggle in Settings → Accessibility for elders who want a bigger UI.
      seniorMode: false,
      seniorPromptAnswered: false,
      hydrated: false,
      toggleSeniorMode: () => set((s) => ({ seniorMode: !s.seniorMode })),
      setSeniorMode: (val) => set({ seniorMode: val }),
      answerSeniorPrompt: (turnOn) =>
        set((s) => ({ seniorPromptAnswered: true, seniorMode: turnOn || s.seniorMode })),
    }),
    {
      name: 'accessibility-prefs',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({
        seniorMode: s.seniorMode,
        seniorPromptAnswered: s.seniorPromptAnswered,
      }),
      // Until this runs, `seniorMode` and the answer are the defaults, not
      // what was saved: anything that asks or decides on them waits for it.
      onRehydrateStorage: () => () => useAccessibilityStore.setState({ hydrated: true }),
    },
  ),
);
