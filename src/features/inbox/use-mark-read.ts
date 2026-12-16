"use client";

import { inboxQuery, markInboxRead, markInboxReadAll } from "@/api/inbox/inbox.api";
import { useMutation, useQueryClient } from "@tanstack/react-query";

/** Mark alerts read: the list and the bell change at once, and go back if the save fails. */
export function useMarkRead() {
  const queryClient = useQueryClient();
  const key = inboxQuery.queryKey;

  async function show(matches: (id: string) => boolean) {
    await queryClient.cancelQueries({ queryKey: key });
    const previous = queryClient.getQueryData(key);
    queryClient.setQueryData(key, (current) => {
      if (!current) return current;
      const now = new Date().toISOString();
      const newly = current.items.filter((item) => !item.readAt && matches(item.id)).length;
      return {
        ...current,
        unreadCount: Math.max(0, current.unreadCount - newly),
        items: current.items.map((item) => (matches(item.id) ? { ...item, readAt: item.readAt ?? now } : item)),
      };
    });
    return { previous };
  }
  const undo = (context: Awaited<ReturnType<typeof show>> | undefined) => {
    if (context?.previous) queryClient.setQueryData(key, context.previous);
  };
  const refresh = () => void queryClient.invalidateQueries({ queryKey: key });

  const markOne = useMutation({
    mutationFn: (id: string) => markInboxRead(id),
    onMutate: (id) => show((itemId) => itemId === id),
    onError: (_error, _id, context) => undo(context),
    onSettled: refresh,
  });
  const markAll = useMutation({
    mutationFn: () => markInboxReadAll(),
    onMutate: () => show(() => true),
    onError: (_error, _input, context) => undo(context),
    onSettled: refresh,
  });
  return { markOne, markAll };
}
