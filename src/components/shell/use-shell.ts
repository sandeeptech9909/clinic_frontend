"use client";

import { useShellStore } from "@/stores/shell-store";

export function useShell() {
  const collapsed = useShellStore((s) => s.collapsed);
  const setCollapsed = useShellStore((s) => s.setCollapsed);
  const toggle = useShellStore((s) => s.toggle);
  return { collapsed, setCollapsed, toggle };
}
