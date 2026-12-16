"use client";

import { DictateButton } from "@/features/patients/components/patient-extras";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import type { PrescriptionItem, QueueCard } from "@/api/queue/queue.api";
import { saveAppointmentPrescription } from "@/api/queue/queue.api";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2, Send, Check, BookmarkPlus, History, X, AlertTriangle, BellRing, Sparkles, Pill, Plus, Star, FileStack } from "lucide-react";
import { inputClass } from "@/components/ui/field";
import { DOSE_TIMES, dosePlan } from "@/lib/dose-schedule";
import { patientHistoryQuery } from "@/api/patients/patients.api";
import { allergyClashes } from "@/lib/allergy";
import { COMMON_DIAGNOSES } from "@/lib/diagnoses";
import { medKey } from "@/lib/medicines";
import { cn } from "@/lib/utils";
import { MedicineComposer, itemToDraft } from "./medicine-composer";
import { sessionQuery } from "@/api/auth/auth.api";
import {
  createRxTemplate,
  draftRxFromSpeech,
  markRxTemplateUsed,
  rxHelpQuery,
  rxLibraryQuery,
  rxTemplatesQuery,
  saveRxDiagnosis,
  saveRxMedicine,
  type RxTemplate,
} from "@/api/rx/rx.api";
import { useState, type ReactNode } from "react";
import { ApiError } from "@/api/client";
import { Input } from "@/components/ui/field";
import { toast } from "@/components/ui/toaster";
import { invalidateDeskQueries } from "@/api/desk/invalidate";
import { PresetEditor } from "@/features/rx/rx-presets-section";
import { doctorsQuery } from "@/api/doctors/doctors.api";
import { DEFAULT_RX_COLOR, RxColor } from "@/features/rx/rx-color";
import { PrescriptionSheet, RxPresetPreview, rxPresetSummary } from "@/features/rx/rx-preset-preview";

type PrescriptionModalProps = {
  card: QueueCard | null;
  onClose: () => void;
  /** Opened from "+ Add medicine": the cursor starts in the medicine search. */
  focusMedicine?: boolean;
};

/**
 * Opens fresh for each visit: the editor's state is built from the card when it opens, so
 * "Edit" shows the saved diagnosis and medicines (a kept-mounted editor started empty).
 */
export function PrescriptionModal({ card, onClose, focusMedicine }: PrescriptionModalProps) {
  if (!card) return null;
  return <PrescriptionEditor key={card.id} card={card} onClose={onClose} focusMedicine={focusMedicine} />;
}

function PrescriptionEditor({ card, onClose, focusMedicine }: { card: QueueCard; onClose: () => void; focusMedicine?: boolean }) {
  // Changing a prescription that was already saved (a medicine remembered late).
  const editingSaved = Boolean(card.digitalRx);
  const queryClient = useQueryClient();
  const [accentColor, setAccentColor] = useState(card.digitalRx?.accentColor ?? DEFAULT_RX_COLOR);
  const [complaints, setComplaints] = useState(card.digitalRx?.complaints ?? "");
  const [diagnosis, setDiagnosis] = useState(card?.digitalRx?.diagnosis || "");
  const [advice, setAdvice] = useState(card?.digitalRx?.advice || "");
  // undefined: not chosen yet, so the doctor's usual follow-up is offered; null: "no follow-up".
  const [followUpChoice, setFollowUpChoice] = useState<number | null | undefined>(
    card?.digitalRx ? (card.digitalRx.followUpDays ?? null) : card?.followUpDate ? 5 : undefined,
  );
  const setFollowUpDays = (days: number | undefined) => setFollowUpChoice(days ?? null);
  const [diagnosisOpen, setDiagnosisOpen] = useState(false);
  const [dismissedHabit, setDismissedHabit] = useState("");

  const [medicines, setMedicines] = useState<PrescriptionItem[]>(
    card?.digitalRx?.medicines && card.digitalRx.medicines.length > 0
      ? card.digitalRx.medicines
      : []
  );

  // Which listed medicine is being changed in the composer (null: adding a new one).
  const [editingIndex, setEditingIndex] = useState<number | null>(null);

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  // Allergies from the patient's record: a matching medicine is flagged, and saving asks first.
  const patientHistory = useQuery(patientHistoryQuery(card?.patientId));
  const allergies = patientHistory.data?.medical.allergies ?? [];
  const clashes = medicines.map((med) => allergyClashes(med.medicineName, allergies));
  // The dose lines on the PDF also in the patient's language; Hindi if they chose Hindi on WhatsApp.
  const [language, setLanguage] = useState<"en" | "hi" | "gu" | null>(card?.digitalRx?.language ?? null);
  const rxLanguage = language ?? (patientHistory.data?.patient.language === "hi" ? "hi" : "en");
  const [reviewedClashes, setReviewedClashes] = useState<string | null>(null);

  // The doctor's saved medicines, diagnoses and named prescription presets.
  const session = useQuery(sessionQuery);
  const doctors = useQuery(doctorsQuery);
  const prescriber = doctors.data?.find(row => row.id === (card.doctorId || session.data?.doctorId));
  const isOwner = session.data?.role === "owner";
  // The medical council number belongs on every prescription, so it can be added here when missing (optional).
  const [registration, setRegistration] = useState("");
  const registrationMissing = Boolean(prescriber && !prescriber.registrationNumber?.trim());
  const library = useQuery({ ...rxLibraryQuery(isOwner ? (card?.doctorId ?? undefined) : undefined), enabled: Boolean(card) });
  const savedMedicines = (library.data?.medicines ?? []).flatMap((row) => (row.item ? [row.item] : []));
  const savedDiagnoses = (library.data?.diagnoses ?? []).map((row) => row.name);
  const presets = useQuery({
    ...rxTemplatesQuery(isOwner ? (card?.doctorId ?? undefined) : undefined),
    enabled: Boolean(card),
  });
  const help = useQuery({ ...rxHelpQuery(card?.id ?? ""), enabled: Boolean(card?.id) });
  const quickDrugs = help.data?.frequent ?? [];
  const [editingPreset, setEditingPreset] = useState<RxTemplate | "new" | null>(null);
  const [review, setReview] = useState<{ next: RxTemplate; previous: RxTemplate; lastVisit: boolean } | null>(null);
  const [sharePreset, setSharePreset] = useState(false);
  const [composerVersion, setComposerVersion] = useState(0);
  const [savingPreset, setSavingPreset] = useState(false);
  const [presetName, setPresetName] = useState("");
  const [presetPickerOpen, setPresetPickerOpen] = useState(false);
  const [presetSearch, setPresetSearch] = useState("");
  const [previewPresetId, setPreviewPresetId] = useState<string | null>(null);
  // Medicine-time reminders on WhatsApp: only when the clinic has the add-on on.
  const doseAddOn = session.data?.clinic?.automation?.doseReminders === true;
  // Not chosen: on by itself for a course of a week or more, where missed doses matter most.
  const [doseChoice, setDoseOn] = useState<boolean | undefined>(card?.digitalRx ? card.digitalRx.doseReminders === true : undefined);
  const dose = dosePlan(medicines);
  const doseOn = doseChoice ?? dose.rows.some((row) => row.days >= 7);

  // The doctor's habits: what they write for this diagnosis, their usual follow-up, and courses still running.
  const patterns = help.data?.patterns ?? [];
  const habit = diagnosisKey(diagnosis) ? patterns.find((row) => diagnosisKey(row.diagnosis) === diagnosisKey(diagnosis)) : undefined;
  const autoFollowUp = habit?.followUpDays ?? help.data?.usualFollowUpDays ?? undefined;
  const followUpDays = followUpChoice === undefined ? autoFollowUp : (followUpChoice ?? undefined);
  const followUpIsAuto = followUpChoice === undefined && Boolean(autoFollowUp);
  const running = help.data?.running ?? [];

  // A medicine picked in the box above the list but not added with "Add": saving includes it,
  // so a doctor who picks a medicine and taps Save does not lose it.
  const [pending, onPending] = useState<PrescriptionItem | null>(null);
  const withPending = () => {
    const item = pending;
    if (!item) return medicines;
    if (editingIndex !== null && medicines[editingIndex]) return medicines.map((row, index) => (index === editingIndex ? item : row));
    // Left in the box but already listed: saving does not add it twice.
    if (medicines.some((row) => medKey(row.medicineName) === medKey(item.medicineName))) return medicines;
    return [...medicines, item];
  };

  // The acknowledgement applies only to the matching lines in the actual outgoing draft.
  const flagged = withPending().filter(item => allergyClashes(item.medicineName, allergies).length > 0);
  const clashCount = flagged.length;
  const clashKey = JSON.stringify([allergies, flagged]);
  const clashOk = reviewedClashes === clashKey;

  const sameName = (a: string, b: string) => medKey(a) === medKey(b);
  /** Adds a medicine once: the same medicine twice is almost always a slip (a brand and its generic). */
  const addMedicine = (item: PrescriptionItem) => {
    if (medicines.some((row) => sameName(row.medicineName, item.medicineName))) {
      toast.error(`${item.medicineName} is already on the prescription. Tap it to change the dose.`);
      return false;
    }
    setMedicines((prev) => [...prev, item]);
    return true;
  };

  /**
   * Fills the prescription.
   * - merge (default): keep what is already written; add missing medicines.
   * - replace: use this Rx as the base (diagnosis, advice, follow-up and medicines).
   */
  const applyRx = (
    rx: { accentColor?: string; diagnosis?: string | null; advice?: string | null; followUpDays?: number | null; medicines: PrescriptionItem[] },
    label: string,
    mode: "merge" | "replace" = "merge",
  ) => {
    if (mode === "replace") {
      onPending(null);
      setReviewedClashes(null);
      setComposerVersion(value => value + 1);
      setAccentColor(rx.accentColor ?? DEFAULT_RX_COLOR);
      setDiagnosis(rx.diagnosis?.trim() || "");
      setAdvice(rx.advice?.trim() || "");
      setFollowUpDays(rx.followUpDays && rx.followUpDays > 0 ? rx.followUpDays : undefined);
      setMedicines(rx.medicines ?? []);
      setEditingIndex(null);
      setNotice(`${label} loaded. Change anything you need, then save.`);
      return;
    }
    if (rx.diagnosis) setDiagnosis(rx.diagnosis);
    if (rx.advice) setAdvice(rx.advice);
    if (rx.followUpDays) setFollowUpDays(rx.followUpDays);
    setMedicines((prev) => {
      const have = new Set(prev.map((item) => medKey(item.medicineName)));
      return [...prev, ...rx.medicines.filter((item) => !have.has(medKey(item.medicineName)))];
    });
    setNotice(`${label} added. Check doses before saving.`);
  };

  // Voice prescription (AI assistant on): speak, check the words, then fill the editor from them.
  const [spoken, setSpoken] = useState("");
  const voice = useMutation({
    mutationFn: () => draftRxFromSpeech(card.id, spoken),
    onSuccess: (draft) => {
      applyRx(draft, draft.medicines.length ? `${draft.medicines.length} medicine${draft.medicines.length === 1 ? "" : "s"} from your voice` : "Your voice note");
      setSpoken("");
      setError("");
    },
    onError: (reason) => setError(reason instanceof ApiError ? reason.message : "Could not fill the prescription"),
  });

  // "Add to my list": this prescription's diagnosis and medicines not saved yet go to the doctor's list.
  const toSave = () => {
    const haveMed = new Set(savedMedicines.map((item) => item.medicineName.trim().toLowerCase()));
    const haveDx = new Set(savedDiagnoses.map((name) => diagnosisKey(name)));
    const meds = medicines.filter((item) => item.medicineName.trim() && !haveMed.has(item.medicineName.trim().toLowerCase()));
    const dxs = diagnosis
      .split(",")
      .map((part) => part.trim())
      .filter((part, index, all) => part.length >= 2 && !haveDx.has(diagnosisKey(part)) && all.findIndex((other) => diagnosisKey(other) === diagnosisKey(part)) === index);
    return { meds, dxs };
  };
  const owner = isOwner ? { doctorId: card?.doctorId ?? null } : {};
  const saveToList = useMutation({
    mutationFn: async () => {
      const { meds, dxs } = toSave();
      for (const name of dxs) await saveRxDiagnosis(null, { name, ...owner });
      for (const item of meds) await saveRxMedicine(null, { ...item, ...owner });
      return meds.length + dxs.length;
    },
    onSuccess: async (count) => {
      toast.success(`${count} saved to your list. Next time, type a few letters to find them.`);
      await queryClient.invalidateQueries({ queryKey: ["rx-library"] });
    },
    onError: async (err) => {
      setError(err instanceof ApiError ? err.message : "Could not save to your list");
      await queryClient.invalidateQueries({ queryKey: ["rx-library"] });
    },
  });

  const reviewPreset = (next: RxTemplate, lastVisit = false) => {
    const previous = {
      ...next, name: "Current draft", diagnosis: diagnosis.trim() || null, advice: advice.trim() || null,
      followUpDays: followUpDays ?? null, medicines: withPending(),
    };
    if (lastVisit || previous.medicines.length || previous.advice || previous.followUpDays || previous.diagnosis) {
      setReview({ next, previous, lastVisit });
    } else {
      applyPreset(next);
    }
  };

  const applyPreset = (row: RxTemplate, lastVisit = false) => {
    setReview(null);
    applyRx(
      {
        accentColor: row.accentColor,
        diagnosis: row.diagnosis,
        advice: row.advice,
        followUpDays: row.followUpDays,
        medicines: row.medicines,
      },
      row.name,
      "replace",
    );
    setPresetPickerOpen(false);
    setPresetSearch("");
    setPreviewPresetId(null);
    if (!lastVisit) void markRxTemplateUsed(row.id)
      .then(() => queryClient.invalidateQueries({ queryKey: ["rx-templates"] }))
      .catch(() => toast.error("Prescription loaded. Could not update the usage count."));
  };

  const saveAsPreset = useMutation({
    mutationFn: async (name: string) => {
      const list = withPending();
      return createRxTemplate({
        accentColor,
        name,
        diagnosis: diagnosis.trim() || null,
        advice: advice.trim() || null,
        followUpDays: followUpDays && followUpDays > 0 ? followUpDays : null,
        medicines: list,
        ...(isOwner && sharePreset ? { shared: true } : owner),
      });
    },
    onSuccess: async (made) => {
      toast.success(`"${made.name}" saved. Next visit, tap it under Quick start.`);
      setSavingPreset(false);
      setPresetName("");
      void queryClient.invalidateQueries({ queryKey: ["rx-templates"] });
    },
    onError: (err) => setError(err instanceof ApiError ? err.message : "Could not save the prescription"),
  });

  const canSavePreset =
    diagnosis.trim().length >= 2 || advice.trim().length >= 2 || medicines.length > 0 || Boolean(pending);
  const allPresets = presets.data?.templates ?? [];
  const dxKey = diagnosis.trim().replace(/\s+/g, " ").toLowerCase();
  const matchedPresets = dxKey
    ? allPresets.filter(
        (row) =>
          row.diagnosis?.toLowerCase().includes(dxKey) ||
          row.name.toLowerCase().includes(dxKey) ||
          dxKey.split(" ").every((word) => word.length < 2 || `${row.name} ${row.diagnosis ?? ""}`.toLowerCase().includes(word)),
      )
    : [];
  const presetWords = presetSearch.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const filteredPresets = allPresets
    .filter((row) => {
      if (!presetWords.length) return true;
      const text = `${row.name} ${row.diagnosis ?? ""} ${row.medicines.map((m) => m.medicineName).join(" ")}`.toLowerCase();
      return presetWords.every((word) => text.includes(word));
    });
  const previewPreset = filteredPresets.find((row) => row.id === previewPresetId) ?? filteredPresets[0] ?? null;

  const removeMedicine = (index: number) => {
    setMedicines((prev) => prev.filter((_, i) => i !== index));
  };

  const saveLine = (item: PrescriptionItem) => {
    if (editingIndex !== null) {
      if (medicines.some((row, index) => index !== editingIndex && sameName(row.medicineName, item.medicineName))) {
        toast.error(`${item.medicineName} is already on the prescription.`);
        return false;
      }
      setMedicines((prev) => prev.map((row, index) => (index === editingIndex ? item : row)));
      setEditingIndex(null);
      return true;
    }
    return addMedicine(item);
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!card) return;
      const finalMedicines = withPending();
      if (finalMedicines.length === 0 && !diagnosis.trim() && !advice.trim()) {
        throw new ApiError("Add at least one medicine, a diagnosis or advice before saving.", 400);
      }
      return saveAppointmentPrescription(card.id, {
        accentColor,
        complaints: complaints.trim(),
        diagnosis: diagnosis.trim() || undefined,
        advice: advice.trim() || undefined,
        followUpDays: followUpDays && followUpDays > 0 ? followUpDays : undefined,
        medicines: finalMedicines,
        language: rxLanguage,
        doseReminders: doseAddOn && doseOn && dosePlan(finalMedicines).rows.length > 0,
        ...(registrationMissing && registration.trim() ? { registrationNumber: registration.trim() } : {}),
      });
    },
    onSuccess: () => {
      void invalidateDeskQueries(queryClient);
      if (registrationMissing) void queryClient.invalidateQueries({ queryKey: doctorsQuery.queryKey });
      toast.success(editingSaved ? "Prescription updated." : "Prescription saved.");
      onClose();
    },
    onError: (err) => {
      setError(err instanceof ApiError ? err.message : "Failed to save prescription");
    },
  });

  if (!card) return null;

  const who = [card.gender ? card.gender[0]!.toUpperCase() + card.gender.slice(1) : null, card.age != null ? `${card.age} y` : null, `#${card.tokenNo}`]
    .filter(Boolean)
    .join(" · ");
  const visitDate = card.visitDate ? new Date(card.visitDate + "T12:00:00Z") : new Date();
  const followUpOn = followUpDays && followUpDays > 0 ? new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short" }).format(new Date(visitDate.getTime() + followUpDays * 86_400_000)) : null;

  const filled = medicines.filter((med) => med.medicineName.trim());
  const today = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(visitDate);
  const lastRx = help.data?.last;
  const listed = new Set(filled.map((med) => medKey(med.medicineName)));
  const habitMissing = habit ? habit.medicines.filter((med) => !listed.has(medKey(med.medicineName))) : [];
  const showHabit = Boolean(habit && dismissedHabit !== diagnosisKey(habit.diagnosis) && (habitMissing.length > 0 || (habit.advice && !advice.trim())));
  const applyHabit = () => {
    if (!habit) return;
    if (habitMissing.length) setMedicines((prev) => [...prev, ...habitMissing]);
    if (habit.advice && !advice.trim()) setAdvice(habit.advice);
    setDismissedHabit(diagnosisKey(habit.diagnosis));
    toast.success(habitMissing.length ? `${habitMissing.length} ${habitMissing.length === 1 ? "medicine" : "medicines"} added. Check the doses.` : "Advice added.");
  };
  // Search the part after the last comma, so "Fever, cou" finds Cough and keeps Fever.
  const dxParts = diagnosis.split(",");
  const typed = diagnosisKey(dxParts[dxParts.length - 1]);
  const words = typed.split(" ").filter(Boolean);
  const matches = (name: string) => words.every((word) => diagnosisKey(name).includes(word)) && diagnosisKey(name) !== typed;
  const chosen = new Set(dxParts.slice(0, -1).map((part) => diagnosisKey(part)));
  // The doctor's saved diagnoses first, then what they have written before (most written first).
  const myDiagnosisOptions = savedDiagnoses.filter((name) => !chosen.has(diagnosisKey(name)) && matches(name)).slice(0, typed ? 8 : 6);
  const myKeys = new Set(savedDiagnoses.map((name) => diagnosisKey(name)));
  const diagnosisOptions = patterns.filter((row) => !myKeys.has(diagnosisKey(row.diagnosis)) && !chosen.has(diagnosisKey(row.diagnosis)) && matches(row.diagnosis)).slice(0, typed ? 6 : 4);
  // Built-in common diagnoses, so the doctor does not have to add the usual ones.
  const shownKeys = new Set([...myKeys, ...diagnosisOptions.map((row) => diagnosisKey(row.diagnosis))]);
  const commonOptions = COMMON_DIAGNOSES.filter((name) => !shownKeys.has(diagnosisKey(name)) && !chosen.has(diagnosisKey(name)) && matches(name)).slice(
    0,
    typed ? 8 : Math.max(0, 8 - myDiagnosisOptions.length - diagnosisOptions.length),
  );
  const pickDiagnosis = (name: string) => {
    const before = dxParts.slice(0, -1).map((part) => part.trim()).filter(Boolean);
    setDiagnosis([...before, name].join(", "));
    setDiagnosisOpen(false);
  };
  const listGap = toSave();

  return (
    <>
    <Modal
      open
      onClose={onClose}
      title={editingSaved ? "Change prescription" : "Write prescription"}
      description={`${card.patientName} · ${who}`}
      size="2xl"
      footer={
        <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-center gap-1.5 text-[12.5px] text-muted-foreground">
            <Send className="size-3.5 shrink-0 text-primary" />
            {editingSaved ? "WhatsApp will include the updated PDF link." : "WhatsApp will include a link to the prescription PDF."}
          </p>
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <Button type="button" variant="outline" className="rounded-xl" onClick={onClose} disabled={saveMutation.isPending}>
              Cancel
            </Button>
            <Button
              type="button"
              className="gap-1.5 rounded-xl px-5 font-semibold"
              onClick={() => saveMutation.mutate()}
              loading={saveMutation.isPending}
              disabled={clashCount > 0 && !clashOk}
            >
              <Check className="size-4" />
              {editingSaved ? "Save changes" : "Save & send"}
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-4 pb-4">
        {registrationMissing ? (
          <label htmlFor="rx-registration" className="block rounded-xl border border-border bg-muted/40 p-3 text-[13px] font-medium">
            {prescriber?.name}: registration number <span className="font-normal text-muted-foreground">(optional)</span>
            <Input
              id="rx-registration"
              className="mt-2 h-10 bg-card uppercase sm:max-w-xs"
              placeholder="e.g. G-45213"
              maxLength={64}
              value={registration}
              onChange={(event) => setRegistration(event.target.value.toUpperCase())}
            />
            <span className="mt-1.5 block text-[12.5px] font-normal text-muted-foreground">Medical council rules ask for it on prescriptions and receipts. Enter it once; it is saved to the doctor&apos;s profile.</span>
          </label>
        ) : null}
        {/* Things to see before writing */}
        {allergies.length ? (
          <div className="flex items-start gap-2 rounded-xl bg-destructive/10 px-3.5 py-2.5 text-[13px] font-semibold text-destructive ring-1 ring-destructive/30">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <span>Allergic to {allergies.join(", ")}. Matching medicines are marked in red.</span>
          </div>
        ) : null}
        {error ? <p role="alert" className="rounded-xl bg-destructive/10 px-3.5 py-2.5 text-[13px] font-medium text-destructive">{error}</p> : null}
        {notice ? (
          <div className="flex items-center justify-between gap-2 rounded-xl bg-success/10 px-3.5 py-2 text-[13px] font-medium text-success">
            <span>{notice}</span>
            <button type="button" aria-label="Hide message" onClick={() => setNotice("")} className="grid size-6 place-items-center rounded-md hover:bg-success/15">
              <X className="size-3.5" />
            </button>
          </div>
        ) : null}

        {help.data?.voiceRx ? (
          <div className="flex flex-col gap-2 rounded-xl bg-primary/5 px-3 py-2.5 ring-1 ring-primary/15">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-foreground">
                <Sparkles className="size-3.5 text-primary" />
                Speak the prescription
              </span>
              <span className="text-[11.5px] text-muted-foreground">e.g. “Viral fever. Dolo 650 one-zero-one after food, 5 days. Follow up 5 days.”</span>
              <DictateButton className="ml-auto" onText={(words) => setSpoken((current) => (current ? `${current.replace(/\s+$/, "")} ${words}` : words))} />
            </div>
            {spoken ? (
              <>
                <textarea
                  value={spoken}
                  onChange={(e) => setSpoken(e.target.value)}
                  rows={2}
                  aria-label="What you said"
                  className={cn(inputClass, "min-h-0 resize-y py-2 text-[13px]")}
                />
                <div className="flex items-center gap-2">
                  <Button type="button" size="sm" className="h-8 gap-1.5 text-[12.5px]" onClick={() => voice.mutate()} disabled={voice.isPending || spoken.trim().length < 4}>
                    <Sparkles className="size-3.5" />
                    {voice.isPending ? "Filling…" : "Fill prescription"}
                  </Button>
                  <button type="button" onClick={() => setSpoken("")} className="h-8 px-2 text-[12px] font-medium text-muted-foreground hover:text-foreground">
                    Clear
                  </button>
                  <span className="ml-auto text-[11px] text-muted-foreground">AI fills a draft. Check every dose before saving.</span>
                </div>
              </>
            ) : null}
          </div>
        ) : null}

        {/* Quick start: last visit, diagnosis matches, and a preview picker for saved prescriptions */}
        {session.data?.role === "doctor" || isOwner ? (
          <div className="space-y-2 rounded-xl bg-muted/50 px-3 py-2.5 ring-1 ring-border/40">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-[12.5px] font-semibold text-foreground">Quick start</span>
              {lastRx ? (
                <button
                  type="button"
                  onClick={() => reviewPreset({
                    id: lastRx.appointmentId, name: "Last visit · " + lastRx.visitDate, doctorId: card.doctorId ?? null,
                    accentColor: lastRx.rx.accentColor,
                    diagnosis: lastRx.rx.diagnosis ?? null, medicines: lastRx.rx.medicines,
                    advice: lastRx.rx.advice ?? null, followUpDays: lastRx.rx.followUpDays ?? null,
                    useCount: 0, updatedAt: lastRx.visitDate,
                  }, true)}
                  title={[lastRx.rx.diagnosis, lastRx.rx.medicines.map((item) => item.medicineName).join(", ")].filter(Boolean).join(" · ")}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-card px-2.5 text-[12.5px] font-semibold text-foreground ring-1 ring-border hover:text-primary hover:ring-primary/40"
                >
                  <History className="size-3.5 text-primary" />
                  Last visit ({lastRx.visitDate.split("-").reverse().slice(0, 2).join("/")})
                </button>
              ) : null}
              {allPresets.length ? (
                <button
                  type="button"
                  aria-expanded={presetPickerOpen}
                  onClick={() => {
                    setPresetPickerOpen((open) => !open);
                    if (!previewPresetId && filteredPresets[0]) setPreviewPresetId(filteredPresets[0].id);
                  }}
                  className={cn(
                    "inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[12.5px] font-semibold ring-1",
                    presetPickerOpen
                      ? "bg-primary text-primary-foreground ring-primary"
                      : "bg-card text-foreground ring-border hover:text-primary hover:ring-primary/40",
                  )}
                >
                  <FileStack className="size-3.5 shrink-0" />
                  Your prescriptions
                  {allPresets.length ? <span className="tabular-nums opacity-80">({allPresets.length})</span> : null}
                </button>
              ) : null}
              <Button type="button" variant="outline" className="h-8 gap-1 rounded-lg text-xs" onClick={() => setEditingPreset("new")}>
                <Plus className="size-3.5" />New preset
              </Button>
              {!presetPickerOpen &&
                matchedPresets.slice(0, 3).map((row) => (
                  <button
                    key={row.id}
                    type="button"
                    onClick={() => { setPresetSearch(""); setPreviewPresetId(row.id); setPresetPickerOpen(true); }}
                    title={rxPresetSummary(row)}
                    className="inline-flex h-8 max-w-[12rem] items-center gap-1.5 truncate rounded-lg bg-primary/10 px-2.5 text-[12.5px] font-semibold text-primary ring-1 ring-primary/30 hover:bg-primary/15"
                  >
                    <span className="truncate">{row.name}</span>
                  </button>
                ))}
            </div>

            {presetPickerOpen && allPresets.length ? (
              <div className="grid gap-2 rounded-xl bg-card p-2.5 ring-1 ring-border/70 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
                <div className="min-w-0 space-y-2">
                  <input
                    value={presetSearch}
                    onChange={(e) => {
                      setPresetSearch(e.target.value);
                      setPreviewPresetId(null);
                    }}
                    placeholder="Search name, diagnosis or medicine"
                    aria-label="Search saved prescriptions"
                    className={cn(inputClass, "h-9 text-[13px]")}
                  />
                  <ul className="max-h-52 space-y-0.5 overflow-y-auto">
                    {filteredPresets.length ? (
                      filteredPresets.map((row) => {
                        const selected = (previewPreset?.id ?? null) === row.id;
                        return (
                          <li key={row.id}>
                            <button
                              type="button"
                              aria-pressed={selected}
                              onClick={() => setPreviewPresetId(row.id)}
                              className={cn(
                                "flex w-full flex-col gap-0.5 rounded-lg px-2.5 py-2 text-left transition-colors",
                                selected ? "bg-primary/10 ring-1 ring-primary/30" : "hover:bg-muted/70",
                              )}
                            >
                              <span className="truncate text-[13px] font-semibold text-foreground">{row.name}</span>
                              <span className="truncate text-[11.5px] text-muted-foreground">{row.doctorId === null ? "All doctors" : "Personal"} · {rxPresetSummary(row)}</span>
                            </button>
                          </li>
                        );
                      })
                    ) : (
                      <p className="px-2 py-4 text-center text-[12.5px] text-muted-foreground">Nothing matches.</p>
                    )}
                  </ul>
                </div>
                <div className="flex min-h-[10rem] flex-col rounded-xl bg-muted/40 p-3 ring-1 ring-border/50">
                  {previewPreset ? (
                    <>
                      <p className="mb-2 truncate text-[13.5px] font-semibold text-foreground">{previewPreset.name}</p>
                      <div key={previewPreset.id} className="max-h-72 flex-1 overflow-y-auto pr-1">
                        <RxPresetPreview rx={previewPreset} />
                      </div>
                      <Button type="button" className="mt-3 h-9 w-full gap-1.5 rounded-lg font-semibold" onClick={() => reviewPreset(previewPreset)}>
                        <Check className="size-4" />
                        Use this prescription
                      </Button>
                      <Button type="button" variant="outline" className="mt-2 h-9 w-full rounded-lg" onClick={() => setEditingPreset(previewPreset)}>
                        {previewPreset.doctorId !== null ? "Edit preset" : isOwner ? "Edit for all doctors" : "Edit a personal copy"}
                      </Button>
                      <p className="mt-1.5 text-center text-[11px] text-muted-foreground">Using a preset fills this visit only. Review before saving.</p>
                    </>
                  ) : (
                    <p className="m-auto text-center text-[12.5px] text-muted-foreground">Pick a prescription to preview.</p>
                  )}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        {/* Writing on the left; on a big screen the prescription as the patient gets it stays in view on the right */}
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:grid-rows-[auto_auto_auto_1fr]">
          <Step n={1} title="Consultation" done={Boolean(diagnosis.trim())}>
            <label className="mb-3 block text-[13px] font-semibold">
              Chief complaints
              <textarea rows={2} maxLength={1000} value={complaints} onChange={event => setComplaints(event.target.value)}
                placeholder="Symptoms and duration for this visit" className={cn(inputClass, "mt-1.5 min-h-16 w-full py-2 text-sm font-normal")} />
            </label>
            <p className="mb-1.5 text-[13px] font-semibold">Diagnosis</p>
            <div className="relative">
              <input
                type="text"
                placeholder="Type to search diagnoses, e.g. Viral fever"
                aria-label="Diagnosis or clinical impression"
                autoComplete="off"
                value={diagnosis}
                onChange={(e) => {
                  setDiagnosis(e.target.value);
                  setDiagnosisOpen(true);
                }}
                onFocus={() => setDiagnosisOpen(true)}
                onBlur={() => setTimeout(() => setDiagnosisOpen(false), 150)}
                onKeyDown={(event) => {
                  const first = myDiagnosisOptions[0] ?? diagnosisOptions[0]?.diagnosis ?? commonOptions[0];
                  if (event.key === "Enter" && diagnosisOpen && typed && first) {
                    event.preventDefault();
                    pickDiagnosis(first);
                  }
                  if (event.key === "Escape" && diagnosisOpen && (myDiagnosisOptions.length || diagnosisOptions.length || commonOptions.length)) {
                    event.preventDefault();
                    setDiagnosisOpen(false);
                  }
                }}
                className={cn(inputClass, "h-11 w-full text-[14px]")}
              />
              {diagnosisOpen && (myDiagnosisOptions.length || diagnosisOptions.length || commonOptions.length) ? (
                <div className="absolute right-0 left-0 z-30 mt-1 max-h-72 overflow-y-auto rounded-xl border border-border bg-card p-1 shadow-pop">
                  {myDiagnosisOptions.length ? <p className="px-2.5 pt-1.5 pb-1 text-[11.5px] font-semibold text-muted-foreground">My diagnoses</p> : null}
                  {myDiagnosisOptions.map((name) => (
                    <button
                      key={`my-${name}`}
                      type="button"
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => pickDiagnosis(name)}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left hover:bg-muted"
                    >
                      <Star className="size-3.5 shrink-0 fill-primary text-primary" />
                      <span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold text-foreground">{name}</span>
                    </button>
                  ))}
                  {diagnosisOptions.length ? <p className="px-2.5 pt-1.5 pb-1 text-[11.5px] font-semibold text-muted-foreground">{typed ? "You have written" : "Your common diagnoses"}</p> : null}
                  {diagnosisOptions.map((row) => (
                    <button
                      key={row.diagnosis}
                      type="button"
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => pickDiagnosis(row.diagnosis)}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left hover:bg-muted"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13.5px] font-semibold text-foreground">{row.diagnosis}</span>
                        {row.medicines.length ? <span className="block truncate text-[12px] text-muted-foreground">{row.medicines.map((med) => med.medicineName).join(", ")}</span> : null}
                      </span>
                      <span className="shrink-0 text-[11.5px] text-muted-foreground">{row.count}×</span>
                    </button>
                  ))}
                  {commonOptions.length ? <p className="px-2.5 pt-1.5 pb-1 text-[11.5px] font-semibold text-muted-foreground">Common diagnoses</p> : null}
                  {commonOptions.map((name) => (
                    <button
                      key={`common-${name}`}
                      type="button"
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => pickDiagnosis(name)}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left hover:bg-muted"
                    >
                      <span className="min-w-0 flex-1 truncate text-[13.5px] font-medium text-foreground">{name}</span>
                    </button>
                  ))}
                </div>
              ) : null}
            </div>

            {showHabit && habit ? (
              <div className="space-y-2 rounded-xl bg-primary/[0.05] p-3 ring-1 ring-primary/25">
                <div className="flex items-start gap-2">
                  <Sparkles className="mt-0.5 size-4 shrink-0 text-primary" />
                  <p className="min-w-0 flex-1 text-[13px] text-foreground">
                    For <span className="font-semibold">{habit.diagnosis}</span> you usually write this
                    <span className="text-muted-foreground"> · {habit.count} {habit.count === 1 ? "time" : "times"}</span>
                  </p>
                  <button
                    type="button"
                    aria-label="Hide suggestion"
                    onClick={() => setDismissedHabit(diagnosisKey(habit.diagnosis))}
                    className="grid size-6 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-muted"
                  >
                    <X className="size-3.5" />
                  </button>
                </div>
                {habitMissing.length ? (
                  <ul className="space-y-1 pl-6">
                    {habitMissing.map((med) => (
                      <li key={med.medicineName} className="text-[12.5px]">
                        <span className="font-semibold text-foreground">{med.medicineName}</span>
                        <span className="text-muted-foreground"> · {[med.dosage, med.instruction, med.duration].filter(Boolean).join(" · ")}</span>
                        {allergyClashes(med.medicineName, allergies).length ? <span className="font-semibold text-destructive"> · allergy</span> : null}
                      </li>
                    ))}
                  </ul>
                ) : null}
                {habit.advice && !advice.trim() ? (
                  <p className="pl-6 text-[12.5px] text-muted-foreground">
                    Advice: <span className="text-foreground">{habit.advice}</span>
                  </p>
                ) : null}
                <div className="pl-6">
                  <Button type="button" size="sm" className="h-8 gap-1.5 rounded-lg text-[12.5px]" onClick={applyHabit}>
                    <Check className="size-3.5" />
                    {habitMissing.length ? `Add ${habitMissing.length === 1 ? "it" : `all ${habitMissing.length}`}` : "Add the advice"}
                  </Button>
                </div>
              </div>
            ) : null}
          </Step>

          <Step n={2} title="Medicines" done={filled.length > 0} hint={filled.length ? `${filled.length} added` : undefined}>
            {running.length ? (
              <div className="space-y-1.5 rounded-xl bg-success/[0.06] p-3 ring-1 ring-success/25">
                <div className="flex items-center justify-between gap-2">
                  <p className="flex items-center gap-1.5 text-[12.5px] font-semibold text-foreground">
                    <Pill className="size-3.5 text-success" />
                    Still taking from earlier visits
                  </p>
                  {running.some((row) => !listed.has(medKey(row.item.medicineName))) ? (
                    <button
                      type="button"
                      onClick={() => {
                        const add = running.filter((row) => !listed.has(medKey(row.item.medicineName))).map((row) => row.item);
                        setMedicines((prev) => [...prev, ...add]);
                      }}
                      className="h-7 rounded-md px-2 text-[12.5px] font-semibold text-success hover:bg-success/10"
                    >
                      Continue all
                    </button>
                  ) : null}
                </div>
                <ul className="space-y-1">
                  {running.map((row) => {
                    const added = listed.has(medKey(row.item.medicineName));
                    return (
                      <li key={row.item.medicineName} className="flex items-center gap-2">
                        <span className="min-w-0 flex-1 text-[12.5px]">
                          <span className="font-semibold text-foreground">{row.item.medicineName}</span>
                          <span className="text-muted-foreground">
                            {" "}
                            · {[row.item.dosage, row.item.pattern].filter(Boolean).join(" · ")} · till {shortDay(row.until)}
                          </span>
                        </span>
                        <button
                          type="button"
                          disabled={added}
                          onClick={() => addMedicine(row.item)}
                          className={cn(
                            "inline-flex h-7 shrink-0 items-center gap-1 rounded-md px-2 text-[12px] font-semibold ring-1",
                            added ? "text-success ring-success/30" : "bg-card text-foreground ring-border hover:text-success hover:ring-success/40",
                          )}
                        >
                          {added ? <Check className="size-3.5" /> : <Plus className="size-3.5" />}
                          {added ? "Added" : "Continue"}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : null}
                  {filled.length ? (
                    <ol className="-mx-1.5 space-y-0.5">
                      {medicines.map((med, idx) =>
                        med.medicineName.trim() ? (
                          <li
                            key={idx}
                            className={cn(
                              "group flex items-start gap-2 rounded-lg px-1.5 py-1.5",
                              clashes[idx]?.length ? "bg-destructive/[0.07]" : editingIndex === idx ? "bg-primary/[0.07] ring-1 ring-primary/30" : "hover:bg-muted/60",
                            )}
                          >
                            <span className="mt-px w-4 shrink-0 text-[12px] font-semibold text-muted-foreground tabular-nums">{idx + 1}.</span>
                            <button type="button" onClick={() => setEditingIndex(idx)} className="min-w-0 flex-1 text-left" title="Change this medicine">
                              <span className="block text-[13.5px] leading-snug font-semibold text-foreground">{med.medicineName}</span>
                              <span className="block text-[12px] leading-snug text-muted-foreground">
                                {[med.dosage, med.instruction, med.duration].filter((part) => part && part.trim()).join(" · ") || "Tap to add the dose"}
                              </span>
                              {clashes[idx]?.length ? (
                                <span className="mt-0.5 flex items-center gap-1 text-[12px] font-semibold text-destructive">
                                  <AlertTriangle className="size-3" />
                                  Allergy: {clashes[idx].join(", ")}
                                </span>
                              ) : editingIndex === idx ? (
                                <span className="mt-0.5 block text-[11.5px] font-semibold text-primary">Changing on the left</span>
                              ) : null}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (editingIndex === idx) setEditingIndex(null);
                                else if (editingIndex !== null && editingIndex > idx) setEditingIndex(editingIndex - 1);
                                removeMedicine(idx);
                              }}
                              aria-label={`Remove ${med.medicineName}`}
                              className="grid size-7 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                            >
                              <Trash2 className="size-3.5" />
                            </button>
                          </li>
                        ) : null,
                      )}
                    </ol>
                  ) : null}
            <MedicineComposer
              key={`${composerVersion}-${editingIndex ?? "new"}`}
              frequent={quickDrugs}
              saved={savedMedicines}
              allergies={allergies}
              editing={editingIndex !== null && medicines[editingIndex] ? itemToDraft(medicines[editingIndex]) : null}
              onSave={saveLine}
              onQuickAdd={addMedicine}
              added={filled.map((med) => medKey(med.medicineName))}
              onCancelEdit={() => setEditingIndex(null)}
              onPending={onPending}
              autoFocus={focusMedicine}
            />
          </Step>

          <aside aria-label="Prescription preview" className="min-w-0 max-lg:order-last lg:sticky lg:top-0 lg:col-start-2 lg:row-span-4 lg:row-start-1 lg:max-h-[calc(100dvh-15rem)] lg:self-start lg:overflow-y-auto">
            <div className="rounded-2xl bg-muted/40 p-2 ring-1 ring-border/80 sm:p-4">
              <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Patient prescription · Live preview</p>
              <div className="mb-3"><RxColor value={accentColor} onChange={setAccentColor} /></div>
              <PrescriptionSheet
                rx={{ accentColor, name: "Prescription", diagnosis: diagnosis.trim(), advice: advice.trim(), followUpDays: followUpDays ?? null, medicines: withPending(), useCount: 0 }}
                clinic={session.data?.clinic?.name}
                contact={[session.data?.clinic?.address, session.data?.clinic?.phone].filter(Boolean).join(" · ")}
                doctor={prescriber?.name || card.digitalRx?.doctorName || (session.data?.role === "doctor" ? session.data.name : undefined)}
                credentials={[prescriber?.qualification, prescriber?.specialty, (prescriber?.registrationNumber || registration.trim()) && "Reg. No. " + (prescriber?.registrationNumber || registration.trim())].filter(Boolean).join(" · ")}
                visit={{ name: card.patientName, caseId: card.caseId, address: card.patientAddress, phone: card.phoneMasked,
                  birthDate: card.patientBirthDate, guardian: card.patientGuardian, token: card.tokenNo, gender: card.gender, age: card.age, date: today,
                  complaints: complaints.trim(), vitals: card.vitals, followUpOn,
                  number: card.visitDate ? "No. " + card.visitDate.replaceAll("-", "") + "-" + String(card.tokenNo).padStart(3, "0") : undefined }}
              />
              {/* For the patient: their language on the PDF, and medicine-time reminders */}
              <div className="space-y-2.5 border-t border-border/60 bg-muted/30 px-4 py-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="mr-auto text-[12px] font-medium text-muted-foreground">Dose lines also in</span>
                  {(
                    [
                      ["en", "English"],
                      ["hi", "हिंदी"],
                      ["gu", "ગુજરાતી"],
                    ] as const
                  ).map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setLanguage(value)}
                      aria-pressed={rxLanguage === value}
                      className={cn(
                        "h-7 rounded-md px-2 text-[12px] font-semibold ring-1 transition-colors",
                        rxLanguage === value ? "bg-primary text-primary-foreground ring-primary" : "bg-card text-foreground ring-border hover:ring-primary/40",
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {doseAddOn && filled.length > 0 ? (
                  <label className="flex items-start gap-2 text-[12px]">
                    <input
                      type="checkbox"
                      className="mt-0.5 size-4 accent-[var(--primary)]"
                      checked={doseOn && dose.rows.length > 0}
                      disabled={dose.rows.length === 0}
                      onChange={(event) => setDoseOn(event.target.checked)}
                    />
                    <span className="min-w-0">
                      <span className="flex items-center gap-1.5 font-semibold text-foreground">
                        <BellRing className="size-3.5 text-primary" />
                        WhatsApp reminder at each dose time
                        {doseChoice === undefined && doseOn ? <span className="font-normal text-muted-foreground">· on for a week-long course</span> : null}
                      </span>
                      {dose.rows.length ? (
                        <span className="mt-0.5 block text-muted-foreground">
                          {dose.times.map((slot) => `${slot.charAt(0).toUpperCase()}${slot.slice(1)} ${DOSE_TIMES[slot]}`).join(" · ")} for {dose.days} {dose.days === 1 ? "day" : "days"}. About {dose.messages}{" "}
                          messages. The patient can reply STOP.
                        </span>
                      ) : (
                        <span className="mt-0.5 block text-muted-foreground">Needs a dose pattern (like 1-0-1) and days on a medicine.</span>
                      )}
                      {dose.rows.length && dose.skipped.length ? <span className="mt-0.5 block text-warning">No reminder for {dose.skipped.join(", ")}.</span> : null}
                    </span>
                  </label>
                ) : null}

                {listGap.meds.length || listGap.dxs.length ? (
                  <button
                    type="button"
                    disabled={saveToList.isPending}
                    onClick={() => saveToList.mutate()}
                    className="inline-flex items-center gap-1.5 text-left text-[12px] font-semibold text-primary hover:underline disabled:text-muted-foreground"
                    title={[...listGap.dxs, ...listGap.meds.map((item) => item.medicineName)].join(", ")}
                  >
                    <BookmarkPlus className="size-3.5 shrink-0" />
                    {saveToList.isPending
                      ? "Saving…"
                      : `Save ${[listGap.dxs.length ? `${listGap.dxs.length} ${listGap.dxs.length === 1 ? "diagnosis" : "diagnoses"}` : "", listGap.meds.length ? `${listGap.meds.length} ${listGap.meds.length === 1 ? "medicine" : "medicines"}` : ""].filter(Boolean).join(" and ")} to my list`}
                  </button>
                ) : null}
                {canSavePreset ? (
                  <button
                    type="button"
                    onClick={() => {
                      saveAsPreset.reset();
                      setSharePreset(false);
                      setPresetName(diagnosis.trim().slice(0, 60) || "");
                      setSavingPreset(true);
                    }}
                    className="inline-flex items-center gap-1.5 text-left text-[12px] font-semibold text-primary hover:underline"
                  >
                    <FileStack className="size-3.5 shrink-0" />
                    Save as prescription
                  </button>
                ) : null}
              </div>
            </div>

            {clashCount > 0 ? (
              <label className="mt-3 flex items-start gap-2 rounded-xl bg-destructive/10 p-3 text-[12.5px] font-semibold text-destructive ring-1 ring-destructive/40">
                <input type="checkbox" checked={clashOk} onChange={(e) => setReviewedClashes(e.target.checked ? clashKey : null)} className="mt-0.5 size-4 accent-[var(--destructive)]" />
                <span>
                  {clashCount === 1 ? "1 medicine matches" : `${clashCount} medicines match`} the patient&apos;s allergies. I have checked and want to prescribe anyway.
                </span>
              </label>
            ) : null}
          </aside>

          <Step
            n={3}
            title="Advice and tests"
            hint="Optional"
            done={Boolean(advice.trim())}
            action={<DictateButton onText={(spoken) => setAdvice((current) => (current ? `${current.replace(/\s+$/, "")} ${spoken}` : spoken))} />}
          >
            <textarea
              rows={2}
              placeholder="e.g. Plenty of fluids, steam twice a day. CBC and sugar test."
              aria-label="General advice and lab instructions"
              value={advice}
              onChange={(e) => setAdvice(e.target.value)}
              className={cn(inputClass, "min-h-[4.5rem] w-full py-2 text-[13.5px]")}
            />
          </Step>

          <Step
            n={4}
            title="Next visit"
            hint={followUpOn ? `${followUpOn}${followUpIsAuto ? " · your usual" : ""} · the patient gets a reminder` : "Optional"}
            done={Boolean(followUpDays)}
          >
            <div className="flex flex-wrap items-center gap-1.5">
              {[3, 5, 7, 14, 30].map((d) => (
                <button
                  key={d}
                  type="button"
                  aria-pressed={followUpDays === d}
                  onClick={() => setFollowUpDays(followUpDays === d ? undefined : d)}
                  className={cn(
                    "h-9 rounded-lg px-3 text-[12.5px] font-semibold ring-1 transition-colors",
                    followUpDays === d ? "bg-primary text-primary-foreground ring-primary" : "bg-card text-foreground ring-border hover:ring-primary/40",
                  )}
                >
                  {d === 30 ? "1 month" : `${d} days`}
                </button>
              ))}
              <input
                type="number"
                min={1}
                max={365}
                inputMode="numeric"
                placeholder="Days"
                aria-label="Follow-up in days"
                value={followUpDays && ![3, 5, 7, 14, 30].includes(followUpDays) ? followUpDays : ""}
                onChange={(e) => setFollowUpDays(e.target.value ? Math.min(365, Math.max(1, Number(e.target.value))) : undefined)}
                className={cn(inputClass, "h-9 w-20 text-[12.5px]")}
              />
              {followUpDays ? (
                <button type="button" onClick={() => setFollowUpDays(undefined)} className="h-9 px-2 text-[12.5px] font-medium text-muted-foreground hover:text-foreground">
                  Clear
                </button>
              ) : null}
            </div>
          </Step>
        </div>
      </div>
    </Modal>

    {review && (
      <Modal open title="Review prescription" size="xl" onClose={() => setReview(null)}
        description="Applying replaces the draft for this visit, including any fields left blank. You can edit it before saving."
        footer={<div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => setReview(null)}>Keep current draft</Button>
          <Button type="button" onClick={() => applyPreset(review.next, review.lastVisit)}>Replace draft</Button>
        </div>}>
        <div className="grid gap-3 pb-4 sm:grid-cols-2">
          {[review.previous, review.next].map((rx, index) => (
            <section key={index} className={cn("min-w-0 rounded-xl border p-4", index ? "border-primary/40 bg-primary/5" : "border-border bg-muted/40")}>
              <p className="mb-3 text-sm font-bold [overflow-wrap:anywhere]">{index ? "After applying · " : ""}{rx.name}</p>
              <RxPresetPreview rx={rx} />
            </section>
          ))}
        </div>
      </Modal>
    )}
    {editingPreset && (
      <PresetEditor
        entry={editingPreset === "new" ? null : editingPreset}
        defaultDoctorId={card.doctorId}
        doctors={card.doctorId ? [{ id: card.doctorId, name: "the current doctor" }] : []}
        isOwner={isOwner}
        onClose={() => setEditingPreset(null)}
        onSaved={(row) => {
          setPresetSearch("");
          setPresetPickerOpen(true);
          setPreviewPresetId(row.id);
        }}
      />
    )}
    <Modal
      open={savingPreset}
      onClose={() => {
        if (!saveAsPreset.isPending) {
          setSavingPreset(false);
          setPresetName("");
        }
      }}
      title="Save as prescription"
      description="Name this regular Rx. Next time, tap it under Quick start to fill the visit."
      footer={
        <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            className="rounded-lg"
            disabled={saveAsPreset.isPending}
            onClick={() => {
              setSavingPreset(false);
              setPresetName("");
            }}
          >
            Cancel
          </Button>
          <Button
            type="button"
            className="gap-1.5 rounded-lg"
            loading={saveAsPreset.isPending}
            disabled={presetName.trim().length < 2}
            onClick={() => saveAsPreset.mutate(presetName.trim())}
          >
            <Check className="size-4" />
            Save prescription
          </Button>
        </div>
      }
    >
      <div className="pb-4">
        <label className="flex flex-col gap-1.5 text-[12.5px] font-semibold text-foreground">
          Name
          <input
            autoFocus
            value={presetName}
            maxLength={60}
            onChange={(e) => setPresetName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !saveAsPreset.isPending && presetName.trim().length >= 2) {
                e.preventDefault();
                saveAsPreset.mutate(presetName.trim());
              }
            }}
            placeholder="e.g. Viral fever — adult"
            className={cn(inputClass, "h-10 font-normal")}
          />
        </label>
        {isOwner && (
          <label className="mt-3 flex items-center gap-2 text-sm">
            <input type="checkbox" checked={sharePreset} onChange={e => setSharePreset(e.target.checked)} />
            Share with all doctors in this clinic
          </label>
        )}
        <p className="mt-2 text-xs text-muted-foreground">Remove patient details before saving a reusable prescription.</p>
        {saveAsPreset.isError && <p role="alert" className="mt-2 text-sm text-destructive">{saveAsPreset.error instanceof ApiError ? saveAsPreset.error.message : "Could not save prescription"}</p>}
      </div>
    </Modal>
    </>
  );
}

/** One numbered part of the writing side; the number turns into a tick once it is filled. */
function Step({ n, title, hint, done, action, children }: { n: number; title: string; hint?: string; done?: boolean; action?: ReactNode; children: ReactNode }) {
  return (
    <section aria-label={title} className="min-w-0 space-y-2">
      <div className="flex min-h-7 items-center gap-2">
        <span
          className={cn(
            "grid size-6 shrink-0 place-items-center rounded-full text-[12px] font-bold tabular-nums transition-colors",
            done ? "bg-success text-white" : "bg-primary/12 text-primary",
          )}
          aria-hidden
        >
          {done ? <Check className="size-3.5" strokeWidth={3} /> : n}
        </span>
        <h3 className="shrink-0 text-[14px] font-semibold text-foreground">{title}</h3>
        {hint ? <span className="min-w-0 truncate text-[12px] text-muted-foreground">{hint}</span> : null}
        {action ? <div className="ml-auto shrink-0">{action}</div> : null}
      </div>
      {children}
    </section>
  );
}

/** Diagnoses compare without case, extra spaces or a trailing dot (as the server groups them). */
function diagnosisKey(value: string) {
  return value.toLowerCase().replace(/\s+/g, " ").replace(/[.\s]+$/, "").trim();
}

const shortDay = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
