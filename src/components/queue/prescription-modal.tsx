"use client";

import { DictateButton } from "@/features/patients/components/patient-extras";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import type { PrescriptionItem, QueueCard } from "@/api/queue/queue.api";
import { saveAppointmentPrescription } from "@/api/queue/queue.api";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2, Send, Check, Stethoscope, Sparkles, BookmarkPlus, History, FileText, X, AlertTriangle, BellRing } from "lucide-react";
import { DOSE_TIMES, dosePlan } from "@/lib/dose-schedule";
import { patientHistoryQuery } from "@/api/patients/patients.api";
import { allergyClashes } from "@/lib/allergy";
import { cn } from "@/lib/utils";
import { MedicineComposer, itemToDraft } from "./medicine-composer";
import { sessionQuery } from "@/api/auth/auth.api";
import { createRxTemplate, deleteRxTemplate, markRxTemplateUsed, rxHelpQuery, rxTemplatesQuery, type RxTemplate } from "@/api/rx/rx.api";
import { useCallback, useRef, useState } from "react";
import { ApiError } from "@/api/client";
import { toast } from "@/components/ui/toaster";
import { invalidateDeskQueries } from "@/api/desk/invalidate";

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
  const [diagnosis, setDiagnosis] = useState(card?.digitalRx?.diagnosis || "");
  const [advice, setAdvice] = useState(card?.digitalRx?.advice || "");
  const [followUpDays, setFollowUpDays] = useState<number | undefined>(
    card?.digitalRx?.followUpDays ?? (card?.followUpDate ? 5 : undefined)
  );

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
  const clashCount = clashes.filter((list) => list.length > 0).length;
  // The dose lines on the PDF also in the patient's language; Hindi if they chose Hindi on WhatsApp.
  const [language, setLanguage] = useState<"en" | "hi" | "gu" | null>(card?.digitalRx?.language ?? null);
  const rxLanguage = language ?? (patientHistory.data?.patient.language === "hi" ? "hi" : "en");
  const [clashOk, setClashOk] = useState(false);

  // Templates (the doctor's own and the clinic's shared ones) and "repeat last Rx".
  const session = useQuery(sessionQuery);
  const isOwner = session.data?.role === "owner";
  const myDoctorId = session.data?.doctorId ?? null;
  const templates = useQuery({ ...rxTemplatesQuery(card?.doctorId), enabled: Boolean(card) });
  const help = useQuery({ ...rxHelpQuery(card?.id ?? ""), enabled: Boolean(card?.id) });
  const quickDrugs = help.data?.frequent ?? [];
  const [managing, setManaging] = useState(false);
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [templateName, setTemplateName] = useState("");
  const [shareTemplate, setShareTemplate] = useState(false);
  // Medicine-time reminders on WhatsApp: only when the clinic has the add-on on.
  const doseAddOn = session.data?.clinic?.automation?.doseReminders === true;
  const [doseOn, setDoseOn] = useState(card?.digitalRx?.doseReminders === true);
  const dose = dosePlan(medicines);

  // A medicine picked in the box above the list but not added with "Add": saving includes it,
  // so a doctor who picks a medicine and taps Save does not lose it.
  const pending = useRef<PrescriptionItem | null>(null);
  const onPending = useCallback((item: PrescriptionItem | null) => {
    pending.current = item;
  }, []);
  const withPending = () => {
    const item = pending.current;
    if (!item) return medicines;
    if (editingIndex !== null && medicines[editingIndex]) return medicines.map((row, index) => (index === editingIndex ? item : row));
    return [...medicines, item];
  };

  const addMedicine = (item: PrescriptionItem) => {
    setMedicines((prev) => [...prev, item]);
  };

  /** Fills the prescription: the diagnosis, advice and follow-up it has, and its medicines not already listed. */
  const applyRx = (rx: { diagnosis?: string | null; advice?: string | null; followUpDays?: number | null; medicines: PrescriptionItem[] }, label: string) => {
    if (rx.diagnosis) setDiagnosis(rx.diagnosis);
    if (rx.advice) setAdvice(rx.advice);
    if (rx.followUpDays) setFollowUpDays(rx.followUpDays);
    setMedicines((prev) => {
      const have = new Set(prev.map((item) => item.medicineName.trim().toLowerCase()));
      return [...prev, ...rx.medicines.filter((item) => !have.has(item.medicineName.trim().toLowerCase()))];
    });
    setNotice(`${label} added. Check doses before saving.`);
  };

  const applyTemplate = (template: RxTemplate) => {
    applyRx(template, `"${template.name}"`);
    void markRxTemplateUsed(template.id).catch(() => undefined);
  };

  const saveTemplate = useMutation({
    mutationFn: () =>
      createRxTemplate({
        name: templateName.trim(),
        diagnosis: diagnosis.trim() || null,
        advice: advice.trim() || null,
        followUpDays: followUpDays && followUpDays > 0 ? followUpDays : null,
        medicines,
        ...(isOwner ? (shareTemplate ? { shared: true } : { doctorId: card?.doctorId ?? null }) : {}),
      }),
    onSuccess: async (made) => {
      setSavingTemplate(false);
      setTemplateName("");
      setNotice(`Saved as template "${made.name}".`);
      await queryClient.invalidateQueries({ queryKey: ["rx-templates"] });
    },
    onError: (err) => setError(err instanceof ApiError ? err.message : "Could not save the template"),
  });

  const removeTemplate = useMutation({
    mutationFn: (id: string) => deleteRxTemplate(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["rx-templates"] });
    },
    onError: (err) => setError(err instanceof ApiError ? err.message : "Could not delete the template"),
  });
  const canChange = (template: RxTemplate) => isOwner || (template.doctorId !== null && template.doctorId === myDoctorId);

  const removeMedicine = (index: number) => {
    setMedicines((prev) => prev.filter((_, i) => i !== index));
  };

  const saveLine = (item: PrescriptionItem) => {
    if (editingIndex !== null) {
      setMedicines((prev) => prev.map((row, index) => (index === editingIndex ? item : row)));
      setEditingIndex(null);
    } else {
      addMedicine(item);
    }
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!card) return;
      const finalMedicines = withPending();
      if (finalMedicines.length === 0 && !diagnosis.trim() && !advice.trim()) {
        throw new ApiError("Add at least one medicine, a diagnosis or advice before saving.", 400);
      }
      return saveAppointmentPrescription(card.id, {
        diagnosis: diagnosis.trim() || undefined,
        advice: advice.trim() || undefined,
        followUpDays: followUpDays && followUpDays > 0 ? followUpDays : undefined,
        medicines: finalMedicines,
        language: rxLanguage,
        doseReminders: doseAddOn && doseOn && dosePlan(finalMedicines).rows.length > 0,
      });
    },
    onSuccess: async () => {
      await invalidateDeskQueries(queryClient);
      toast.success(editingSaved ? "Prescription updated." : "Prescription saved.");
      onClose();
    },
    onError: (err) => {
      setError(err instanceof ApiError ? err.message : "Failed to save prescription");
    },
  });

  if (!card) return null;

  return (
    <Modal open={Boolean(card)} onClose={onClose} title="Prescription" size="lg">
      <div className="space-y-4 max-h-[80vh] overflow-y-auto pr-1">
        {/* Patient banner */}
        <div className="flex items-center justify-between p-3 rounded-xl bg-slate-100 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60">
          <div>
            <div className="text-sm font-bold text-slate-900 dark:text-white">
              {card.patientName}
            </div>
            <div className="text-xs text-slate-500">
              Token #{card.tokenNo} · {card.age ? `${card.age} yrs` : "Age -"} · {card.gender || "Sex -"}
            </div>
          </div>
          <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-success/15 text-success text-xs font-semibold">
            <Stethoscope className="w-3.5 h-3.5" />
            Digital Rx
          </span>
        </div>

        {allergies.length ? (
          <div className="flex items-start gap-2 rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs font-semibold text-destructive">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <span>Allergic to: {allergies.join(", ")}</span>
          </div>
        ) : null}

        {error && (
          <div className="p-3 text-xs text-destructive bg-destructive/10 border border-destructive/30 rounded-xl">
            {error}
          </div>
        )}

        {notice && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-success/30 bg-success/10 p-2.5 text-xs text-success">
            <span>{notice}</span>
            <button type="button" aria-label="Hide message" onClick={() => setNotice("")} className="rounded p-0.5 hover:bg-success/15">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Repeat the patient's last prescription */}
        {help.data?.last ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-info/30 bg-info/5 p-3">
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100">
                <History className="h-3.5 w-3.5 text-info" />
                Last prescription · {help.data.last.visitDate.split("-").reverse().join("/")}
                {help.data.last.doctorName ? ` · ${help.data.last.doctorName}` : ""}
              </p>
              <p className="mt-0.5 truncate text-[11px] text-slate-500">
                {help.data.last.rx.diagnosis ? `${help.data.last.rx.diagnosis} · ` : ""}
                {help.data.last.rx.medicines.map((item) => item.medicineName).join(", ")}
              </p>
            </div>
            <Button type="button" size="sm" variant="outline" className="h-8 shrink-0 text-xs" onClick={() => applyRx(help.data!.last!.rx, "Last prescription")}>
              Repeat last Rx
            </Button>
          </div>
        ) : null}

        {/* Templates */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <FileText className="h-3.5 w-3.5 text-info" />
              Templates
            </div>
            {templates.data?.templates.some(canChange) ? (
              <button type="button" onClick={() => setManaging((value) => !value)} className="text-[11px] font-semibold text-info hover:underline">
                {managing ? "Done" : "Edit"}
              </button>
            ) : null}
          </div>
          {templates.data && templates.data.templates.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {templates.data.templates.map((template) => (
                <span key={template.id} className="inline-flex items-center overflow-hidden rounded-lg border border-info/30 bg-info/5">
                  <button
                    type="button"
                    disabled={managing}
                    onClick={() => applyTemplate(template)}
                    title={template.medicines.map((item) => item.medicineName).join(", ")}
                    className="px-2.5 py-1 text-xs font-semibold text-info hover:bg-info/10 disabled:opacity-60"
                  >
                    {template.name}
                    {template.doctorId === null ? <span className="ml-1 text-[10px] font-normal text-slate-500">(clinic)</span> : null}
                  </button>
                  {managing && canChange(template) ? (
                    <button
                      type="button"
                      aria-label={`Delete template ${template.name}`}
                      disabled={removeTemplate.isPending}
                      onClick={() => removeTemplate.mutate(template.id)}
                      className="border-l border-info/30 px-1.5 py-1 text-destructive hover:bg-destructive/10"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  ) : null}
                </span>
              ))}
            </div>
          ) : (
            <p className="text-[11px] text-slate-500">
              No templates yet. Write a prescription you give often, then tap <b>Save as template</b> below.
            </p>
          )}
        </div>

        {/* Diagnosis */}
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
            Diagnosis / Clinical Impression
          </label>
          <input
            type="text"
            placeholder="e.g. Acute Viral Bronchitis / URI, Hypertension Stage 1"
            aria-label="Diagnosis or clinical impression" value={diagnosis}
            onChange={(e) => setDiagnosis(e.target.value)}
            className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-hidden focus:ring-2 focus:ring-success"
          />
        </div>

        {quickDrugs.length ? (
          <div className="space-y-1.5">
            <div className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <Sparkles className="h-3.5 w-3.5 text-warning" />
              Your usual medicines (one tap adds the same dose)
            </div>
            <div className="flex flex-wrap gap-1.5">
              {quickDrugs.map((drug) => (
                <button
                  key={drug.medicineName}
                  type="button"
                  onClick={() => addMedicine(drug)}
                  title={allergyClashes(drug.medicineName, allergies).length ? `May clash with: ${allergyClashes(drug.medicineName, allergies).join(", ")}` : [drug.dosage, drug.instruction, drug.duration].filter(Boolean).join(" · ")}
                  className={cn(
                    "rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors",
                    allergyClashes(drug.medicineName, allergies).length
                      ? "border-destructive/40 bg-destructive/10 text-destructive"
                      : "border-slate-200 bg-slate-100 text-slate-700 hover:bg-success/15 hover:text-success dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300",
                  )}
                >
                  + {drug.medicineName}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        <MedicineComposer
          key={editingIndex ?? "new"}
          frequent={quickDrugs}
          allergies={allergies}
          editing={editingIndex !== null && medicines[editingIndex] ? itemToDraft(medicines[editingIndex]) : null}
          onSave={saveLine}
          onCancelEdit={() => setEditingIndex(null)}
          onPending={onPending}
          autoFocus={focusMedicine}
        />

        {/* Current Prescription List */}
        <div className="space-y-2">
          <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
            Prescribed Items ({medicines.length})
          </label>
          {medicines.length === 0 ? (
            <div className="p-4 text-center text-xs text-slate-400 bg-slate-50 dark:bg-slate-900/30 rounded-xl border border-dashed border-slate-200 dark:border-slate-800">
              No medicines yet. Search one above, or tap one of your usual medicines.
            </div>
          ) : (
            <div className="space-y-1.5">
              {medicines.map((med, idx) => (
                <div
                  key={idx}
                  className={cn(
                    "flex items-center justify-between p-2.5 rounded-lg border text-xs",
                    clashes[idx]?.length
                      ? "border-destructive/50 bg-destructive/5"
                      : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900",
                  )}
                >
                  <button type="button" onClick={() => setEditingIndex(idx)} className="min-w-0 flex-1 space-y-0.5 text-left" title="Change this medicine">
                    <div className="flex items-center gap-1.5 font-bold text-slate-900 dark:text-white">
                      {idx + 1}. {med.medicineName}
                      {editingIndex === idx ? <span className="rounded-full bg-primary/15 px-1.5 text-[10px] font-semibold text-primary">Changing</span> : null}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {med.dosage} · {med.duration} · {med.instruction}
                    </div>
                    {clashes[idx]?.length ? (
                      <div className="flex items-center gap-1 text-[11px] font-semibold text-destructive">
                        <AlertTriangle className="size-3" />
                        May clash with allergy: {clashes[idx].join(", ")}
                      </div>
                    ) : null}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (editingIndex === idx) setEditingIndex(null);
                      removeMedicine(idx);
                    }}
                    aria-label={`Remove ${med.medicineName}`}
                    className="p-1 rounded-md text-destructive hover:bg-destructive/10"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Advice / Instructions */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              General Advice & Lab Instructions
            </label>
            <DictateButton onText={(spoken) => setAdvice((current) => (current ? `${current.replace(/\s+$/, "")} ${spoken}` : spoken))} />
          </div>
          <textarea
            rows={2}
            placeholder="e.g. Plenty of oral fluids, steam inhalation 2x daily. Avoid cold beverages."
            aria-label="General advice and lab instructions" value={advice}
            onChange={(e) => setAdvice(e.target.value)}
            className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-hidden focus:ring-2 focus:ring-success"
          />
        </div>

        {/* Follow-up Days selector */}
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
            Follow-Up Visit In
          </label>
          <div className="flex gap-2">
            {[3, 5, 7, 14].map((d) => (
              <button
                key={d}
                type="button"
                aria-pressed={followUpDays === d}
                onClick={() => setFollowUpDays(followUpDays === d ? undefined : d)}
                className={`px-3 py-1.5 text-xs rounded-lg font-semibold transition-all border ${
                  followUpDays === d
                    ? "bg-info border-info text-white shadow-xs"
                    : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100"
                }`}
              >
                {d} Days
              </button>
            ))}
          </div>
        </div>

        {doseAddOn && medicines.length > 0 ? (
          <div className={cn("rounded-xl border p-3 text-xs", doseOn && dose.rows.length ? "border-success/40 bg-success/5" : "border-border/70 bg-muted/20")}>
            <label className="flex items-start gap-2.5">
              <input
                type="checkbox"
                className="mt-0.5 size-4 accent-[var(--success)]"
                checked={doseOn && dose.rows.length > 0}
                disabled={dose.rows.length === 0}
                onChange={(event) => setDoseOn(event.target.checked)}
              />
              <span className="min-w-0">
                <span className="flex items-center gap-1.5 font-semibold text-foreground">
                  <BellRing className="size-3.5 text-success" />
                  Remind the patient at each medicine time on WhatsApp
                </span>
                {dose.rows.length ? (
                  <span className="mt-1 block text-muted-foreground">
                    {dose.times.map((slot) => `${slot.charAt(0).toUpperCase()}${slot.slice(1)} ${DOSE_TIMES[slot]}`).join(" · ")} for {dose.days} {dose.days === 1 ? "day" : "days"}. About {dose.messages} messages from
                    the clinic&apos;s credits. The patient can reply STOP.
                  </span>
                ) : (
                  <span className="mt-1 block text-muted-foreground">Add a dose pattern (like 1-0-1) and the number of days to a medicine to use this.</span>
                )}
                {dose.rows.length && dose.skipped.length ? (
                  <span className="mt-0.5 block text-warning">No reminder for {dose.skipped.join(", ")}: no clear dose times or days.</span>
                ) : null}
              </span>
            </label>
          </div>
        ) : null}

        {/* Save the current prescription as a template */}
        {savingTemplate ? (
          <div className="space-y-2 rounded-xl border border-info/30 bg-info/5 p-3">
            <div className="flex flex-wrap gap-2">
              <input
                autoFocus
                type="text"
                placeholder="Template name, e.g. Viral fever"
                aria-label="Template name"
                value={templateName}
                maxLength={60}
                onChange={(e) => setTemplateName(e.target.value)}
                className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
              <Button
                type="button"
                size="sm"
                className="h-8 text-xs"
                disabled={templateName.trim().length < 2 || saveTemplate.isPending}
                onClick={() => saveTemplate.mutate()}
              >
                {saveTemplate.isPending ? "Saving…" : "Save template"}
              </Button>
              <Button type="button" size="sm" variant="ghost" className="h-8 text-xs" onClick={() => setSavingTemplate(false)}>
                Cancel
              </Button>
            </div>
            {isOwner ? (
              <label className="flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                <input type="checkbox" checked={shareTemplate} onChange={(e) => setShareTemplate(e.target.checked)} />
                Share with every doctor of the clinic
              </label>
            ) : null}
            <p className="text-[11px] text-slate-500">Saves the diagnosis, medicines, advice and follow-up as they are now. No patient details are saved.</p>
          </div>
        ) : (
          <button
            type="button"
            disabled={medicines.length === 0 && !diagnosis.trim() && !advice.trim()}
            onClick={() => {
              setTemplateName(diagnosis.trim().slice(0, 60));
              setSavingTemplate(true);
            }}
            className="flex items-center gap-1.5 text-xs font-semibold text-info hover:underline disabled:opacity-40 disabled:no-underline"
          >
            <BookmarkPlus className="h-3.5 w-3.5" />
            Save as template
          </button>
        )}

        {clashCount > 0 ? (
          <label className="flex items-start gap-2 rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-xs font-semibold text-destructive">
            <input type="checkbox" checked={clashOk} onChange={(e) => setClashOk(e.target.checked)} className="mt-0.5 size-4 accent-[var(--destructive)]" />
            <span>
              {clashCount === 1 ? "1 medicine matches" : `${clashCount} medicines match`} the patient&apos;s allergies. I have checked and want to
              prescribe anyway.
            </span>
          </label>
        ) : null}

        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border/70 bg-muted/20 px-3 py-2.5">
          <span className="text-xs font-semibold text-foreground">Dose lines for the patient also in</span>
          {(
            [
              ["en", "English only"],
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
                "rounded-lg border px-2.5 py-1 text-xs font-semibold",
                rxLanguage === value ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background hover:border-primary/40",
              )}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Footer actions */}
        <div className="flex items-center justify-between pt-3 border-t border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-1.5 text-[11px] text-success">
            <Send className="w-3 h-3" />
            <span>{editingSaved ? "The patient gets the updated prescription on WhatsApp" : "Auto-sends Rx summary to patient on WhatsApp"}</span>
          </div>
          <div className="flex items-center gap-2">
            <Button type="button" variant="ghost" onClick={onClose} disabled={saveMutation.isPending}>
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => saveMutation.mutate()}
              disabled={saveMutation.isPending || (clashCount > 0 && !clashOk)}
              className="gap-2 bg-success hover:bg-success text-white font-semibold shadow-md"
            >
              <Check className="w-4 h-4" />
              {saveMutation.isPending ? "Saving..." : editingSaved ? "Save changes" : "Save & Send Rx"}
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
