"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { exportPatientData, patientAccessLogQuery, type PatientAccessLog } from "@/api/patients/patients.api";
import { Button } from "@/components/ui/button";
import { formatClinicDateTime } from "@/lib/dates";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, Download, ShieldCheck } from "lucide-react";
import { useState } from "react";

const ACTION_LABEL: Record<string, string> = {
  view_patient: "Opened the record",
  reveal_phone: "Unmasked the phone number",
  export_patient: "Downloaded the patient's data",
  delete_patient: "Deleted the patient",
};

const CONSENT_LABEL: Record<PatientAccessLog["consent"][number]["event"], string> = {
  given: "Consent given",
  messages_withdrawn: "Stopped WhatsApp reminders (STOP)",
  messages_restored: "Turned WhatsApp reminders back on (START)",
};

function download(name: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

/**
 * DPDP tools on a patient's profile, for the owner only: a full data copy when the patient asks
 * for one, and the record's consent and access history.
 */
export function PatientPrivacyPanel({ patientId, patientName }: { patientId: string; patientName: string }) {
  const session = useQuery(sessionQuery);
  const isOwner = session.data?.role === "owner";
  const timezone = session.data?.clinic?.timezone || "Asia/Kolkata";
  const [open, setOpen] = useState(false);
  const queryClient = useQueryClient();
  const log = useQuery(patientAccessLogQuery(patientId, isOwner && open));
  const exportData = useMutation({
    mutationFn: () => exportPatientData(patientId),
    onSuccess: async (data) => {
      const safe = patientName.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "") || "patient";
      download(`${safe}-data-${new Date().toISOString().slice(0, 10)}.json`, data);
      await queryClient.invalidateQueries({ queryKey: ["patient-access-log", patientId] });
    },
  });

  if (!isOwner) return null;

  return (
    <section className="rounded-2xl border border-border/80 bg-muted/10 p-3.5" aria-labelledby="privacy-heading">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-2.5">
          <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
            <ShieldCheck className="size-4" />
          </span>
          <div>
            <p id="privacy-heading" className="text-sm font-semibold text-foreground">Privacy & consent</p>
            <p className="text-xs text-muted-foreground">
              Give the patient a copy of their data, and see who opened this record.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            className="h-9 gap-1.5 text-xs font-semibold"
            loading={exportData.isPending}
            onClick={() => exportData.mutate()}
          >
            <Download className="size-3.5" />
            Download data
          </Button>
          <Button
            type="button"
            variant="ghost"
            className="h-9 gap-1.5 text-xs font-semibold"
            aria-expanded={open}
            onClick={() => setOpen((value) => !value)}
          >
            Access log
            <ChevronDown className={`size-3.5 transition-transform ${open ? "rotate-180" : ""}`} />
          </Button>
        </div>
      </div>
      {exportData.isError ? (
        <p className="mt-2 text-xs text-destructive" role="alert">The data could not be downloaded. Try again.</p>
      ) : null}

      {open ? (
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <LogList
            title="Consent"
            loading={log.isPending}
            empty="No consent record yet."
            rows={(log.data?.consent ?? []).map((row) => ({
              label: CONSENT_LABEL[row.event],
              meta: `${row.by} · ${row.channel}${row.version ? ` · v${row.version}` : ""}`,
              at: formatClinicDateTime(row.at, timezone),
            }))}
          />
          <LogList
            title="Who opened this record"
            loading={log.isPending}
            empty="Nobody has opened this record yet."
            rows={(log.data?.access ?? []).map((row) => ({
              label: ACTION_LABEL[row.action] ?? row.action.replaceAll("_", " "),
              meta: row.by,
              at: formatClinicDateTime(row.at, timezone),
            }))}
          />
        </div>
      ) : null}
    </section>
  );
}

function LogList({
  title,
  rows,
  loading,
  empty,
}: {
  title: string;
  rows: Array<{ label: string; meta: string; at: string }>;
  loading: boolean;
  empty: string;
}) {
  return (
    <div className="rounded-xl border border-border/70 bg-card p-3">
      <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">{title}</p>
      {loading ? (
        <p className="mt-2 text-xs text-muted-foreground">Loading…</p>
      ) : rows.length === 0 ? (
        <p className="mt-2 text-xs text-muted-foreground">{empty}</p>
      ) : (
        <ol className="mt-2 max-h-56 space-y-2 overflow-y-auto pr-1">
          {rows.map((row, index) => (
            <li key={`${row.at}-${index}`} className="text-xs">
              <p className="font-medium text-foreground">{row.label}</p>
              <p className="text-muted-foreground">
                {row.meta} · <time>{row.at}</time>
              </p>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
