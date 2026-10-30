"use client";

import { create } from "zustand";

export type DeskSelection = {
  doctorId: string;
  date: string;
};

type DeskState = DeskSelection & {
  setDesk: (patch: Partial<DeskSelection>) => void;
  resetDate: (date: string) => void;
};

/** Cross-route desk selection (doctor + visit day). Server queue data stays in TanStack Query. */
export const useDeskStore = create<DeskState>((set) => ({
  doctorId: "",
  date: "",
  setDesk: (patch) => set((current) => ({ ...current, ...patch })),
  resetDate: (date) => set({ date }),
}));
