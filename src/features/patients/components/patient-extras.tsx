"use client";

import { ApiError } from "@/api/client";
import { careApi, careKey, patientCareQuery, type Claim, type PatientCare } from "@/api/care/care.api";
import { useRevealedPhone } from "@/api/patients/phone";
import { Button } from "@/components/ui/button";
import { Input, labelClass } from "@/components/ui/field";
import { EmptyNote } from "@/components/ui/panel-kit";
import { toast } from "@/components/ui/toaster";
import { useCareTools } from "@/lib/care-tools";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, ExternalLink, FileCheck2, IdCard, Mic, MicOff, Pencil, Plus, ShieldCheck, Video } from "lucide-react";
import { useEffect, useRef, useState } from "react";

const rupees = (value: number) => `₹${value.toLocaleString("en-IN")}`;
const dateLabel = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const errorText = (error: unknown) => (error instanceof ApiError ? error.message : "Could not save. Try again.");

function useCareSave(patientId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (run: () => Promise<PatientCare>) => run(),
    onSuccess: (data) => queryClient.setQueryData(careKey(patientId), data),
    onError: (error) => toast.error(errorText(error)),
  });
}

// --- ABHA --------------------------------------------------------------------------------------

/** The patient's ABHA (Ayushman Bharat Health Account) number and address; printed on the Rx. */
export function AbhaCard({ patientId }: { patientId: string }) {
  const care = useQuery(patientCareQuery(patientId));
  const save = useCareSave(patientId);
  const [editing, setEditing] = useState(false);
  const [number, setNumber] = useState("");
  const [address, setAddress] = useState("");
  const abha = care.data?.abha ?? null;
  if (!care.data) return null;
  if (editing) {
    return (
      <form
        className="grid gap-2 rounded-2xl border border-primary/25 bg-primary/[0.03] p-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
        onSubmit={(event) => {
          event.preventDefault();
          save.mutate(() => careApi.setAbha(patientId, { number: number || null, address: address || null }), { onSuccess: () => setEditing(false) });
        }}
      >
        <label className={labelClass}>
          ABHA number (14 digits)
          <Input inputMode="numeric" value={number} onChange={(event) => setNumber(event.target.value)} placeholder="12-3456-7890-1234" />
        </label>
        <label className={labelClass}>
          ABHA address
          <Input value={address} onChange={(event) => setAddress(event.target.value)} placeholder="name@abdm" />
        </label>
        <div className="flex gap-2">
          <Button type="button" variant="outline" className="h-10 rounded-xl" onClick={() => setEditing(false)}>
            Cancel
          </Button>
          <Button type="submit" className="h-10 rounded-xl" disabled={save.isPending}>
            Save
          </Button>
        </div>
      </form>
    );
  }
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-border/70 bg-card px-3 py-2.5">
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#ff9933]/12 text-[#c76d12]">
        <IdCard className="size-[18px]" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-semibold text-muted-foreground">ABHA · Ayushman Bharat Health Account</p>
        <p className="truncate text-sm font-semibold tabular-nums">{abha ? [abha.number, abha.address].filter(Boolean).join(" · ") : "Not added"}</p>
      </div>
      <button
        type="button"
        onClick={() => {
          setNumber(abha?.number ?? "");
          setAddress(abha?.address ?? "");
          setEditing(true);
        }}
        className="inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-semibold text-primary hover:bg-primary/5"
      >
        {abha ? <Pencil className="size-3.5" /> : <Plus className="size-3.5" />}
        {abha ? "Edit" : "Add"}
      </button>
    </div>
  );
}

// --- Insurance and claims ----------------------------------------------------------------------

const CLAIM_STYLE: Record<Claim["status"], string> = {
  draft: "bg-muted text-muted-foreground",
  submitted: "bg-info/10 text-info",
  query: "bg-warning/15 text-warning",
  approved: "bg-success/10 text-success",
  rejected: "bg-destructive/10 text-destructive",
  paid: "bg-success/15 text-success",
};

export function InsurancePanel({ patientId, care }: { patientId: string; care: PatientCare }) {
  const save = useCareSave(patientId);
  const insurance = care.insurance;
  const [editing, setEditing] = useState(!insurance);
  const [form, setForm] = useState({
    insurer: insurance?.insurer ?? "",
    policyNo: insurance?.policyNo ?? "",
    tpa: insurance?.tpa ?? "",
    validTill: insurance?.validTill ?? "",
    sumInsured: insurance?.sumInsured ? String(insurance.sumInsured) : "",
    cashless: insurance?.cashless ?? true,
  });
  const [claim, setClaim] = useState({ amount: "", claimNo: "" });

  if (editing) {
    return (
      <form
        className="grid gap-3 sm:grid-cols-2"
        onSubmit={(event) => {
          event.preventDefault();
          save.mutate(
            () =>
              careApi.setInsurance(patientId, {
                insurer: form.insurer,
                policyNo: form.policyNo,
                tpa: form.tpa || null,
                validTill: form.validTill || null,
                sumInsured: Number(form.sumInsured) || null,
                cashless: form.cashless,
                note: null,
              }),
            { onSuccess: () => setEditing(false) },
          );
        }}
      >
        <label className={labelClass}>
          Insurer
          <Input value={form.insurer} onChange={(event) => setForm({ ...form, insurer: event.target.value })} placeholder="Star Health, HDFC Ergo, PM-JAY…" required />
        </label>
        <label className={labelClass}>
          Policy / card number
          <Input value={form.policyNo} onChange={(event) => setForm({ ...form, policyNo: event.target.value })} required />
        </label>
        <label className={labelClass}>
          TPA
          <Input value={form.tpa} onChange={(event) => setForm({ ...form, tpa: event.target.value })} placeholder="MediAssist, Paramount…" />
        </label>
        <label className={labelClass}>
          Valid till
          <Input type="date" value={form.validTill} onChange={(event) => setForm({ ...form, validTill: event.target.value })} />
        </label>
        <label className={labelClass}>
          Sum insured ₹
          <Input inputMode="numeric" value={form.sumInsured} onChange={(event) => setForm({ ...form, sumInsured: event.target.value.replace(/\D/g, "") })} />
        </label>
        <label className="flex items-center gap-2 self-end pb-2.5 text-sm">
          <input type="checkbox" checked={form.cashless} onChange={(event) => setForm({ ...form, cashless: event.target.checked })} className="size-4 accent-[var(--primary)]" />
          Cashless at this clinic
        </label>
        <div className="flex justify-end gap-2 sm:col-span-2">
          {insurance ? (
            <Button type="button" variant="outline" className="rounded-xl" onClick={() => setEditing(false)}>
              Cancel
            </Button>
          ) : null}
          <Button type="submit" className="rounded-xl" disabled={save.isPending}>
            Save insurance
          </Button>
        </div>
      </form>
    );
  }

  return (
    <div className="space-y-4">
      {insurance ? (
        <div className={cn("rounded-2xl border p-4", insurance.expired ? "border-destructive/30 bg-destructive/[0.03]" : "border-border/70")}>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex items-center gap-3">
              <span className="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary">
                <ShieldCheck className="size-5" />
              </span>
              <div>
                <p className="text-sm font-semibold">{insurance.insurer}</p>
                <p className="text-xs text-muted-foreground tabular-nums">
                  {insurance.policyNo}
                  {insurance.tpa ? ` · TPA ${insurance.tpa}` : ""}
                </p>
              </div>
            </div>
            <Button type="button" size="sm" variant="ghost" className="rounded-xl" onClick={() => setEditing(true)}>
              <Pencil className="size-3.5" />
              Edit
            </Button>
          </div>
          <div className="mt-3 flex flex-wrap gap-2 text-[11px] font-semibold">
            {insurance.cashless ? <span className="rounded-full bg-success/10 px-2 py-0.5 text-success">Cashless</span> : <span className="rounded-full bg-muted px-2 py-0.5 text-muted-foreground">Reimbursement</span>}
            {insurance.validTill ? (
              <span className={cn("rounded-full px-2 py-0.5", insurance.expired ? "bg-destructive/10 text-destructive" : "bg-muted text-muted-foreground")}>
                {insurance.expired ? "Expired" : "Valid till"} {dateLabel(insurance.validTill)}
              </span>
            ) : null}
            {insurance.sumInsured ? <span className="rounded-full bg-muted px-2 py-0.5 text-muted-foreground">Sum insured {rupees(insurance.sumInsured)}</span> : null}
          </div>
        </div>
      ) : null}

      <div>
        <p className="mb-2 text-sm font-semibold">Claims</p>
        {care.claims.length === 0 ? <EmptyNote icon={FileCheck2} title="No claims yet" hint="Add a claim when you send the bills to the insurer or TPA." /> : null}
        <ul className="space-y-2">
          {care.claims.map((row) => (
            <li key={row.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-border/70 px-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold tabular-nums">
                  {rupees(row.amount)}
                  {row.approved != null ? <span className="ml-1.5 text-xs font-medium text-success">approved {rupees(row.approved)}</span> : null}
                </p>
                <p className="text-xs text-muted-foreground">
                  {dateLabel(row.date)}
                  {row.claimNo ? ` · ${row.claimNo}` : ""}
                </p>
              </div>
              <select
                aria-label="Claim status"
                value={row.status}
                onChange={(event) => {
                  const status = event.target.value as Claim["status"];
                  const approved = status === "approved" || status === "paid" ? Number(window.prompt("Amount approved ₹", String(row.approved ?? row.amount)) ?? "") || row.amount : undefined;
                  save.mutate(() => careApi.updateClaim(patientId, row.id, { status, ...(approved !== undefined ? { approved } : {}) }));
                }}
                className={cn("h-8 rounded-lg border-0 px-2 text-xs font-semibold capitalize", CLAIM_STYLE[row.status])}
              >
                {(["draft", "submitted", "query", "approved", "rejected", "paid"] as const).map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </select>
            </li>
          ))}
        </ul>
        {insurance ? (
          <form
            className="mt-3 flex flex-wrap items-end gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              save.mutate(() => careApi.addClaim(patientId, { date: care.today, amount: Number(claim.amount), claimNo: claim.claimNo || null }), {
                onSuccess: () => setClaim({ amount: "", claimNo: "" }),
              });
            }}
          >
            <label className={cn(labelClass, "w-36")}>
              Claim amount ₹
              <Input inputMode="numeric" value={claim.amount} onChange={(event) => setClaim({ ...claim, amount: event.target.value.replace(/\D/g, "") })} />
            </label>
            <label className={cn(labelClass, "w-40")}>
              Claim number
              <Input value={claim.claimNo} onChange={(event) => setClaim({ ...claim, claimNo: event.target.value })} />
            </label>
            <Button type="submit" className="h-10 rounded-xl" disabled={!claim.amount || save.isPending}>
              <Plus className="size-4" />
              Add claim
            </Button>
          </form>
        ) : null}
      </div>
    </div>
  );
}

// --- Video consult -----------------------------------------------------------------------------

/**
 * Opens the visit's video room (Jitsi Meet, free, no app) and lets the desk send the same link to
 * the patient from their own WhatsApp. Shown only when the clinic uses video consults.
 */
export function VideoCallButton({ appointmentId, patientId, patientName, compact = false }: { appointmentId: string; patientId: string; patientName: string; compact?: boolean }) {
  const tools = useCareTools();
  const revealed = useRevealedPhone(patientId);
  const [url, setUrl] = useState<string | null>(null);
  const start = useMutation({
    mutationFn: () => careApi.videoLink(appointmentId),
    onSuccess: (result) => {
      setUrl(result.url);
      window.open(result.url, "_blank", "noopener,noreferrer");
    },
    onError: (error) => toast.error(errorText(error)),
  });
  if (!tools.has("teleconsult")) return null;
  const message = (link: string) => `Namaste ${patientName}, please join your video consultation here: ${link}`;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <Button type="button" size="sm" variant="outline" className="gap-1.5 rounded-xl" disabled={start.isPending} onClick={() => start.mutate()}>
        <Video className="size-3.5 text-primary" />
        {compact ? "Video" : url ? "Rejoin video" : "Start video call"}
      </Button>
      {url ? (
        <>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="gap-1.5 rounded-xl"
            onClick={async () => {
              const phone = revealed.phone ?? (await revealed.reveal.mutateAsync().catch(() => null))?.phone ?? null;
              if (!phone) {
                await navigator.clipboard.writeText(message(url)).catch(() => undefined);
                toast.success("Link copied. Paste it in WhatsApp.");
                return;
              }
              window.open(`https://wa.me/${phone.replace(/\D/g, "")}?text=${encodeURIComponent(message(url))}`, "_blank", "noopener,noreferrer");
            }}
          >
            <ExternalLink className="size-3.5" />
            Send link on WhatsApp
          </Button>
          <button
            type="button"
            aria-label="Copy video link"
            className="grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-muted"
            onClick={() => navigator.clipboard.writeText(url).then(() => toast.success("Link copied."))}
          >
            <Copy className="size-3.5" />
          </button>
        </>
      ) : null}
    </div>
  );
}

// --- Voice notes -------------------------------------------------------------------------------

type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((event: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((event: { error: string }) => void) | null;
};

function recognitionClass(): (new () => Recognition) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/**
 * Speak instead of typing: the browser turns speech into text (English or Hindi) and adds it to
 * the field. Nothing is sent to ClinicTurn's servers. Hidden where the browser cannot do it.
 */
export function DictateButton({ onText, className }: { onText: (text: string) => void; className?: string }) {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [lang, setLang] = useState<"en-IN" | "hi-IN">("en-IN");
  const recognition = useRef<Recognition | null>(null);
  const onTextRef = useRef(onText);
  useEffect(() => {
    onTextRef.current = onText;
  }, [onText]);
  useEffect(() => {
    setSupported(Boolean(recognitionClass()));
    return () => recognition.current?.stop();
  }, []);
  if (!supported) return null;

  function toggle() {
    if (listening) {
      recognition.current?.stop();
      return;
    }
    const Klass = recognitionClass();
    if (!Klass) return;
    const next = new Klass();
    next.lang = lang;
    next.continuous = true;
    next.interimResults = false;
    next.onresult = (event) => {
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i]!;
        if (result.isFinal) onTextRef.current(result[0]!.transcript.trim());
      }
    };
    next.onend = () => setListening(false);
    next.onerror = (event) => {
      setListening(false);
      if (event.error === "not-allowed") toast.error("Allow the microphone for this site to dictate.");
    };
    recognition.current = next;
    next.start();
    setListening(true);
  }

  return (
    <span className={cn("inline-flex items-center gap-1", className)}>
      <button
        type="button"
        onClick={toggle}
        aria-pressed={listening}
        title={listening ? "Stop dictation" : "Dictate (speak to type)"}
        className={cn(
          "inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[12.5px] font-semibold transition-colors",
          listening ? "animate-pulse bg-destructive/10 text-destructive" : "text-primary hover:bg-primary/8",
        )}
      >
        {listening ? <MicOff className="size-3.5" /> : <Mic className="size-3.5" />}
        {listening ? "Stop" : "Dictate"}
      </button>
      {!listening ? (
        <button
          type="button"
          onClick={() => setLang((current) => (current === "en-IN" ? "hi-IN" : "en-IN"))}
          className="h-7 rounded-lg px-1.5 text-[11px] font-semibold text-muted-foreground hover:bg-muted"
          title="Language you will speak in"
        >
          {lang === "en-IN" ? "EN" : "हिं"}
        </button>
      ) : null}
    </span>
  );
}

