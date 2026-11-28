"use client";

import { ApiError } from "@/api/client";
import {
  MAX_IMPORT_ROWS,
  MAX_REGISTER_FILE_BYTES,
  REGISTER_FILE_TYPES,
  readRegisterPage,
  saveRegisterRows,
  type RegisterRow,
} from "@/api/patients/register-import.api";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/utils";
import { useMutation } from "@tanstack/react-query";
import {
  AlertTriangle,
  BookOpen,
  Camera,
  CheckCircle2,
  Sparkles,
  Upload,
} from "lucide-react";
import { useMemo, useRef, useState } from "react";

type Gender = "male" | "female" | "other" | "";
type Draft = {
  key: number;
  include: boolean;
  name: string;
  phone: string;
  age: string;
  gender: Gender;
  guardianName: string;
  note: string | null;
  lastVisit: string | null;
  existing: RegisterRow["existing"];
  unsure: boolean;
};
type Result = Awaited<ReturnType<typeof saveRegisterRows>>;

const tenDigits = (value: string) => value.replace(/\D/g, "").slice(-10);

function toDraft(row: RegisterRow): Draft {
  const draft: Draft = {
    key: row.index,
    include: false,
    name: row.name,
    phone: tenDigits(row.phone),
    age: row.age == null ? "" : String(row.age),
    gender: row.gender ?? "",
    guardianName: "",
    note: row.note,
    lastVisit: row.lastVisit,
    existing: row.existing,
    unsure: row.issues.some((issue) => issue.startsWith("Hard to read")),
  };
  draft.include =
    problems(draft).length === 0 && !draft.existing && !draft.unsure;
  return draft;
}

/** What still stops a row from being added, checked as the desk edits it. */
function problems(row: Draft) {
  const list: string[] = [];
  if (row.name.trim().length < 2) list.push("Name missing");
  if (!/^[6-9]\d{9}$/.test(row.phone))
    list.push(row.phone ? "Check mobile" : "No mobile");
  const age = row.age === "" ? null : Number(row.age);
  if (age != null && (!Number.isInteger(age) || age < 0 || age > 120))
    list.push("Check age");
  if (age != null && age < 18 && row.guardianName.trim().length < 2)
    list.push("Guardian needed");
  return list;
}

const cell =
  "h-8 w-full rounded-lg border border-border/70 bg-background px-2 text-[12.5px] outline-none focus:border-primary/60 focus:ring-2 focus:ring-primary/15";

/**
 * Import from a paper register: a photo of one page is read by the AI add-on into rows; the desk
 * checks and fixes each row, picks which to add, and only those are saved, through the same checks
 * as adding a patient by hand. The photo itself is not kept.
 */
export function RegisterImportModal({
  open,
  onClose,
  onImported,
}: {
  open: boolean;
  onClose: () => void;
  onImported: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<Draft[] | null>(null);
  const [result, setResult] = useState<Result | null>(null);

  const read = useMutation({
    mutationFn: readRegisterPage,
    onSuccess: (data) => {
      if (!data.rows.length)
        toast.error(
          "No patient rows were found on this page. Try a clearer photo.",
        );
      setRows(data.rows.slice(0, MAX_IMPORT_ROWS).map(toDraft));
    },
    onError: (error) =>
      toast.error(
        error instanceof ApiError ? error.message : "Could not read the page",
      ),
  });
  const save = useMutation({
    mutationFn: saveRegisterRows,
    onSuccess: (data) => {
      setResult(data);
      onImported();
    },
    onError: (error) =>
      toast.error(
        error instanceof ApiError
          ? error.message
          : "Could not add the patients",
      ),
  });

  const chosen = useMemo(
    () => (rows ?? []).filter((row) => row.include),
    [rows],
  );
  const blocked = chosen.filter((row) => problems(row).length > 0).length;
  const reset = () => {
    setRows(null);
    setResult(null);
    read.reset();
    save.reset();
  };
  const close = () => {
    if (read.isPending || save.isPending) return;
    reset();
    onClose();
  };
  const update = (key: number, patch: Partial<Draft>) =>
    setRows((list) =>
      (list ?? []).map((row) => (row.key === key ? { ...row, ...patch } : row)),
    );
  const allOn = Boolean(rows?.length) && rows!.every((row) => row.include);

  const submit = () =>
    save.mutate(
      chosen.map((row) => ({
        name: row.name.trim().replace(/\s+/g, " "),
        phone: `+91${row.phone}`,
        age: row.age === "" ? null : Number(row.age),
        gender: row.gender || null,
        guardianName: row.guardianName.trim() || null,
      })),
    );

  const footer = result ? (
    <div className="flex w-full flex-wrap justify-end gap-2">
      <Button
        variant="outline"
        size="sm"
        className="rounded-xl"
        onClick={reset}
      >
        Import another page
      </Button>
      <Button size="sm" className="rounded-xl" onClick={close}>
        Done
      </Button>
    </div>
  ) : rows ? (
    <div className="flex w-full flex-wrap items-center gap-2">
      <p className="mr-auto text-[12px] text-muted-foreground">
        {chosen.length} of {rows.length} chosen
        {blocked ? (
          <span className="text-warning"> · fix {blocked} before adding</span>
        ) : null}
      </p>
      <Button
        variant="ghost"
        size="sm"
        className="rounded-xl"
        onClick={reset}
        disabled={save.isPending}
      >
        Start over
      </Button>
      <Button
        size="sm"
        className="rounded-xl"
        disabled={!chosen.length || blocked > 0}
        loading={save.isPending}
        onClick={submit}
      >
        Add {chosen.length || ""} patient{chosen.length === 1 ? "" : "s"}
      </Button>
    </div>
  ) : undefined;

  return (
    <Modal
      open={open}
      onClose={close}
      title="Import from paper register"
      description="Beta · uses the clinic's AI assistant"
      size={rows && !result ? "2xl" : "md"}
      footer={footer}
      dismissible={!read.isPending && !save.isPending}
    >
      <input
        ref={input}
        type="file"
        accept={REGISTER_FILE_TYPES.join(",")}
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (!file) return;
          if (!REGISTER_FILE_TYPES.includes(file.type))
            return toast.error("Choose a photo (JPG, PNG or WebP) or a PDF");
          if (file.size > MAX_REGISTER_FILE_BYTES)
            return toast.error("The file is larger than 5 MB");
          read.mutate(file);
        }}
      />

      {result ? (
        <div className="flex flex-col items-center py-4 text-center">
          <span className="grid size-11 place-items-center rounded-2xl bg-success/10 text-success">
            <CheckCircle2 className="size-5" />
          </span>
          <p className="mt-3 text-[15px] font-semibold">
            {result.created} new patient{result.created === 1 ? "" : "s"} added
          </p>
          <p className="mt-1 text-[12.5px] text-muted-foreground">
            {result.existing
              ? `${result.existing} already on file were updated. `
              : ""}
            {result.failed.length
              ? `${result.failed.length} could not be added.`
              : "Everything you picked is in the directory."}
          </p>
          {result.failed.length ? (
            <ul className="mt-3 w-full space-y-1 rounded-xl bg-warning/8 p-3 text-left text-[12px]">
              {result.failed.map((row) => (
                <li key={row.index}>
                  <span className="font-semibold">{row.name}</span>: {row.error}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : rows ? (
        <div className="space-y-3">
          <p className="flex items-start gap-2 rounded-xl bg-primary/6 px-3 py-2 text-[12px] text-foreground/80">
            <Sparkles className="mt-0.5 size-3.5 shrink-0 text-primary" />
            Handwriting can be misread. Check each name and mobile number
            against the page before adding. Rows already on file and rows that
            were hard to read start unticked.
          </p>
          <div className="overflow-x-auto rounded-xl border border-border/70">
            <table className="w-full min-w-[760px] text-[12.5px]">
              <thead className="bg-muted/50 text-left text-[11px] text-muted-foreground">
                <tr>
                  <th className="w-9 px-3 py-2">
                    <input
                      type="checkbox"
                      aria-label="Choose all rows"
                      checked={allOn}
                      onChange={() =>
                        setRows((list) =>
                          (list ?? []).map((row) => ({
                            ...row,
                            include: !allOn,
                          })),
                        )
                      }
                      className="size-4 accent-primary"
                    />
                  </th>
                  <th className="px-2 py-2 font-medium">Name</th>
                  <th className="w-36 px-2 py-2 font-medium">Mobile</th>
                  <th className="w-16 px-2 py-2 font-medium">Age</th>
                  <th className="w-24 px-2 py-2 font-medium">Gender</th>
                  <th className="px-2 py-2 font-medium">Guardian / notes</th>
                  <th className="w-40 px-3 py-2 font-medium">Check</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {rows.map((row) => {
                  const list = problems(row);
                  const minor = row.age !== "" && Number(row.age) < 18;
                  return (
                    <tr
                      key={row.key}
                      className={cn(
                        "align-top",
                        !row.include && "bg-muted/25 text-muted-foreground",
                      )}
                    >
                      <td className="px-3 py-2">
                        <input
                          type="checkbox"
                          aria-label={`Add ${row.name || "this row"}`}
                          checked={row.include}
                          onChange={(event) =>
                            update(row.key, { include: event.target.checked })
                          }
                          className="mt-2 size-4 accent-primary"
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <input
                          aria-label="Name"
                          className={cell}
                          value={row.name}
                          onChange={(event) =>
                            update(row.key, { name: event.target.value })
                          }
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <input
                          aria-label="Mobile"
                          inputMode="numeric"
                          className={cn(
                            cell,
                            "tabular-nums",
                            !/^[6-9]\d{9}$/.test(row.phone) &&
                              "border-warning/70",
                          )}
                          value={row.phone}
                          onChange={(event) =>
                            update(row.key, {
                              phone: event.target.value
                                .replace(/\D/g, "")
                                .slice(0, 10),
                            })
                          }
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <input
                          aria-label="Age"
                          inputMode="numeric"
                          className={cn(cell, "tabular-nums")}
                          value={row.age}
                          onChange={(event) =>
                            update(row.key, {
                              age: event.target.value
                                .replace(/\D/g, "")
                                .slice(0, 3),
                            })
                          }
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <select
                          aria-label="Gender"
                          className={cell}
                          value={row.gender}
                          onChange={(event) =>
                            update(row.key, {
                              gender: event.target.value as Gender,
                            })
                          }
                        >
                          <option value="">—</option>
                          <option value="male">Male</option>
                          <option value="female">Female</option>
                          <option value="other">Other</option>
                        </select>
                      </td>
                      <td className="px-2 py-1.5">
                        {minor ? (
                          <input
                            aria-label="Guardian name"
                            placeholder="Guardian name"
                            className={cell}
                            value={row.guardianName}
                            onChange={(event) =>
                              update(row.key, {
                                guardianName: event.target.value,
                              })
                            }
                          />
                        ) : null}
                        {row.note || row.lastVisit ? (
                          <p
                            className={cn(
                              "truncate text-[11.5px] text-muted-foreground",
                              minor && "mt-1",
                            )}
                          >
                            {[
                              row.lastVisit ? `Visit ${row.lastVisit}` : null,
                              row.note,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                        ) : null}
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex flex-wrap gap-1">
                          {row.existing ? (
                            <span className="rounded-md bg-chart-3/12 px-1.5 py-0.5 text-[10.5px] font-semibold text-chart-3">
                              Already on file
                            </span>
                          ) : null}
                          {row.unsure ? (
                            <span className="rounded-md bg-warning/12 px-1.5 py-0.5 text-[10.5px] font-semibold text-warning">
                              Hard to read
                            </span>
                          ) : null}
                          {list.map((issue) => (
                            <span
                              key={issue}
                              className="rounded-md bg-destructive/10 px-1.5 py-0.5 text-[10.5px] font-semibold text-destructive"
                            >
                              {issue}
                            </span>
                          ))}
                          {!list.length && !row.existing && !row.unsure ? (
                            <span className="rounded-md bg-success/10 px-1.5 py-0.5 text-[10.5px] font-semibold text-success">
                              Looks right
                            </span>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <button
            type="button"
            disabled={read.isPending}
            onClick={() => input.current?.click()}
            className="flex w-full flex-col items-center rounded-2xl border-2 border-dashed border-border px-4 py-8 text-center transition-colors hover:border-primary/50 hover:bg-primary/4 disabled:cursor-wait"
          >
            <span className="grid size-11 place-items-center rounded-2xl bg-primary/10 text-primary">
              {read.isPending ? (
                <Sparkles className="size-5 animate-pulse" />
              ) : (
                <Camera className="size-5" />
              )}
            </span>
            <span className="mt-3 text-[14px] font-semibold">
              {read.isPending
                ? "Reading the page…"
                : "Choose a photo of one register page"}
            </span>
            <span className="mt-1 text-[12px] text-muted-foreground">
              {read.isPending
                ? "This takes up to a minute."
                : "JPG, PNG, WebP or PDF, up to 5 MB"}
            </span>
            {!read.isPending ? (
              <span className="mt-3 inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-[12px] font-semibold text-primary-foreground">
                <Upload className="size-3.5" />
                Choose file
              </span>
            ) : null}
          </button>
          <ul className="space-y-1.5 text-[12px] text-muted-foreground">
            <li className="flex gap-2">
              <BookOpen className="mt-0.5 size-3.5 shrink-0" />
              Lay the page flat in good light, the whole page in the photo.
            </li>
            <li className="flex gap-2">
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
              Each page uses 4 AI credits. The photo is not kept; only the rows
              you add are saved.
            </li>
          </ul>
        </div>
      )}
    </Modal>
  );
}
