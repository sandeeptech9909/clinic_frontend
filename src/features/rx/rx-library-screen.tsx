"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { ApiError } from "@/api/client";
import { doctorsQuery } from "@/api/doctors/doctors.api";
import type { PrescriptionItem } from "@/api/queue/queue.api";
import { deleteRxLibraryEntry, rxLibraryQuery, rxTemplatesQuery, saveRxDiagnosis, saveRxMedicine, type RxLibraryEntry } from "@/api/rx/rx.api";
import { MedicineComposer, itemToDraft } from "@/components/queue/medicine-composer";
import { Page } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { SearchInput } from "@/components/ui/search-input";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toaster";
import { RxPresetsSection } from "@/features/rx/rx-presets-section";
import { COMMON_DIAGNOSES } from "@/lib/diagnoses";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ClipboardList, FileStack, Pencil, Pill, Plus, Trash2, Users, X } from "lucide-react";
import { useState } from "react";

type Tab = "medicines" | "diagnoses" | "prescriptions";
type Doctor = { id: string; name: string; qualification?: string | null; registrationNumber?: string | null };

/**
 * The doctor's own list: medicines with the usual dose, diagnoses, and named full prescriptions
 * (presets). Saved once here; while writing a prescription a few letters find them first, and
 * presets fill a whole visit in one tap. A doctor keeps their own list; the owner can share.
 */
export function RxLibraryScreen() {
  const queryClient = useQueryClient();
  const session = useQuery(sessionQuery);
  const isOwner = session.data?.role === "owner";
  const myDoctorId = session.data?.doctorId ?? null;
  const doctors = useQuery({ ...doctorsQuery, enabled: isOwner });
  const activeDoctors: Doctor[] = (doctors.data ?? []).filter((d) => d.isActive).map(({ id, name, qualification, registrationNumber }) => ({ id, name, qualification, registrationNumber }));
  // Reception does not write prescriptions, so the server refuses this list for them.
  const prescriber = session.data?.role === "owner" || session.data?.role === "doctor";
  const library = useQuery({ ...rxLibraryQuery(), enabled: prescriber });
  const templates = useQuery({ ...rxTemplatesQuery(), enabled: prescriber });
  const [tab, setTab] = useState<Tab>("prescriptions");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [editingMedicine, setEditingMedicine] = useState<RxLibraryEntry | "new" | null>(null);
  const [deleting, setDeleting] = useState<RxLibraryEntry | null>(null);
  const [addingDiagnoses, setAddingDiagnoses] = useState(false);

  const canChange = (entry: RxLibraryEntry) => isOwner || (entry.doctorId !== null && entry.doctorId === myDoctorId);
  const ownerLabel = (entry: RxLibraryEntry) =>
    entry.doctorId === null ? "All doctors" : isOwner ? (doctors.data?.find((d) => d.id === entry.doctorId)?.name ?? "A doctor") : null;

  const remove = useMutation({
    mutationFn: (id: string) => deleteRxLibraryEntry(id),
    onSuccess: async () => {
      toast.success(`${deleting?.name ?? "Entry"} removed from the list.`);
      setDeleting(null);
      await queryClient.invalidateQueries({ queryKey: ["rx-library"] });
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : "Could not delete"),
  });

  const all = tab === "medicines" ? (library.data?.medicines ?? []) : (library.data?.diagnoses ?? []);
  const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const shown = all.filter((entry) => {
    if (filter === "shared" && entry.doctorId !== null) return false;
    if (filter !== "all" && filter !== "shared" && entry.doctorId !== filter) return false;
    const text = `${entry.name} ${entry.item ? [entry.item.dosage, entry.item.instruction].join(" ") : ""}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });
  const both = [...(library.data?.medicines ?? []), ...(library.data?.diagnoses ?? [])];
  const filters = isOwner
    ? [
        { value: "all", label: "All" },
        { value: "shared", label: "All doctors" },
        ...activeDoctors.map((d) => ({ value: d.id, label: d.name })),
      ]
    : [
        { value: "all", label: "All" },
        ...(myDoctorId ? [{ value: myDoctorId, label: "Mine" }] : []),
        { value: "shared", label: "From the clinic" },
      ];

  if (session.data && !prescriber) {
    return (
      <Page>
        <section className="flex flex-col items-center gap-2 rounded-2xl bg-card px-4 py-14 text-center shadow-card ring-1 ring-border/70">
          <span className="grid size-11 place-items-center rounded-xl bg-primary/10 text-primary">
            <Pill className="size-5" />
          </span>
          <p className="text-[15px] font-semibold">For doctors</p>
          <p className="max-w-md text-[13px] text-muted-foreground">Doctors and the owner keep saved medicines, diagnoses and regular prescriptions they reuse on Doctor Desk.</p>
        </section>
      </Page>
    );
  }

  return (
    <Page>
      <section className="overflow-hidden rounded-2xl bg-card shadow-card ring-1 ring-border/70">
        {/* Tabs always visible; search / add live in each tab's own toolbar */}
        <div className="flex flex-wrap items-center gap-2 border-b border-border/70 pb-2">
          <div role="tablist" aria-label="List" className="inline-flex flex-wrap rounded-lg bg-muted/70 p-1 max-sm:w-full max-sm:[&>button]:flex-1">
            {(
              [
                { value: "prescriptions" as const, label: "My prescriptions", icon: FileStack, count: templates.data?.templates.length },
                { value: "medicines" as const, label: "Medicines", icon: Pill, count: library.data?.medicines.length },
                { value: "diagnoses" as const, label: "Diagnoses", icon: ClipboardList, count: library.data?.diagnoses.length },
              ]
            ).map((option) => (
              <button
                key={option.value}
                type="button"
                role="tab"
                aria-selected={tab === option.value}
                onClick={() => {
                  setTab(option.value);
                  setSearch("");
                }}
                className={cn(
                  "inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-[13px] font-semibold transition-colors",
                  tab === option.value ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
                )}
              >
                <option.icon className="size-4" />
                {option.label}
                {option.count ? (
                  <span className={cn("rounded px-1.5 text-[11.5px] tabular-nums", tab === option.value ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground")}>{option.count}</span>
                ) : null}
              </button>
            ))}
          </div>
          {(isOwner
            ? filters.length > 2
            : (both.some((entry) => entry.doctorId === null) && both.some((entry) => entry.doctorId !== null)) ||
              (templates.data?.templates ?? []).some((row) => row.doctorId === null)) ? (
            <select value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Whose entries" className={cn(inputClass, "ml-auto h-[38px] w-auto min-w-36 text-[13px]")}>
              {filters.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.value === "all" ? "Everyone's" : option.label}
                </option>
              ))}
            </select>
          ) : null}
        </div>

        {tab === "prescriptions" ? (
          <RxPresetsSection clinicName={session.data?.clinic?.name} isOwner={isOwner} myDoctorId={myDoctorId} doctors={activeDoctors} filterDoctorId={filter} />
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2 border-b border-border/70 pb-2">
              <SearchInput
                value={search}
                onChange={setSearch}
                placeholder={tab === "medicines" ? "Search saved medicines" : "Search saved diagnoses"}
                className="basis-full sm:basis-0"
              />
              <Button type="button" className="h-[38px] gap-1.5 rounded-lg max-sm:ml-auto" onClick={() => (tab === "medicines" ? setEditingMedicine("new") : setAddingDiagnoses(true))}>
                <Plus className="size-4" />
                {tab === "medicines" ? "Add medicine" : "Add diagnosis"}
              </Button>
            </div>

            {library.isPending ? (
              <div className="space-y-2 p-4">
                {[0, 1, 2, 3].map((row) => (
                  <Skeleton key={row} className="h-12 rounded-lg" />
                ))}
              </div>
            ) : library.isError ? (
              <p className="p-6 text-sm text-muted-foreground">{library.error instanceof ApiError ? library.error.message : "Could not load your list."}</p>
            ) : !all.length ? (
              <div className="flex flex-col items-center gap-2 px-4 py-14 text-center">
                <span className="grid size-11 place-items-center rounded-xl bg-primary/10 text-primary">
                  {tab === "medicines" ? <Pill className="size-5" /> : <ClipboardList className="size-5" />}
                </span>
                <p className="text-[15px] font-semibold">{tab === "medicines" ? "Common medicines are already built in" : "Common diagnoses are already built in"}</p>
                <p className="max-w-md text-[13px] text-muted-foreground">
                  {tab === "medicines"
                    ? "Search in the prescription works right away. Add a medicine here only if it is missing; saved ones come first."
                    : "Viral fever, Hypertension, Type 2 diabetes and many more show in the prescription already. Add only what is missing."}
                </p>
              </div>
            ) : !shown.length ? (
              <p className="px-4 py-10 text-center text-[13px] text-muted-foreground">Nothing matches.</p>
            ) : (
              <ul className="divide-y divide-border/60">
                <li aria-hidden className={cn(GRID[tab === "diagnoses" ? "diagnoses" : "medicines"], "hidden bg-muted/40 py-2 text-[11.5px] font-semibold tracking-wide text-muted-foreground uppercase sm:grid")}>
                  <span className="text-center">No.</span>
                  <span>{tab === "medicines" ? "Medicine" : "Diagnosis"}</span>
                  {tab === "medicines" ? <span>Usual dose</span> : null}
                  <span>Who uses it</span>
                  <span className="text-right">Actions</span>
                </li>
                {shown.map((entry, index) =>
                  tab === "medicines" ? (
                    <MedicineRow
                      no={index + 1}
                      key={entry.id}
                      entry={entry}
                      owner={ownerLabel(entry)}
                      canChange={canChange(entry)}
                      onEdit={() => setEditingMedicine(entry)}
                      onDelete={() => setDeleting(entry)}
                    />
                  ) : (
                    <DiagnosisRow
                      no={index + 1}
                      key={entry.id}
                      entry={entry}
                      owner={ownerLabel(entry)}
                      canChange={canChange(entry)}
                      isOwner={isOwner}
                      onDelete={() => setDeleting(entry)}
                    />
                  ),
                )}
              </ul>
            )}
          </>
        )}
      </section>

      {addingDiagnoses ? (
        <DiagnosisAddModal
          isOwner={isOwner}
          doctors={activeDoctors}
          saved={(library.data?.diagnoses ?? []).map((entry) => entry.name)}
          onClose={() => setAddingDiagnoses(false)}
        />
      ) : null}

      {editingMedicine ? (
        <MedicineEditor
          key={editingMedicine === "new" ? "new" : editingMedicine.id}
          entry={editingMedicine === "new" ? null : editingMedicine}
          isOwner={isOwner}
          doctors={activeDoctors}
          onClose={() => setEditingMedicine(null)}
        />
      ) : null}

      <Modal
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        title={deleting?.kind === "diagnosis" ? "Delete this diagnosis?" : "Delete this medicine?"}
        description={deleting ? `"${deleting.name}" leaves your list. Prescriptions already written stay as they are.` : undefined}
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
    </Page>
  );
}

/** Table columns: No., name, (usual dose), who uses it, actions. On a phone: No., name, actions. */
const GRID = {
  medicines: "grid grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-x-3 pr-4 pl-2 sm:grid-cols-[3rem_minmax(0,1.3fr)_minmax(0,1.5fr)_10rem_9rem]",
  diagnoses: "grid grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-x-3 pr-4 pl-2 sm:grid-cols-[3rem_minmax(0,1fr)_10rem_9rem]",
} as const;

function RowNo({ no }: { no: number }) {
  return <span className="text-center text-[12.5px] font-semibold tabular-nums text-muted-foreground">{no}</span>;
}

function OwnerBadge({ entry, label }: { entry: RxLibraryEntry; label: string | null }) {
  if (!label) return <span className="text-[12px] text-muted-foreground">Mine</span>;
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">
      {entry.doctorId === null ? <Users className="size-3" /> : null}
      {label}
    </span>
  );
}

function RowActions({ name, canChange, onEdit, onDelete }: { name: string; canChange: boolean; onEdit: () => void; onDelete: () => void }) {
  if (!canChange) return <span className="shrink-0 text-right text-[11.5px] text-muted-foreground">Owner can change</span>;
  return (
    <div className="flex shrink-0 items-center justify-end gap-0.5">
      <button type="button" onClick={onEdit} aria-label={`Edit ${name}`} className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-[12.5px] font-semibold text-primary hover:bg-primary/8">
        <Pencil className="size-3.5" />
        <span className="max-sm:sr-only">Edit</span>
      </button>
      <button
        type="button"
        onClick={onDelete}
        aria-label={`Delete ${name}`}
        className="grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
      >
        <Trash2 className="size-4" />
      </button>
    </div>
  );
}

function MedicineRow({ no, entry, owner, canChange, onEdit, onDelete }: { no: number; entry: RxLibraryEntry; owner: string | null; canChange: boolean; onEdit: () => void; onDelete: () => void }) {
  const item = entry.item;
  const dose = item ? [item.dosage, item.instruction, item.duration].filter(Boolean).join(" · ") : "";
  return (
    <li className={cn(GRID.medicines, "py-2.5 hover:bg-muted/30")}>
      <RowNo no={no} />
      <div className="min-w-0">
        <p className="truncate text-[14px] font-semibold text-foreground">{entry.name}</p>
        <p className="truncate text-[12px] text-muted-foreground sm:hidden">{dose || "Dose picked for each patient"}</p>
      </div>
      <p className={cn("hidden truncate text-[13px] sm:block", dose ? "text-foreground" : "text-muted-foreground")}>{dose || "Picked for each patient"}</p>
      <div className="hidden sm:block">
        <OwnerBadge entry={entry} label={owner} />
      </div>
      <RowActions name={entry.name} canChange={canChange} onEdit={onEdit} onDelete={onDelete} />
    </li>
  );
}

/** A diagnosis changes in place: the pencil turns the row into a text box. */
function DiagnosisRow({ no, entry, owner, canChange, isOwner, onDelete }: { no: number; entry: RxLibraryEntry; owner: string | null; canChange: boolean; isOwner: boolean; onDelete: () => void }) {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(entry.name);
  const save = useMutation({
    mutationFn: () => saveRxDiagnosis(entry.id, { name: name.trim(), ...(isOwner ? (entry.doctorId ? { doctorId: entry.doctorId } : { shared: true }) : {}) }),
    onSuccess: async () => {
      setEditing(false);
      toast.success("Diagnosis saved.");
      await queryClient.invalidateQueries({ queryKey: ["rx-library"] });
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : "Could not save"),
  });

  if (editing) {
    return (
      <li className="flex items-center gap-2 bg-primary/[0.04] py-2 pr-4 pl-2">
        <span className="w-8 shrink-0 text-center text-[12.5px] font-semibold tabular-nums text-muted-foreground sm:w-12">{no}</span>
        <input
          autoFocus
          value={name}
          maxLength={200}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && name.trim().length >= 2) save.mutate();
            if (e.key === "Escape") {
              e.preventDefault();
              setName(entry.name);
              setEditing(false);
            }
          }}
          aria-label="Diagnosis name"
          className={cn(inputClass, "h-9 min-w-0 flex-1 text-[13.5px]")}
        />
        <Button type="button" size="sm" className="h-9 gap-1 rounded-lg" disabled={name.trim().length < 2} loading={save.isPending} onClick={() => save.mutate()}>
          <Check className="size-4" />
          Save
        </Button>
        <button
          type="button"
          aria-label="Cancel"
          onClick={() => {
            setName(entry.name);
            setEditing(false);
          }}
          className="grid size-9 place-items-center rounded-lg text-muted-foreground hover:bg-muted"
        >
          <X className="size-4" />
        </button>
      </li>
    );
  }
  return (
    <li className={cn(GRID.diagnoses, "py-2.5 hover:bg-muted/30")}>
      <RowNo no={no} />
      <p className="truncate text-[14px] font-semibold text-foreground">{entry.name}</p>
      <div className="hidden sm:block">
        <OwnerBadge entry={entry} label={owner} />
      </div>
      <RowActions name={entry.name} canChange={canChange} onEdit={() => setEditing(true)} onDelete={onDelete} />
    </li>
  );
}

/**
 * Add diagnoses: type to search the built-in list (or write your own), tap to pick several,
 * then save them together. Already saved ones are marked and cannot be picked twice.
 */
function DiagnosisAddModal({ isOwner, doctors, saved, onClose }: { isOwner: boolean; doctors: Doctor[]; saved: string[]; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [text, setText] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [whose, setWhose] = useState("");
  const key = (value: string) => value.trim().replace(/\s+/g, " ").toLowerCase();
  const savedKeys = new Set(saved.map(key));
  const pickedKeys = new Set(picked.map(key));
  const typed = text.trim().replace(/\s+/g, " ");
  const words = key(typed).split(" ").filter(Boolean);
  const suggestions = COMMON_DIAGNOSES.filter((name) => words.every((word) => key(name).includes(word)));
  const typedIsNew = typed.length >= 2 && !COMMON_DIAGNOSES.some((name) => key(name) === key(typed)) && !savedKeys.has(key(typed)) && !pickedKeys.has(key(typed));

  const pick = (name: string) => {
    const clean = name.trim().replace(/\s+/g, " ");
    if (clean.length < 2 || savedKeys.has(key(clean))) return;
    setPicked((list) => (list.some((item) => key(item) === key(clean)) ? list.filter((item) => key(item) !== key(clean)) : [...list, clean]));
  };
  const addTyped = () => {
    // Commas add several at once; otherwise the first match, or the text as written.
    const parts = typed.split(",").map((part) => part.trim()).filter((part) => part.length >= 2);
    if (parts.length > 1) {
      setPicked((list) => [...list, ...parts.filter((part, index) => !savedKeys.has(key(part)) && !list.some((item) => key(item) === key(part)) && parts.findIndex((other) => key(other) === key(part)) === index)]);
    } else {
      const first = suggestions.find((name) => !savedKeys.has(key(name)) && !pickedKeys.has(key(name)));
      if (first) pick(first);
      else if (typedIsNew) pick(typed);
    }
    setText("");
  };

  const save = useMutation({
    mutationFn: async () => {
      const owner = isOwner ? (whose ? { doctorId: whose } : { shared: true }) : {};
      const done: string[] = [];
      const skipped: string[] = [];
      for (const name of picked) {
        try {
          await saveRxDiagnosis(null, { name, ...owner });
          done.push(name);
        } catch (err) {
          if (err instanceof ApiError && err.status === 409) skipped.push(name);
          else throw err;
        }
      }
      return { done, skipped };
    },
    onSuccess: async ({ done, skipped }) => {
      if (done.length) toast.success(done.length === 1 ? `${done[0]} added.` : `${done.length} diagnoses added.`);
      if (skipped.length) toast.error(`Already in the list: ${skipped.join(", ")}`);
      await queryClient.invalidateQueries({ queryKey: ["rx-library"] });
      onClose();
    },
    onError: async (err) => {
      toast.error(err instanceof ApiError ? err.message : "Could not add");
      await queryClient.invalidateQueries({ queryKey: ["rx-library"] });
    },
  });

  return (
    <Modal
      open
      onClose={onClose}
      title="Add diagnoses"
      description="Search the common list or type your own. Tap to pick several, then save them together."
      size="lg"
      footer={
        <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
          {isOwner ? (
            <select value={whose} onChange={(e) => setWhose(e.target.value)} aria-label="Who uses it" className={cn(inputClass, "h-10 sm:w-52")}>
              <option value="">For all doctors</option>
              {doctors.map((doctor) => (
                <option key={doctor.id} value={doctor.id}>
                  Only {doctor.name}
                </option>
              ))}
            </select>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button type="button" variant="outline" className="flex-1 rounded-lg sm:flex-none" onClick={onClose}>
              Cancel
            </Button>
            <Button type="button" className="flex-1 gap-1.5 rounded-lg sm:flex-none" disabled={!picked.length} loading={save.isPending} onClick={() => save.mutate()}>
              <Check className="size-4" />
              {picked.length > 1 ? `Save ${picked.length} diagnoses` : "Save diagnosis"}
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-4 pb-4">
        <SearchInput
          value={text}
          onChange={setText}
          onSubmit={addTyped}
          autoFocus
          placeholder="Search diagnoses, e.g. fever, thyroid, back pain"
          className="flex-none"
        />

        <div className="min-h-11 rounded-xl bg-muted/40 p-2.5 ring-1 ring-border/60">
          {picked.length ? (
            <div className="flex flex-wrap gap-1.5">
              {picked.map((name) => (
                <span key={name} className="inline-flex h-8 items-center gap-1 rounded-lg bg-primary pr-1 pl-2.5 text-[12.5px] font-semibold text-primary-foreground">
                  {name}
                  <button type="button" aria-label={`Remove ${name}`} onClick={() => pick(name)} className="grid size-6 place-items-center rounded-md hover:bg-white/20">
                    <X className="size-3.5" />
                  </button>
                </span>
              ))}
            </div>
          ) : (
            <p className="px-1 py-1.5 text-[12.5px] text-muted-foreground">Picked diagnoses show here.</p>
          )}
        </div>

        <div className="space-y-2">
          <p className="text-[12px] font-semibold text-muted-foreground">{typed ? "Matches" : "Common diagnoses"}</p>
          <div className="flex max-h-64 flex-wrap gap-1.5 overflow-y-auto">
            {typedIsNew && !typed.includes(",") ? (
              <button
                type="button"
                onClick={() => {
                  pick(typed);
                  setText("");
                }}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-dashed border-primary/50 px-2.5 text-[12.5px] font-semibold text-primary hover:bg-primary/8"
              >
                <Plus className="size-3.5" />
                Add &quot;{typed}&quot;
              </button>
            ) : null}
            {suggestions.map((name) => {
              const isSaved = savedKeys.has(key(name));
              const on = pickedKeys.has(key(name));
              return (
                <button
                  key={name}
                  type="button"
                  disabled={isSaved}
                  aria-pressed={on}
                  onClick={() => pick(name)}
                  title={isSaved ? "Already in your list" : undefined}
                  className={cn(
                    "inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-[12.5px] font-semibold ring-1 transition-colors",
                    isSaved
                      ? "bg-success/10 text-success ring-success/30"
                      : on
                        ? "bg-primary/10 text-primary ring-primary/40"
                        : "bg-card text-foreground ring-border hover:ring-primary/40",
                  )}
                >
                  {isSaved || on ? <Check className="size-3.5" /> : <Plus className="size-3.5 text-muted-foreground" />}
                  {name}
                </button>
              );
            })}
            {!suggestions.length && !typedIsNew ? <p className="text-[12.5px] text-muted-foreground">Nothing new matches.</p> : null}
          </div>
        </div>
      </div>
    </Modal>
  );
}

/** Add or change one medicine with its usual dose: the same medicine box as the prescription. */
function MedicineEditor({ entry, isOwner, doctors, onClose }: { entry: RxLibraryEntry | null; isOwner: boolean; doctors: Doctor[]; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [whose, setWhose] = useState(entry ? (entry.doctorId ?? "") : "");
  const [error, setError] = useState("");
  const [count, setCount] = useState(0);
  const save = useMutation({
    mutationFn: (item: PrescriptionItem) => saveRxMedicine(entry?.id ?? null, { ...item, ...(isOwner ? (whose ? { doctorId: whose } : { shared: true }) : {}) }),
    onSuccess: async (made) => {
      setError("");
      await queryClient.invalidateQueries({ queryKey: ["rx-library"] });
      if (entry) {
        toast.success(`${made.name} saved.`);
        onClose();
      } else {
        // Adding: the box clears for the next one, so a list goes in quickly.
        toast.success(`${made.name} added. Add the next one, or close.`);
        setCount((value) => value + 1);
      }
    },
    onError: (err) => setError(err instanceof ApiError ? err.message : "Could not save the medicine"),
  });

  return (
    <Modal
      open
      onClose={onClose}
      title={entry ? "Change medicine" : "Add medicines"}
      description="Pick the medicine, and a brand if you like. The dose is optional: leave it empty and the doctor picks it for each patient."
      size="lg"
      footer={
        <div className="flex w-full items-center justify-between gap-2">
          <span className="text-[12.5px] text-muted-foreground">{count ? `${count} added` : ""}</span>
          <Button type="button" variant="outline" className="rounded-lg" onClick={onClose}>
            {count ? "Done" : "Close"}
          </Button>
        </div>
      }
    >
      <div className="space-y-4 pb-4">
        {error ? <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-[13px] font-medium text-destructive">{error}</p> : null}
        <MedicineComposer
          key={count}
          frequent={[]}
          allergies={[]}
          editing={entry?.item ? itemToDraft(entry.item) : null}
          submitLabel="Save medicine"
          doseOptional
          onSave={(item) => {
            if (save.isPending) return false;
            save.mutate(item);
            // The box clears once the save comes back (key changes); a refused save keeps it.
            return false;
          }}
          onCancelEdit={onClose}
          autoFocus
        />
        {isOwner ? (
          <label className="flex flex-col gap-1.5 text-[12.5px] font-semibold text-foreground sm:max-w-xs">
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
    </Modal>
  );
}
