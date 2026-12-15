"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { useRouter, useSearchParams } from "next/navigation";
import { doctorsQuery } from "@/api/doctors/doctors.api";
import { Page } from "@/components/shell/page";
import { api, ApiError } from "@/api/client";
import type { PrescriptionItem } from "@/api/queue/queue.api";
import {
  createRxTemplate,
  deleteRxTemplate,
  rxLibraryQuery,
  rxTemplatesQuery,
  updateRxTemplate,
  type RxTemplate,
  type RxTemplateInput,
} from "@/api/rx/rx.api";
import { MedicineComposer, itemToDraft } from "@/components/queue/medicine-composer";
import { Button } from "@/components/ui/button";
import { inputClass, textareaClass } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { SearchInput } from "@/components/ui/search-input";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toaster";
import { DEFAULT_RX_COLOR, RxColor } from "./rx-color";
import { PrescriptionSheet } from "@/features/rx/rx-preset-preview";
import { COMMON_DIAGNOSES } from "@/lib/diagnoses";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Check, Download, Eye, FileStack, Pencil, Plus, Trash2, Users, X } from "lucide-react";
import { useMemo, useState } from "react";

type Doctor = { id: string; name: string; qualification?: string | null; registrationNumber?: string | null };
function credentials(doctor?: Doctor) {
  return [doctor?.qualification, doctor?.registrationNumber && "Reg. No. " + doctor.registrationNumber].filter(Boolean).join(" · ");
}

/**
 * Named full prescriptions (diagnosis + medicines + advice + follow-up) the doctor reuses
 * on Doctor Desk. Backed by /rx-templates.
 */
export function RxPresetsSection({
  isOwner,
  myDoctorId,
  doctors,
  clinicName,
  filterDoctorId,
}: {
  isOwner: boolean;
  myDoctorId: string | null;
  doctors: Doctor[];
  /** Owner filter from the page header: all | shared | doctorId. */
  clinicName?: string;
  filterDoctorId: string;
}) {
  const queryClient = useQueryClient();
  const templates = useQuery(rxTemplatesQuery());
  const [search, setSearch] = useState("");
  const router = useRouter();
  function openEditor(row: RxTemplate | "new") {
    const params = new URLSearchParams();
    if (row !== "new") params.set("id", row.id);
    else if (isOwner && filterDoctorId !== "all") params.set("for", filterDoctorId);
    router.push("/app/rx-library/editor" + (params.size ? "?" + params.toString() : ""));
  }
  const [deleting, setDeleting] = useState<RxTemplate | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  const canChange = (row: RxTemplate) => isOwner || (row.doctorId !== null && row.doctorId === myDoctorId);
  const ownerLabel = (row: RxTemplate) =>
    row.doctorId === null ? "All doctors" : isOwner ? (doctors.find((d) => d.id === row.doctorId)?.name ?? "A doctor") : null;

  const rows = useMemo(() => {
    const list = templates.data?.templates ?? [];
    const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return list.filter((row) => {
      if (filterDoctorId === "shared" && row.doctorId !== null) return false;
      if (filterDoctorId !== "all" && filterDoctorId !== "shared" && row.doctorId !== filterDoctorId) return false;
      const text = `${row.name} ${row.diagnosis ?? ""} ${row.medicines.map((m) => m.medicineName).join(" ")}`.toLowerCase();
      return words.every((word) => text.includes(word));
    });
  }, [templates.data?.templates, search, filterDoctorId]);

  const session = useQuery(sessionQuery);
  const selected = rows.find(row => row.id === openId);
  const remove = useMutation({
    mutationFn: (id: string) => deleteRxTemplate(id),
    onSuccess: async () => {
      toast.success(`"${deleting?.name ?? "Preset"}" removed.`);
      setDeleting(null);
      await queryClient.invalidateQueries({ queryKey: ["rx-templates"] });
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : "Could not delete"),
  });

  return (
    <>
      <div className="flex flex-wrap items-center gap-2 border-b border-border/70 px-3 py-3 sm:px-4">
        <SearchInput value={search} onChange={setSearch} placeholder="Search your prescriptions" className="basis-full sm:basis-0" />
        <Button type="button" className="h-[38px] gap-1.5 rounded-lg max-sm:ml-auto" onClick={() => openEditor("new")}>
          <Plus className="size-4" />
          Add prescription
        </Button>
      </div>

      {templates.isPending ? (
        <div className="space-y-2 p-4">
          {[0, 1, 2].map((row) => (
            <Skeleton key={row} className="h-14 rounded-lg" />
          ))}
        </div>
      ) : templates.isError ? (
        <p className="p-6 text-sm text-muted-foreground">{templates.error instanceof ApiError ? templates.error.message : "Could not load prescriptions."}</p>
      ) : !(templates.data?.templates.length) ? (
        <div className="flex flex-col items-center gap-2 px-4 py-14 text-center">
          <span className="grid size-11 place-items-center rounded-xl bg-primary/10 text-primary">
            <FileStack className="size-5" />
          </span>
          <p className="text-[15px] font-semibold">Your regular prescriptions</p>
          <p className="max-w-md text-[13px] text-muted-foreground">
            Save a full prescription once — diagnosis, medicines, advice and follow-up. On Doctor Desk, preview and one tap loads it as the base.
          </p>
          <Button type="button" className="mt-2 h-9 gap-1.5 rounded-lg" onClick={() => openEditor("new")}>
            <Plus className="size-4" />
            Add first prescription
          </Button>
        </div>
      ) : !rows.length ? (
        <p className="px-4 py-10 text-center text-[13px] text-muted-foreground">Nothing matches.</p>
      ) : (
        <table className="w-full table-fixed text-left text-[13px]" aria-label="Saved prescriptions">
          <thead className="border-b border-border bg-muted/60 text-xs font-semibold text-muted-foreground">
            <tr>
              <th className="hidden w-12 px-3 py-3 text-center sm:table-cell">No.</th>
              <th className="px-3 py-3">Prescription</th>
              <th className="hidden w-[19%] px-2 py-3 md:table-cell">Diagnosis</th>
              <th className="hidden w-[16%] px-2 py-3 xl:table-cell">Medicines</th>
              <th className="hidden w-24 px-2 py-3 lg:table-cell">Follow-up</th>
              <th className="hidden w-[16%] px-2 py-3 sm:table-cell">Who uses it</th>
              <th className="w-[7.5rem] py-3 pr-3 text-right sm:w-36 xl:w-56 xl:pr-5">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {rows.map((row, index) => {
              const audience = ownerLabel(row) || "Personal";
              const count = row.medicines.length;
              const followUp = row.followUpDays ? row.followUpDays + (row.followUpDays === 1 ? " day" : " days") : "—";
              const editable = canChange(row);
              return (
                <tr key={row.id} className="transition-colors hover:bg-muted/35">
                  <td className="hidden text-center tabular-nums text-muted-foreground sm:table-cell">{index + 1}</td>
                  <th scope="row" className="px-3 py-3 font-normal [overflow-wrap:anywhere]">
                    <button type="button" aria-haspopup="dialog" onClick={() => setOpenId(row.id)}
                      className="text-left text-sm font-semibold hover:text-primary hover:underline">{row.name}</button>
                    <p className="text-xs text-muted-foreground md:hidden">{row.diagnosis}</p>
                    <p className="mt-1 text-xs text-muted-foreground xl:hidden">
                      {count} {count === 1 ? "medicine" : "medicines"}
                      {row.followUpDays ? <span className="lg:hidden"> · Follow-up in {followUp}</span> : null}
                    </p>
                    <span className="mt-1 block text-xs font-medium text-primary sm:hidden">{audience}</span>
                  </th>
                  <td className="hidden px-2 py-3 [overflow-wrap:anywhere] md:table-cell">{row.diagnosis || "—"}</td>
                  <td className="hidden px-2 py-3 xl:table-cell">
                    <p className="truncate" title={row.medicines.map(item => item.medicineName).join(", ")}>{row.medicines[0]?.medicineName || "—"}</p>
                    {count > 1 && <span className="text-xs text-muted-foreground">+{count - 1} more</span>}
                  </td>
                  <td className="hidden px-2 py-3 tabular-nums lg:table-cell">{followUp}</td>
                  <td className="hidden px-2 py-3 sm:table-cell">
                    <span className="inline-flex items-center gap-1 rounded-md bg-primary/5 px-2 py-1 text-xs font-medium text-primary [overflow-wrap:anywhere]">
                      {row.doctorId === null && <Users className="size-3.5 shrink-0" />}{audience}
                    </span>
                  </td>
                  <td className="pr-1 sm:pr-3">
                    <div className="flex items-center justify-end">
                      <button type="button" aria-label={`Preview ${row.name}`} title="Preview" aria-haspopup="dialog" onClick={() => setOpenId(row.id)}
                        className="inline-flex h-10 min-w-9 items-center justify-center gap-1.5 rounded-lg hover:bg-muted xl:px-2">
                        <Eye className="size-4" /><span className="hidden xl:inline">Preview</span>
                      </button>
                      <button type="button" onClick={() => openEditor(row)}
                        aria-label={editable ? `Edit ${row.name}` : "Edit a copy"} title={editable ? "Edit" : "Edit a copy"}
                        className="inline-flex h-10 min-w-9 items-center justify-center gap-1.5 rounded-lg font-semibold text-primary hover:bg-primary/10 xl:px-2">
                        <Pencil className="size-4" /><span className="hidden xl:inline">{editable ? "Edit" : "Edit a copy"}</span>
                      </button>
                      {editable && (
                        <button type="button" onClick={() => setDeleting(row)} aria-label={`Delete ${row.name}`} title="Delete"
                          className="grid h-10 min-w-9 place-items-center rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive">
                          <Trash2 className="size-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}

      {selected && (
        <Modal open title="Prescription preview" description={selected.name} onClose={() => setOpenId(null)}
          footer={<div className="flex flex-wrap items-center justify-end gap-2">
            <PdfButton input={selected} />
            <Button type="button" className="h-9 gap-2 rounded-lg" onClick={() => openEditor(selected)}>
              <Pencil className="size-3.5" />{canChange(selected) ? "Edit prescription" : "Edit a copy"}
            </Button>
          </div>}>
          <section aria-label="Prescription preview" className="pb-3">
            <PrescriptionSheet rx={selected} clinic={clinicName} contact={[session.data?.clinic?.address, session.data?.clinic?.phone].filter(Boolean).join(" · ")} credentials={credentials(doctors.find(d => d.id === selected.doctorId))} doctor={selected.doctorId ? (doctors.find(d => d.id === selected.doctorId)?.name ?? (!isOwner ? session.data?.name : undefined)) : undefined} />
          </section>
        </Modal>
      )}

      <Modal
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        title="Delete this prescription?"
        description={deleting ? `"${deleting.name}" leaves your list. Visits already written stay as they are.` : undefined}
        footer={
          <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" className="rounded-lg" onClick={() => setDeleting(null)}>
              Keep it
            </Button>
            <Button type="button" variant="destructive" className="rounded-lg" loading={remove.isPending} onClick={() => deleting && remove.mutate(deleting.id)}>
              Delete
            </Button>
          </div>
        }
      >
        <div className="pb-2" />
      </Modal>
    </>
  );
}

function PdfButton({ input, disabled }: { input: RxTemplateInput; disabled?: boolean }) {
  const download = useMutation({
    mutationFn: async () => {
      const { accentColor, name, diagnosis, advice, followUpDays, medicines, doctorId } = input;
      const { data } = await api.post("/rx-templates/preview.pdf", {
        accentColor, name, diagnosis, advice, followUpDays, medicines, doctorId,
      }, { responseType: "blob" });
      const url = URL.createObjectURL(data);
      const link = document.createElement("a");
      link.href = url;
      link.download = "prescription-preview.pdf";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    },
    onError: () => toast.error("Could not download the PDF. Check the prescription and try again."),
  });
  return (
    <Button type="button" variant="outline" className="h-9 shrink-0 gap-1.5 rounded-lg text-xs"
      disabled={disabled || download.isPending} onClick={() => download.mutate()}>
      <Download className="size-4" />{download.isPending ? "Preparing…" : "PDF"}
    </Button>
  );
}

export function PrescriptionEditorPage() {
  const router = useRouter();
  const params = useSearchParams();
  const id = params.get("id");
  const target = params.get("for");
  const session = useQuery(sessionQuery);
  const isOwner = session.data?.role === "owner";
  const doctors = useQuery({ ...doctorsQuery, enabled: isOwner });
  const presets = useQuery({ ...rxTemplatesQuery(), enabled: Boolean(id) });
  const close = () => router.replace("/app/rx-library");
  if (session.isPending || (isOwner && doctors.isPending) || (id && presets.isPending)) return <Page><Skeleton className="h-64" /></Page>;
  const entry = presets.data?.templates.find(row => row.id === id) ?? null;
  const active = (doctors.data ?? []).filter(row => row.isActive || row.id === entry?.doctorId);
  const solo = active.length === 1 && active[0]?.id === session.data?.doctorId;
  const defaultId = target === "shared" ? null : target || (solo ? session.data?.doctorId : null);
  if ((id && !entry) || (isOwner && (doctors.isError || (defaultId && !active.some(d => d.id === defaultId)))) ||
      (!isOwner && session.data?.role !== "doctor")) {
    return <Page><p>Could not load the prescription or doctor.</p><Button onClick={close}>Back to library</Button></Page>;
  }
  return <Page className="min-h-0 overflow-hidden"><PresetEditor key={id || "new"} standalone entry={entry} doctors={active}
    defaultDoctorId={defaultId} isOwner={isOwner} onClose={close} /></Page>;
}

/** Full add/edit: form + live preview. Medicines reorder, edit with saved-list search. */
export function PresetEditor({
  standalone = false,
  entry,
  isOwner,
  doctors,
  defaultDoctorId,
  onSaved,
  onClose,
}: {
  standalone?: boolean;
  entry: RxTemplate | null;
  isOwner: boolean;
  doctors?: Doctor[];
  defaultDoctorId?: string | null;
  onSaved?: (row: RxTemplate) => void;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const session = useQuery(sessionQuery);
  const library = useQuery(rxLibraryQuery());
  const savedMedicines = (library.data?.medicines ?? []).flatMap((row) => (row.item ? [row.item] : []));

  const copy = !isOwner && entry?.doctorId === null;
  const updating = entry && !copy;
  const [showPreview, setShowPreview] = useState(false);
  const [accentColor, setAccentColor] = useState(entry?.accentColor ?? DEFAULT_RX_COLOR);
  const [name, setName] = useState(copy ? entry.name.slice(0, 53) + " (copy)" : entry?.name ?? "");
  const [diagnosis, setDiagnosis] = useState(entry?.diagnosis ?? "");
  const [diagnosisOpen, setDiagnosisOpen] = useState(false);
  const [advice, setAdvice] = useState(entry?.advice ?? "");
  const [followUpDays, setFollowUpDays] = useState<number | undefined>(entry?.followUpDays ?? undefined);
  const [medicines, setMedicines] = useState<PrescriptionItem[]>(entry?.medicines ?? []);
  const [pendingMedicine, setPendingMedicine] = useState<PrescriptionItem | null>(null);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [whose, setWhose] = useState(entry ? (entry.doctorId ?? "") : (defaultDoctorId ?? ""));
  const [error, setError] = useState("");

  const draftPreview = {
    accentColor,
    name: name.trim() || "Untitled",
    diagnosis: diagnosis.trim() || null,
    advice: advice.trim() || null,
    followUpDays: followUpDays && followUpDays > 0 ? followUpDays : null,
    medicines: pendingMedicine
      ? editingIndex === null ? [...medicines, pendingMedicine] : medicines.map((item, i) => i === editingIndex ? pendingMedicine : item)
      : medicines,
    useCount: entry?.useCount ?? 0,
  };

  const dxTyped = diagnosis.trim().toLowerCase();
  const dxSuggestions = dxTyped
    ? COMMON_DIAGNOSES.filter((d) => d.toLowerCase().includes(dxTyped)).slice(0, 8)
    : COMMON_DIAGNOSES.slice(0, 8);

  const save = useMutation({
    mutationFn: () => {
      const input = {
        accentColor,
        name: name.trim(),
        diagnosis: diagnosis.trim() || null,
        advice: advice.trim() || null,
        followUpDays: followUpDays && followUpDays > 0 ? followUpDays : null,
        medicines,
        ...(isOwner ? (whose ? { doctorId: whose } : { shared: true }) : {}),
      };
      return entry && !copy ? updateRxTemplate(entry.id, input) : createRxTemplate(input);
    },
    onSuccess: async (made) => {
      toast.success(updating ? `"${made.name}" updated.` : `"${made.name}" saved. Use it from Doctor Desk.`);
      await queryClient.invalidateQueries({ queryKey: ["rx-templates"] });
      onSaved?.(made);
      onClose();
    },
    onError: (err) => { setShowPreview(false); setError(err instanceof ApiError ? err.message : "Could not save"); },
  });

  const moveMedicine = (index: number, dir: -1 | 1) => {
    const next = index + dir;
    if (next < 0 || next >= medicines.length) return;
    setMedicines((list) => {
      const copy = [...list];
      const [row] = copy.splice(index, 1);
      copy.splice(next, 0, row!);
      return copy;
    });
    if (editingIndex === index) setEditingIndex(next);
    else if (editingIndex === next) setEditingIndex(index);
  };

  const editingItem = editingIndex !== null ? medicines[editingIndex] : null;
  const canSave =
    !pendingMedicine && editingIndex === null && name.trim().length >= 2 && (medicines.length > 0 || diagnosis.trim().length >= 2 || advice.trim().length >= 2);

  const title = copy ? "Edit a personal copy" : entry ? "Edit prescription" : "Add prescription";
  const description = copy ? "Only you will see this copy. The shared preset stays unchanged."
    : isOwner && !whose ? "This preset will be available to all doctors in this clinic."
    : "Save a reusable prescription without patient details.";
  const footer = (
        <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[12px] text-muted-foreground">
            {editingItem ? "Update or cancel the medicine edit first." : pendingMedicine ? "Add the medicine or clear its name first." : medicines.length ? `${medicines.length} medicine${medicines.length === 1 ? "" : "s"}` : "Add at least a medicine, diagnosis or advice"}
          </p>
          <div className="flex gap-2">
            <Button type="button" variant="outline" className="rounded-lg" onClick={onClose} disabled={save.isPending}>
              Cancel
            </Button>
            <Button type="button" className="gap-1.5 rounded-lg" loading={save.isPending} disabled={!canSave} onClick={() => save.mutate()}>
              <Check className="size-4" />
              {copy ? "Save my copy" : updating ? "Save changes" : "Save prescription"}
            </Button>
          </div>
        </div>
  );
  const content = (
    <>
      <div className="mb-2 flex shrink-0 rounded-xl bg-muted p-1 lg:hidden">
        {["Form", "Preview"].map((label, i) => (
          <button key={label} type="button" aria-pressed={showPreview === Boolean(i)}
            className={cn("h-10 flex-1 rounded-lg text-sm font-semibold", showPreview === Boolean(i) && "bg-card text-primary shadow-sm")}
            onClick={() => setShowPreview(Boolean(i))}>{label}</button>
        ))}
      </div>
      <div className={cn("grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]", standalone ? "min-h-0 flex-1 grid-rows-[minmax(0,1fr)]" : "pb-4")}>
        <div className={cn("min-w-0 space-y-4", standalone && "min-h-0 overflow-y-auto rounded-lg border border-border bg-card p-3 sm:p-3.5", showPreview && "hidden lg:block")}>
          {standalone && <div className="border-b border-border pb-3">
            <h2 className="text-base font-semibold tracking-tight">{copy ? title : "Prescription details"}</h2>
            {(copy || isOwner) && <p className="mt-1 text-xs text-muted-foreground">{description}</p>}
          </div>}
          {error ? <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-[13px] font-medium text-destructive">{error}</p> : null}

          <div className={cn("grid gap-3", isOwner && doctors && "xl:grid-cols-[1.25fr_1fr]")}>
          <label className="flex min-w-0 flex-col gap-1.5 text-[12.5px] font-semibold text-foreground">
            Name
            <input
              autoFocus={!entry}
              value={name}
              maxLength={60}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Viral fever — adult"
              className={cn(inputClass, "h-10 font-normal")}
            />
          </label>

          {isOwner && doctors ? (
            <label className="flex flex-col gap-1.5 text-[12.5px] font-semibold min-w-0 text-foreground">
              Who uses it
              <select value={whose} onChange={(e) => setWhose(e.target.value)} aria-label="Who uses it" className={cn(inputClass, "h-10 w-full font-normal")}>
                <option value="">All doctors</option>
                {doctors.map((doctor) => (
                  <option key={doctor.id} value={doctor.id}>
                    Only {doctor.name}
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          </div>
          <RxColor value={accentColor} onChange={setAccentColor} />
          <label className="relative flex flex-col gap-1.5 text-[12.5px] font-semibold text-foreground">
            Diagnosis
            <input
              value={diagnosis}
              maxLength={200}
              onChange={(e) => {
                setDiagnosis(e.target.value);
                setDiagnosisOpen(true);
              }}
              onFocus={() => setDiagnosisOpen(true)}
              onBlur={() => setTimeout(() => setDiagnosisOpen(false), 150)}
              placeholder="e.g. Viral fever"
              className={cn(inputClass, "h-10 font-normal")}
            />
            {diagnosisOpen && dxSuggestions.length ? (
              <ul className="absolute top-full z-20 mt-1 max-h-48 w-full overflow-y-auto rounded-xl bg-card py-1 shadow-lg ring-1 ring-border">
                {dxSuggestions.map((option) => (
                  <li key={option}>
                    <button
                      type="button"
                      className="w-full px-3 py-2 text-left text-[13px] font-medium hover:bg-primary/8"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        setDiagnosis(option);
                        setDiagnosisOpen(false);
                      }}
                    >
                      {option}
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </label>

          <div className="space-y-2">
            <div className="flex items-center gap-2 border-t border-border pt-4">
              <h3 className="font-semibold tracking-tight">Treatment plan</h3>
              <span className="rounded-md bg-muted px-2 py-1 text-xs text-muted-foreground">{medicines.length} {medicines.length === 1 ? "medicine" : "medicines"}</span>
            </div>
            {medicines.length ? (
              <ul className="divide-y divide-border/60 overflow-hidden rounded-xl ring-1 ring-border/70">
                {medicines.map((item, index) => {
                  const active = editingIndex === index;
                  const dose = [item.dosage, item.instruction, item.duration].filter(Boolean).join(" · ");
                  return (
                    <li key={`${item.medicineName}-${index}`} className={cn("flex items-start gap-1.5 px-2.5 py-2.5", active && "bg-primary/[0.06]")}>
                      <div className="flex shrink-0 flex-col gap-0.5 pt-0.5">
                        <button
                          type="button"
                          aria-label="Move up"
                          disabled={index === 0}
                          onClick={() => moveMedicine(index, -1)}
                          className="grid size-7 place-items-center rounded-md text-muted-foreground hover:bg-muted disabled:opacity-30"
                        >
                          <ArrowUp className="size-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label="Move down"
                          disabled={index === medicines.length - 1}
                          onClick={() => moveMedicine(index, 1)}
                          className="grid size-7 place-items-center rounded-md text-muted-foreground hover:bg-muted disabled:opacity-30"
                        >
                          <ArrowDown className="size-3.5" />
                        </button>
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13.5px] font-semibold">
                          <span className="mr-1.5 tabular-nums text-muted-foreground">{index + 1}.</span>
                          {item.medicineName}
                        </p>
                        <p className="truncate text-[12px] text-muted-foreground">{dose || "Dose when writing"}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setEditingIndex(active ? null : index)}
                        className={cn(
                          "inline-flex h-8 items-center rounded-lg px-2 text-[12px] font-semibold",
                          active ? "bg-primary text-primary-foreground" : "text-primary hover:bg-primary/8",
                        )}
                      >
                        {active ? "Editing" : "Edit"}
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove ${item.medicineName}`}
                        onClick={() => {
                          setMedicines((list) => list.filter((_, i) => i !== index));
                          setEditingIndex((current) => {
                            if (current === null) return null;
                            if (current === index) return null;
                            if (current > index) return current - 1;
                            return current;
                          });
                        }}
                        className="grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      >
                        <X className="size-4" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="rounded-xl bg-muted/40 px-3 py-2.5 text-[12.5px] text-muted-foreground ring-1 ring-border/60">No medicines yet — search and add below.</p>
            )}

            {editingItem ? (
              <div className="flex items-center justify-between gap-2 rounded-lg bg-primary/10 px-3 py-2 text-[12.5px] font-semibold text-primary">
                <span>Editing {editingItem.medicineName}</span>
                <button type="button" className="underline" onClick={() => setEditingIndex(null)}>
                  Cancel
                </button>
              </div>
            ) : null}

            <MedicineComposer
              key={editingIndex ?? "add"}
              frequent={[]}
              saved={savedMedicines}
              allergies={[]}
              editing={editingItem ? itemToDraft(editingItem) : null}
              submitLabel={editingItem ? "Update medicine" : "Add medicine"}
              onPending={setPendingMedicine}
              doseOptional
              autoFocus={Boolean(editingItem)}
              onSave={(item) => {
                if (editingIndex !== null) {
                  if (
                    medicines.some(
                      (row, i) => i !== editingIndex && row.medicineName.trim().toLowerCase() === item.medicineName.trim().toLowerCase(),
                    )
                  ) {
                    toast.error(`${item.medicineName} is already on this prescription.`);
                    return false;
                  }
                  setMedicines((list) => list.map((row, i) => (i === editingIndex ? item : row)));
                  setEditingIndex(null);
                } else if (medicines.some((row) => row.medicineName.trim().toLowerCase() === item.medicineName.trim().toLowerCase())) {
                  toast.error(`${item.medicineName} is already on this prescription.`);
                  return false;
                } else {
                  setMedicines((list) => [...list, item]);
                }
                return true;
              }}
              onCancelEdit={() => setEditingIndex(null)}
            />
          </div>

          <label className="flex flex-col gap-1.5 text-[12.5px] font-semibold text-foreground">
            Advice &amp; recommendations
            <textarea
              value={advice}
              maxLength={1000}
              rows={3}
              onChange={(e) => setAdvice(e.target.value)}
              placeholder="Optional — rest, fluids, when to return…"
              className={cn(textareaClass, "min-h-[4.5rem] font-normal")}
            />
          </label>

          <div className="space-y-2">
            <p className="text-[12.5px] font-semibold text-foreground">Follow-up</p>
            <div className="flex flex-wrap gap-1.5">
              {[3, 5, 7, 14, 30].map((d) => (
                <button
                  key={d}
                  type="button"
                  aria-pressed={followUpDays === d}
                  onClick={() => setFollowUpDays(followUpDays === d ? undefined : d)}
                  className={cn(
                    "inline-flex h-8 items-center rounded-lg px-2.5 text-[12.5px] font-semibold ring-1",
                    followUpDays === d ? "bg-primary text-primary-foreground ring-primary" : "bg-card text-foreground ring-border hover:ring-primary/40",
                  )}
                >
                  {d === 30 ? "1 month" : `${d} days`}
                </button>
              ))}
              {followUpDays ? (
                <button type="button" onClick={() => setFollowUpDays(undefined)} className="text-[12.5px] font-semibold text-muted-foreground hover:text-foreground">
                  Clear
                </button>
              ) : null}
            </div>
          </div>


        </div>

        <aside className={cn("min-w-0", standalone ? "min-h-0 overflow-y-auto rounded-lg border border-border bg-muted/60" : "lg:sticky lg:top-3 lg:max-h-[calc(100dvh-10rem)] lg:self-start lg:overflow-y-auto", !showPreview && "hidden lg:block")}>
          <div className="p-2.5 sm:p-4">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Prescription preview</span>
              <PdfButton input={{ ...draftPreview, doctorId: whose || null }} disabled={!canSave} />
            </div>
            {name.trim() && <p className="mb-3 [overflow-wrap:anywhere] text-[15px] font-semibold text-foreground">{draftPreview.name}</p>}
            <PrescriptionSheet rx={draftPreview} clinic={session.data?.clinic?.name} contact={[session.data?.clinic?.address, session.data?.clinic?.phone].filter(Boolean).join(" · ")} credentials={credentials(doctors?.find(d => d.id === whose))} doctor={isOwner ? doctors?.find(d => d.id === whose)?.name : session.data?.name} />
          </div>
        </aside>
      </div>
    </>
  );
  if (!standalone) return (
    <Modal open onClose={onClose} title={title} description={description} size="2xl" footer={footer}>
      {content}
    </Modal>
  );
  return (
    <section aria-label="Prescription editor" className="flex min-h-0 min-w-0 flex-1 flex-col">
      {content}
      <div className="mt-2 shrink-0 rounded-xl border border-border bg-card p-2.5 sm:px-4">{footer}</div>
    </section>
  );
}
