"use client";

import { useEffect, useState } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";

export type SetupMark = "qr" | "walkin" | "hidden";

type OnboardingState = {
  /** Staff ids that finished or skipped the tour on this device. */
  tourDone: Record<string, true>;
  /** Optional checklist steps the owner ticked by opening them, per staff id. */
  marks: Record<string, Partial<Record<SetupMark, true>>>;
  /** Setup just finished: start the tour as soon as the desk draws (this tab only, not saved). */
  startTourOnOpen: boolean;
  markTourDone: (staffId: string) => void;
  mark: (staffId: string, key: SetupMark) => void;
  setStartTourOnOpen: (value: boolean) => void;
};

/** Before this store, each flag had its own localStorage key. Read them once so nobody sees the tour twice. */
function legacyFlag(key: string) {
  try {
    return window.localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

export const useOnboardingStore = create<OnboardingState>()(
  persist(
    (set) => ({
      tourDone: {},
      marks: {},
      startTourOnOpen: false,
      markTourDone: (staffId) => set((state) => ({ tourDone: { ...state.tourDone, [staffId]: true } })),
      mark: (staffId, key) =>
        set((state) => ({ marks: { ...state.marks, [staffId]: { ...state.marks[staffId], [key]: true } } })),
      setStartTourOnOpen: (value) => set({ startTourOnOpen: value }),
    }),
    {
      name: "clinicturn-onboarding",
      partialize: (state) => ({ tourDone: state.tourDone, marks: state.marks }),
    },
  ),
);

export function isTourDone(state: OnboardingState, staffId: string) {
  return Boolean(state.tourDone[staffId]) || legacyFlag(`ct-tour-done-${staffId}`);
}

export function isMarked(state: OnboardingState, staffId: string, key: SetupMark) {
  return Boolean(state.marks[staffId]?.[key]) || legacyFlag(`ct-setup-${key}-${staffId}`);
}

/**
 * True once the saved flags are read from this device. Until then the server and the first client
 * render agree (nothing shown), so there is no hydration mismatch.
 */
export function useOnboardingHydrated() {
  // On the server there is no storage, and no persist API to ask: render as "not yet read".
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    const persistApi = useOnboardingStore.persist;
    if (!persistApi || persistApi.hasHydrated()) {
      setHydrated(true);
      return;
    }
    return persistApi.onFinishHydration(() => setHydrated(true));
  }, []);
  return hydrated;
}
