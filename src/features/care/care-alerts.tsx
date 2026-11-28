"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { careAlertsQuery } from "@/api/care/care.api";
import { canUse } from "@/lib/permissions";
import { PanelHead } from "@/components/ui/panel-kit";
import { useCareTools } from "@/lib/care-tools";
import { useQuery } from "@tanstack/react-query";
import { Activity } from "lucide-react";
import Link from "next/link";

/** Worrying home readings from the last week, so the doctor can call the patient. */
export function CareAlerts() {
  const tools = useCareTools();
  const session = useQuery(sessionQuery);
  // Home readings are patient records: only for logins allowed to open patients.
  const alerts = useQuery({ ...careAlertsQuery, enabled: tools.has("readings") && canUse(session.data, "patients") });
  const rows = alerts.data?.readings ?? [];
  if (!tools.has("readings") || rows.length === 0) return null;
  return (
    <section className="rounded-2xl border border-destructive/30 bg-card p-4 shadow-card sm:p-5">
      <PanelHead icon={Activity} title="Home readings to check" hint={`${rows.length} outside the usual range in the last 7 days`} />
      <ul className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {rows.slice(0, 6).map((row) => (
          <li key={row.id}>
            <Link href={`/app/patients?patient=${row.patientId}`} className="flex items-center gap-3 rounded-xl border border-border/70 p-3 hover:border-destructive/40">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{row.patientName}</span>
                <span className="block text-xs text-muted-foreground">
                  {new Date(row.at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" })} · {row.source === "whatsapp" ? "WhatsApp" : "Desk"}
                </span>
              </span>
              <span className="shrink-0 rounded-full bg-destructive/10 px-2 py-1 text-xs font-bold text-destructive">{row.text}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
