"use client";

import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import type { PrescriptionItem, QueueCard } from "@/api/queue/queue.api";
import { saveAppointmentPrescription } from "@/api/queue/queue.api";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2, Send, Check, Stethoscope, Sparkles, BookmarkPlus, History, FileText, X } from "lucide-react";
import { sessionQuery } from "@/api/auth/auth.api";
import { createRxTemplate, deleteRxTemplate, markRxTemplateUsed, rxHelpQuery, rxTemplatesQuery, type RxTemplate } from "@/api/rx/rx.api";
import { useState } from "react";
import { ApiError } from "@/api/client";
import { invalidateDeskQueries } from "@/api/desk/invalidate";

type PrescriptionModalProps = {
  card: QueueCard | null;
  onClose: () => void;
};

const COMMON_DRUGS = [
  { medicineName: "Tab. Paracetamol 650mg", dosage: "1 Tab", duration: "3 Days", instruction: "TDS (3x daily after food)" },
  { medicineName: "Tab. Pantoprazole 40mg", dosage: "1 Tab", duration: "7 Days", instruction: "OD (Empty stomach morning)" },
  { medicineName: "Tab. Amox-Clav 625mg", dosage: "1 Tab", duration: "5 Days", instruction: "BD (Twice daily after food)" },
  { medicineName: "Tab. Cetirizine 10mg", dosage: "1 Tab", duration: "5 Days", instruction: "HS (Bedtime after food)" },
  { medicineName: "Tab. Azithromycin 500mg", dosage: "1 Tab", duration: "3 Days", instruction: "OD (1 hour before food)" },
  { medicineName: "Syp. Cough Relief", dosage: "10 ml", duration: "5 Days", instruction: "TDS (Thrice daily)" },
];

export function PrescriptionModal({ card, onClose }: PrescriptionModalProps) {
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

  const [customMed, setCustomMed] = useState({
    medicineName: "",
    dosage: "1 Tab",
    duration: "5 Days",
    instruction: "BD (Twice daily after food)",
  });

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Templates (the doctor's own and the clinic's shared ones) and "repeat last Rx".
  const session = useQuery(sessionQuery);
  const isOwner = session.data?.role === "owner";
  const myDoctorId = session.data?.doctorId ?? null;
  const templates = useQuery({ ...rxTemplatesQuery(card?.doctorId), enabled: Boolean(card) });
  const help = useQuery({ ...rxHelpQuery(card?.id ?? ""), enabled: Boolean(card?.id) });
  const quickDrugs = help.data?.frequent.length ? help.data.frequent : COMMON_DRUGS;
  const [managing, setManaging] = useState(false);
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [templateName, setTemplateName] = useState("");
  const [shareTemplate, setShareTemplate] = useState(false);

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

  const handleAddCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customMed.medicineName.trim()) return;
    addMedicine({
      medicineName: customMed.medicineName.trim(),
      dosage: customMed.dosage.trim(),
      duration: customMed.duration.trim(),
      instruction: customMed.instruction.trim(),
    });
    setCustomMed({
      medicineName: "",
      dosage: "1 Tab",
      duration: "5 Days",
      instruction: "BD (Twice daily after food)",
    });
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!card) return;
      return saveAppointmentPrescription(card.id, {
        diagnosis: diagnosis.trim() || undefined,
        advice: advice.trim() || undefined,
        followUpDays: followUpDays && followUpDays > 0 ? followUpDays : undefined,
        medicines,
      });
    },
    onSuccess: async () => {
      await invalidateDeskQueries(queryClient);
      onClose();
    },
    onError: (err) => {
      setError(err instanceof ApiError ? err.message : "Failed to save prescription");
    },
  });

  if (!card) return null;

  return (
    <Modal open={Boolean(card)} onClose={onClose} title="1-Minute Digital Prescription (Rx)">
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

        {/* Quick Add Presets */}
        <div className="space-y-1.5">
          <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
            <Sparkles className="w-3.5 h-3.5 text-warning" />
            {help.data?.frequent.length ? "Your usual medicines:" : "Quick 1-Tap OPD Medicines:"}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {quickDrugs.map((drug) => (
              <button
                key={drug.medicineName}
                type="button"
                onClick={() => addMedicine(drug)}
                className="px-2.5 py-1 text-xs font-medium rounded-lg bg-slate-100 hover:bg-success/15 dark:bg-slate-800 text-slate-700 hover:text-success dark:text-slate-300 transition-colors border border-slate-200 dark:border-slate-700"
              >
                + {help.data?.frequent.length ? drug.medicineName : drug.medicineName.split(" ")[1]}
              </button>
            ))}
          </div>
        </div>

        {/* Add Custom Medicine Form */}
        <div className="p-3 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/40 space-y-2">
          <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Add Medicine</span>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input
              type="text"
              placeholder="Medicine Name (e.g. Tab. Dolo 650)"
              aria-label="Medicine name" value={customMed.medicineName}
              onChange={(e) => setCustomMed((prev) => ({ ...prev, medicineName: e.target.value }))}
              className="sm:col-span-2 px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
            <input
              type="text"
              placeholder="Dosage (1 Tab)"
              aria-label="Dosage" value={customMed.dosage}
              onChange={(e) => setCustomMed((prev) => ({ ...prev, dosage: e.target.value }))}
              className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
            <input
              type="text"
              placeholder="Duration (5 Days)"
              aria-label="Duration" value={customMed.duration}
              onChange={(e) => setCustomMed((prev) => ({ ...prev, duration: e.target.value }))}
              className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              placeholder="Timing/Instruction (e.g. Twice daily after meals)"
              aria-label="Medicine timing and instructions" value={customMed.instruction}
              onChange={(e) => setCustomMed((prev) => ({ ...prev, instruction: e.target.value }))}
              className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
            <Button
              type="button"
              onClick={handleAddCustom}
              className="shrink-0 text-xs px-3 py-1.5 h-auto bg-slate-800 hover:bg-slate-900 text-white"
            >
              <Plus className="w-3.5 h-3.5 mr-1" /> Add
            </Button>
          </div>
        </div>

        {/* Current Prescription List */}
        <div className="space-y-2">
          <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
            Prescribed Items ({medicines.length})
          </label>
          {medicines.length === 0 ? (
            <div className="p-4 text-center text-xs text-slate-400 bg-slate-50 dark:bg-slate-900/30 rounded-xl border border-dashed border-slate-200 dark:border-slate-800">
              No medicines added yet. Click a quick preset above or type custom.
            </div>
          ) : (
            <div className="space-y-1.5">
              {medicines.map((med, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs"
                >
                  <div className="space-y-0.5">
                    <div className="font-bold text-slate-900 dark:text-white">
                      {idx + 1}. {med.medicineName}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {med.dosage} · {med.duration} · {med.instruction}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeMedicine(idx)}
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
          <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
            General Advice & Lab Instructions
          </label>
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

        {/* Footer actions */}
        <div className="flex items-center justify-between pt-3 border-t border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-1.5 text-[11px] text-success">
            <Send className="w-3 h-3" />
            <span>Auto-sends Rx summary to patient on WhatsApp</span>
          </div>
          <div className="flex items-center gap-2">
            <Button type="button" variant="ghost" onClick={onClose} disabled={saveMutation.isPending}>
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => saveMutation.mutate()}
              disabled={saveMutation.isPending}
              className="gap-2 bg-success hover:bg-success text-white font-semibold shadow-md"
            >
              <Check className="w-4 h-4" />
              {saveMutation.isPending ? "Saving..." : "Save & Send Rx"}
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
