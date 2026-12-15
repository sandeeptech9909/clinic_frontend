"use client";

import type { RxTemplate } from "@/api/rx/rx.api";
import type { PatientVitals, PrescriptionItem } from "@/api/queue/queue.api";
import { useState } from "react";
import { Maximize2 } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { sheetColors } from "./rx-color";
import { cn } from "@/lib/utils";

export type RxPresetLike = Pick<RxTemplate, "accentColor" | "name" | "diagnosis" | "advice" | "followUpDays" | "medicines" | "useCount">;

function doseLine(item: PrescriptionItem) {
  const directions = item.instruction || [item.pattern, item.timing?.replaceAll("_", " ")].filter(Boolean).join(" · ");
  const duration = item.duration || (item.days ? item.days + (item.days === 1 ? " day" : " days") : "");
  return [item.dosage, directions, duration].filter(Boolean).join(" · ");
}

export function RxPresetPreview({ rx, className }: { rx: RxPresetLike; className?: string }) {
  return (
    <div className={cn("space-y-3 text-left [overflow-wrap:anywhere]", className)}>
      <div>
        <p className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">Diagnosis</p>
        <p className="text-sm font-semibold">{rx.diagnosis || "None specified"}</p>
      </div>
      <div>
        <p className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">Medicines · {rx.medicines.length}</p>
        <ol className="mt-1 divide-y divide-border/70">
          {rx.medicines.map((item, index) => (
            <li key={index} className="flex gap-2 py-2 text-[13px]">
              <span className="grid size-5 shrink-0 place-items-center rounded-full bg-primary/10 text-xs font-semibold tabular-nums text-primary">{index + 1}</span>
              <div className="min-w-0">
                <p className="font-semibold">{item.medicineName}</p>
                <p className="mt-0.5 whitespace-pre-wrap text-foreground/80">{doseLine(item) || "No directions entered"}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
      <div>
        <p className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">Advice</p>
        <p className="whitespace-pre-wrap text-[13px]">{rx.advice || "None specified"}</p>
      </div>
      <p className="border-t border-border/60 pt-2 text-[13px] font-medium">
        {rx.followUpDays ? "Follow-up in " + rx.followUpDays + (rx.followUpDays === 1 ? " day" : " days") : "No follow-up set"}
      </p>
    </div>
  );
}

export function rxPresetSummary(rx: RxPresetLike) {
  const meds = rx.medicines.map((m) => m.medicineName).filter(Boolean);
  const parts = [
    rx.diagnosis,
    meds.length ? `${meds.length} medicine${meds.length === 1 ? "" : "s"}` : null,
    rx.followUpDays ? `FU ${rx.followUpDays}d` : null,
  ].filter(Boolean);
  return parts.join(" · ") || rx.advice || "Empty prescription";
}

function treatmentLine(item: PrescriptionItem) {
  const when = item.timing?.replaceAll("_", " ") || "";
  const instruction = item.instruction?.trim() || "";
  return [
    item.medicineName,
    item.dosage || "—",
    item.pattern || "—",
    [instruction, when && !instruction.toLowerCase().includes(when) ? when : ""].filter(Boolean).join(" · ") || "—",
    item.duration || (item.days ? item.days + (item.days === 1 ? " day" : " days") : "—"),
  ];
}

const columns = ["Medicine", "Dose", "Frequency", "Usage", "Duration"];

type SheetVisit = {
  caseId?: string;
  address?: string | null;
  phone?: string | null;
  birthDate?: string | null;
  guardian?: string | null;
  name: string;
  age?: number | null;
  gender?: string | null;
  date: string;
  token: number;
  vitals?: PatientVitals | null;
  complaints?: string;
  followUpOn?: string | null;
  number?: string;
};

function visitVitals(v: PatientVitals) {
  return [
    v.bpSystolic && ["BP", v.bpSystolic + "/" + (v.bpDiastolic ?? "—") + " mmHg"],
    v.pulse && ["Pulse", v.pulse + " bpm"],
    v.spo2 && ["SpO2", v.spo2 + "%"],
    v.temperatureF && ["Temp", v.temperatureF + "°F"],
    v.weightKg && ["Weight", v.weightKg + " kg"],
  ].filter((row): row is string[] => Array.isArray(row));
}

/** Only the active consultation supplies visit data. Templates stay patient-free. */
export function PrescriptionSheet({ rx, clinic, doctor, contact, credentials, visit }: {
  visit?: SheetVisit;
  rx: RxPresetLike; clinic?: string; doctor?: string; contact?: string; credentials?: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const vitals = visit?.vitals ? visitVitals(visit.vitals) : [];
  const initials = clinic?.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join("").toUpperCase();
  const label = "mb-1 text-[10px] font-semibold uppercase tracking-[0.07em] text-slate-500";
  const fields = [
    ["Case ID", visit?.caseId],
    ["Mobile", visit?.phone],
    ["Age", visit?.age != null ? visit.age + " years" : null],
    ["Sex", visit?.gender],
  ];
  const next = rx.followUpDays ? "In " + rx.followUpDays + (rx.followUpDays === 1 ? " day" : " days") : null;
  const paper = (
    <article data-rx-sheet style={sheetColors(rx.accentColor)} className="@container overflow-hidden rounded-lg border border-slate-200 bg-white text-left text-[13px] leading-[1.5] text-slate-800 shadow-[0_3px_14px_rgba(15,23,42,0.05)] [overflow-wrap:anywhere]">
      <div className="h-1.5 bg-[var(--rx-color)]" />
      <div className="p-4 @min-[450px]:p-5 @min-[650px]:p-8">
        <header className="flex flex-wrap items-start gap-x-3 gap-y-2">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-[var(--rx-color)] text-base font-bold text-[color:var(--rx-contrast)] @min-[500px]:size-12">{initials || "+"}</span>
          <div className="min-w-32 flex-1">
            <h3 className="text-[18px] font-bold leading-tight tracking-tight text-slate-900 @min-[550px]:text-xl">{doctor || "Consulting doctor"}</h3>
            <p className="mt-1 font-semibold text-[color:var(--rx-ink)]">{clinic || "Clinic"}</p>
            {credentials && <p className="mt-0.5 text-xs text-slate-600">{credentials}</p>}
          </div>
          <div className="flex w-full items-center justify-between gap-2 border-t border-slate-100 pt-2 @min-[420px]:block @min-[420px]:w-auto @min-[420px]:border-0 @min-[420px]:pt-0 @min-[420px]:text-right">
            <p className="text-[11px] font-bold uppercase tracking-widest text-[color:var(--rx-ink)]">Prescription</p>
            <p className="font-semibold tabular-nums">{visit?.date || "Sample only"}</p>
            {visit?.number && <p className="text-[11px] tabular-nums text-slate-500">{visit.number}</p>}
          </div>
        </header>
        {contact && <p className="mt-2 text-[11.5px] text-slate-500">{contact}</p>}

        <section className="mt-4 rounded-lg bg-[var(--rx-tint)] px-3 py-3 @min-[480px]:px-4">
          <div className="flex items-center justify-between gap-3 border-b border-slate-900/10 pb-2.5">
            <div className="min-w-0">
              <p className={label}>Patient name</p>
              <p className="text-[15px] font-bold leading-snug text-slate-900">{visit?.name || "Sample patient"}</p>
            </div>
            {visit && <span className="shrink-0 rounded-md border border-slate-900/10 bg-white px-2 py-1 text-xs font-semibold tabular-nums">Token #{visit.token}</span>}
          </div>
          <dl className="mt-2.5 grid grid-cols-2 gap-3 @min-[420px]:grid-cols-[1.2fr_1.15fr_1fr_0.8fr]">
            {fields.map(([key, value]) => <div key={key}>
              <dt className={label}>{key}</dt>
              <dd className={cn("font-semibold tabular-nums", key === "Case ID" && "select-all text-[color:var(--rx-ink)]", key === "Sex" && "capitalize")}>{value || "—"}</dd>
            </div>)}
            {visit?.birthDate && <div className="col-span-2"><dt className={label}>Date of birth</dt><dd>{visit.birthDate}</dd></div>}
            {visit?.guardian && <div className="col-span-2"><dt className={label}>Guardian</dt><dd>{visit.guardian}</dd></div>}
            {visit?.address && <div className="col-span-full"><dt className={label}>Patient address</dt><dd className="whitespace-pre-wrap">{visit.address}</dd></div>}
          </dl>
        </section>
        {vitals.length > 0 && <dl className="mt-3 flex flex-wrap gap-2">
          {vitals.map(([key,value]) => <div key={key} className="flex gap-1.5 rounded-md border border-slate-200 px-2 py-1 text-xs">
            <dt className="text-slate-500">{key}</dt><dd className="font-semibold">{value}</dd>
          </div>)}
        </dl>}
        <dl className="my-4 space-y-2">
          {[["Chief complaints", visit?.complaints], ["Diagnosis", rx.diagnosis || "—"]].map(([key,value]) => value && (
            <div key={key} className="grid gap-0.5 @min-[420px]:grid-cols-[8.5rem_minmax(0,1fr)] @min-[420px]:gap-3">
              <dt className="font-medium text-slate-500">{key}</dt>
              <dd className={cn("whitespace-pre-wrap", key === "Diagnosis" && "font-semibold")}>{value}</dd>
            </div>
          ))}
        </dl>

        <h4 className="mb-2.5 flex items-center gap-2.5 text-base font-bold tracking-tight">
          <span className="font-serif text-[27px] leading-none text-[color:var(--rx-ink)]">℞</span>
          Treatment plan
          <span className="text-xs font-medium tabular-nums text-slate-500">({rx.medicines.length})</span>
        </h4>
        <div className="overflow-hidden rounded-lg border border-slate-200">
          <table className="hidden w-full table-fixed border-collapse text-xs @min-[460px]:table @min-[650px]:text-[13px]">
            <colgroup>{["26%", "15%", "17%", "25%", "17%"].map((width,i) => <col key={i} style={{width}} />)}</colgroup>
            <thead className="bg-[var(--rx-color)] text-[color:var(--rx-contrast)]">
              <tr>{columns.map(key => <th key={key} className="px-1.5 py-2.5 text-left text-[11px] font-semibold first:pl-3 @min-[590px]:text-xs">{key}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {rx.medicines.map((item, i) => (
                <tr key={i} className="align-top even:bg-slate-50">
                  {treatmentLine(item).map((value, j) => (
                    <td key={j} className="whitespace-pre-wrap px-1.5 py-3 tabular-nums first:pl-3 first:font-bold">{value}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <div className="divide-y divide-slate-200 @min-[460px]:hidden">
            {rx.medicines.map((item, i) => (
              <div key={i} className="p-3 even:bg-slate-50">
                <p className="flex items-start gap-2 font-bold">
                  <span className="grid size-5 shrink-0 place-items-center rounded bg-[var(--rx-color)] text-xs text-[color:var(--rx-contrast)]">{i + 1}</span>
                  <span>{item.medicineName}</span>
                </p>
                <dl className="mt-3 grid grid-cols-2 gap-3">
                  {[1, 2, 4, 3].map(j => <div key={j}>
                    <dt className={label}>{columns[j]}</dt><dd className="whitespace-pre-wrap">{treatmentLine(item)[j]}</dd>
                  </div>)}
                </dl>
              </div>
            ))}
          </div>
          {!rx.medicines.length && <p className="bg-slate-50 px-3 py-5 text-center text-slate-500">No medicines added</p>}
        </div>
        {rx.advice && <section className="mt-5">
          <h4 className="mb-2 text-[15px] font-bold tracking-tight">Advice &amp; recommendations</h4>
          <p className="whitespace-pre-wrap border-l-[3px] border-[var(--rx-color)] pl-3 leading-relaxed">{rx.advice}</p>
        </section>}
        <footer className="mt-6 flex flex-wrap items-end justify-between gap-4 border-t border-slate-200 pt-4">
          <div className="min-w-28 rounded-md bg-[var(--rx-tint)] px-3 py-2">
            <p className={label}>Next follow-up</p>
            <p className="font-semibold text-[color:var(--rx-ink)]">{visit?.followUpOn || next || "Not scheduled"}</p>
            {visit?.followUpOn && next && <p className="text-xs text-slate-600">{next}</p>}
          </div>
          <div className="min-w-32 max-w-full pt-5 text-center">
            <p className="border-t border-slate-400 pt-1 font-semibold">{doctor}</p>
            <p className="text-[11px] text-slate-500">Doctor’s signature</p>
          </div>
        </footer>

      </div>
    </article>
  );
  return <>
    <button type="button" className="mb-2 ml-auto flex items-center gap-2 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50" onClick={() => setExpanded(true)}>
      <Maximize2 className="size-3.5" /> View full prescription
    </button>
    {paper}
    {expanded && <Modal open size="lg" title="Full prescription" onClose={() => setExpanded(false)}>
      <div className="pb-4">{paper}</div>
    </Modal>}
  </>;
}
