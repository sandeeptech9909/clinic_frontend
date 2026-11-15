"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

type DutyPromptState = {
  /** The clinic day each doctor login was last asked to go on duty, so it is asked once a day. */
  askedOn: Record<string, string>;
  markAsked: (staffId: string, date: string) => void;
};

/** Per-device memory for the daily "go on duty?" question. Duty itself lives on the server. */
export const useDutyPromptStore = create<DutyPromptState>()(
  persist(
    (set) => ({
      askedOn: {},
      markAsked: (staffId, date) => set((state) => ({ askedOn: { ...state.askedOn, [staffId]: date } })),
    }),
    { name: "clinicturn-duty-prompt" },
  ),
);
