"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";

type ShellPreference = {
  collapsed: boolean;
};

export const shellKey = ["shell"] as const;

export function useShell() {
  const queryClient = useQueryClient();
  const shell = useQuery({
    queryKey: shellKey,
    queryFn: () => queryClient.getQueryData<ShellPreference>(shellKey) ?? { collapsed: false },
    staleTime: Infinity,
    gcTime: Infinity,
  });
  const collapsed = shell.data?.collapsed ?? false;

  const setCollapsed = useCallback(
    (next: boolean) => {
      queryClient.setQueryData<ShellPreference>(shellKey, { collapsed: next });
    },
    [queryClient],
  );

  return { collapsed, setCollapsed, toggle: () => setCollapsed(!collapsed) };
}
