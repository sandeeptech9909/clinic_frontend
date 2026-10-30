"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { inboxQuery, markInboxRead } from "@/api/inbox/inbox.api";
import { queueQuery } from "@/api/queue/queue.api";
import { useClinicToday } from "@/lib/clinic-clock";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BellRing } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

function playWaitingChime() {
  try {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;
    const ctx = new AudioContextClass();
    const now = ctx.currentTime;
    const tone = (freq: number, start: number, duration: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.12, start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + duration);
    };
    tone(523.25, now, 0.22);
    tone(659.25, now + 0.14, 0.28);
  } catch {
    // A blocked sound must not stop the alert from showing.
  }
}

export function DoctorWaitingBanner() {
  const session = useQuery(sessionQuery);
  const doctor = session.data?.role === "doctor";
  const doctorId = doctor ? session.data?.doctorId ?? "" : "";
  const today = useClinicToday(session.data?.clinic?.timezone || "Asia/Kolkata");
  const inbox = useQuery({
    ...inboxQuery,
    enabled: doctor,
    refetchInterval: doctor ? 20_000 : false,
    refetchIntervalInBackground: false,
  });
  const queue = useQuery({
    ...queueQuery(doctorId, today),
    enabled: Boolean(doctorId),
  });
  const queryClient = useQueryClient();
  const seenWaiting = useRef<Set<string> | null>(null);
  const [liveNotice, setLiveNotice] = useState<string | null>(null);
  const unread = (inbox.data?.items ?? []).filter((item) => !item.readAt);
  const latest = unread[0];
  const message = liveNotice || (latest ? `${latest.title}. ${latest.body}` : null);

  useEffect(() => {
    if (!queue.data) return;
    const waiting = queue.data.waiting;
    const ids = new Set(waiting.map((card) => card.id));
    if (seenWaiting.current) {
      const fresh = waiting.filter((card) => !seenWaiting.current?.has(card.id));
      if (fresh.length > 0) {
        const first = fresh[0];
        setLiveNotice(
          fresh.length === 1
            ? `Patient waiting. Token ${first.tokenNo} · ${first.patientName} is waiting`
            : `Patient waiting. ${fresh.length} patients just joined the line`,
        );
        playWaitingChime();
      }
    }
    seenWaiting.current = ids;
  }, [queue.data]);

  const dismiss = useMutation({
    mutationFn: (id: string) => markInboxRead(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: inboxQuery.queryKey });
    },
  });

  if (!doctor || !message) return null;

  return (
    <div className="flex shrink-0 items-center justify-between gap-3 border-b border-primary/30 bg-primary/10 px-3 py-2 text-xs font-medium text-foreground sm:px-4">
      <div className="flex min-w-0 items-center gap-2">
        <BellRing className="size-4 shrink-0 animate-pulse text-primary" />
        <span className="truncate">
          <strong>{message}</strong>
          {unread.length > 1 ? ` · ${unread.length} alerts` : ""}
        </span>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <Link href="/app/doctor" className="rounded-lg bg-primary px-2.5 py-1 text-[11px] font-bold text-primary-foreground">
          Open desk
        </Link>
        <button
          type="button"
          className="rounded-lg px-2 py-1 text-[11px] font-semibold text-muted-foreground hover:bg-primary/10"
          onClick={() => {
            // Live queue chime is local-only — don't mark an unrelated inbox alert as read.
            if (liveNotice) {
              setLiveNotice(null);
              return;
            }
            if (latest) dismiss.mutate(latest.id);
          }}
        >
          Dismiss
        </button>
      </div>
    </div>
  );
}
