"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

type ShellState = {
  collapsed: boolean;
  setCollapsed: (collapsed: boolean) => void;
  toggle: () => void;
};

/** UI chrome only — not server state. Persist sidebar preference across reloads. */
export const useShellStore = create<ShellState>()(
  persist(
    (set, get) => ({
      collapsed: false,
      setCollapsed: (collapsed) => set({ collapsed }),
      toggle: () => set({ collapsed: !get().collapsed }),
    }),
    { name: "clinicturn-shell" },
  ),
);
