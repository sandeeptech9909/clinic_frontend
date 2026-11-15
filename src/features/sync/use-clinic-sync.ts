"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { QUERIES_BY_TOPIC, SYNC_TOPICS, syncQuery, type SyncVersions } from "@/api/sync/sync.api";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";

/**
 * Keeps the desk live without re-downloading lists: every few seconds it asks the API which parts
 * of the clinic changed (a handful of numbers), and refetches only the lists whose number moved,
 * whoever changed them: another desk, the doctor, a patient on WhatsApp, or the scheduler.
 */
export function useClinicSync() {
  const session = useQuery(sessionQuery);
  const inClinic = Boolean(session.data?.clinic);
  const sync = useQuery({ ...syncQuery, enabled: inClinic });
  const queryClient = useQueryClient();
  const last = useRef<SyncVersions | null>(null);

  useEffect(() => {
    const next = sync.data;
    if (!next) return;
    const previous = last.current;
    last.current = next;
    // The first answer is the baseline: the screen just loaded its lists.
    if (!previous) return;
    const changed = next.epoch !== previous.epoch ? [...SYNC_TOPICS] : SYNC_TOPICS.filter((topic) => next[topic] !== previous[topic]);
    if (changed.length === 0) return;
    const roots = new Set(changed.flatMap((topic) => QUERIES_BY_TOPIC[topic]));
    void queryClient.invalidateQueries({
      predicate: (query) => typeof query.queryKey[0] === "string" && roots.has(query.queryKey[0]),
    });
  }, [sync.data, queryClient]);
}
