"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { ApiError } from "@/api/client";
import {
  LAB_FILE_TYPES,
  MAX_LAB_FILE_BYTES,
  deleteLabReport,
  labReportsKey,
  labReportsQuery,
  openLabReportFile,
  readLabReport,
  uploadLabReport,
  type LabReport,
} from "@/api/care/lab-reports.api";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileText, FlaskConical, Sparkles, Trash2, Upload } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";

const shortDate = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

const FLAG: Record<string, string> = {
  high: "bg-destructive/10 text-destructive",
  low: "bg-chart-3/12 text-chart-3",
  normal: "bg-success/10 text-success",
  unknown: "bg-muted text-muted-foreground",
};

function ReportCard({ report, patientId, aiReady, canDelete }: { report: LabReport; patientId: string; aiReady: boolean; canDelete: boolean }) {
  const queryClient = useQueryClient();
  const [showAll, setShowAll] = useState(false);
  const refresh = () => queryClient.invalidateQueries({ queryKey: labReportsKey(patientId) });
  const read = useMutation({
    mutationFn: () => readLabReport(patientId, report.id),
    onSuccess: async () => {
      toast.success("Report read. Please check the values against the file.");
      await refresh();
      await queryClient.invalidateQueries({ queryKey: ["patient-brief", patientId] });
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not read the report"),
  });
  const remove = useMutation({
    mutationFn: () => deleteLabReport(patientId, report.id),
    onSuccess: refresh,
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not remove the report"),
  });
  const flagged = report.results.filter((row) => row.flag === "high" || row.flag === "low");
  const rows = showAll ? report.results : flagged.length ? flagged : report.results.slice(0, 6);

  return (
    <li className="rounded-xl border border-border/70 p-3">
      <div className="flex flex-wrap items-start gap-2">
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
          <FileText className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-semibold">{report.labName || report.fileName}</p>
          <p className="truncate text-[11.5px] text-muted-foreground">
            {report.reportDate ? shortDate(report.reportDate) : `Added ${shortDate(report.uploadedAt)}`} · by {report.uploadedBy}
          </p>
        </div>
        <span
          className={cn(
            "rounded-md px-1.5 py-0.5 text-[10.5px] font-semibold",
            report.status === "read" ? "bg-primary/10 text-primary" : report.status === "failed" ? "bg-warning/12 text-warning" : "bg-muted text-muted-foreground",
          )}
        >
          {report.status === "read" ? "Read by AI · check" : report.status === "failed" ? "Could not read" : "File only"}
        </span>
      </div>

      {report.status === "read" && report.results.length ? (
        <div className="mt-2.5 overflow-hidden rounded-lg border border-border/60">
          <table className="w-full text-[12px]">
            <tbody className="divide-y divide-border/50">
              {rows.map((row, index) => (
                <tr key={`${row.test}-${index}`}>
                  <td className="px-2.5 py-1.5 font-medium">{row.test}</td>
                  <td className="px-2 py-1.5 text-right tabular-nums">
                    <span className={cn("rounded px-1 py-px font-semibold", FLAG[row.flag])}>{row.value}</span>
                    {row.unit ? <span className="ml-1 text-muted-foreground">{row.unit}</span> : null}
                  </td>
                  <td className="hidden px-2.5 py-1.5 text-right text-muted-foreground sm:table-cell">{row.range ?? ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {report.results.length > rows.length || showAll ? (
            <button type="button" onClick={() => setShowAll((value) => !value)} className="w-full border-t border-border/50 py-1.5 text-[11.5px] font-medium text-primary hover:bg-muted/40">
              {showAll ? "Show out-of-range only" : `Show all ${report.results.length} values`}
            </button>
          ) : null}
        </div>
      ) : report.status === "read" ? (
        <p className="mt-2 text-[12px] text-muted-foreground">No test values found on this file.</p>
      ) : null}

      <div className="mt-2.5 flex flex-wrap gap-1.5">
        <button type="button" onClick={() => openLabReportFile(patientId, report.id).catch(() => toast.error("Could not open the file"))} className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[12px] font-medium ring-1 ring-border hover:bg-muted">
          <FileText className="size-3.5" />
          Open file
        </button>
        {report.status !== "read" && aiReady ? (
          <button type="button" disabled={read.isPending} onClick={() => read.mutate()} className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[12px] font-medium text-primary ring-1 ring-primary/30 hover:bg-primary/8 disabled:opacity-50">
            <Sparkles className="size-3.5" />
            {read.isPending ? "Reading…" : "Read with AI"}
          </button>
        ) : null}
        {canDelete ? (
          <button
            type="button"
            disabled={remove.isPending}
            onClick={() => {
              if (window.confirm(`Remove ${report.fileName} from this patient's file?`)) remove.mutate();
            }}
            className="ml-auto inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[12px] font-medium text-destructive hover:bg-destructive/8"
          >
            <Trash2 className="size-3.5" />
            Remove
          </button>
        ) : null}
      </div>
    </li>
  );
}

/**
 * Lab reports on the patient's file: add a PDF or photo; with the AI add-on it is read into values,
 * out-of-range ones first. The values are the AI's reading of the file, so the file stays one tap away.
 */
/** `readOnly`: only the reports, to open (the history view); adding stays on the patient page. */
export function LabReportsSection({ patientId, readOnly = false }: { patientId: string; readOnly?: boolean }) {
  const queryClient = useQueryClient();
  const session = useQuery(sessionQuery);
  const reports = useQuery(labReportsQuery(patientId));
  const input = useRef<HTMLInputElement>(null);
  const upload = useMutation({
    mutationFn: (file: File) => uploadLabReport(patientId, file),
    onSuccess: async (report) => {
      toast.success(report.status === "read" ? "Report added and read. Please check the values." : "Report added to the file.");
      await queryClient.invalidateQueries({ queryKey: labReportsKey(patientId) });
      await queryClient.invalidateQueries({ queryKey: ["patient-brief", patientId] });
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not add the report"),
  });
  const role = session.data?.role;
  const aiReady = reports.data?.aiReady ?? false;

  return (
    <section>
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-[13.5px] font-semibold text-foreground">
          <FlaskConical className="size-3.5 text-primary" />
          Lab reports
        </h3>
        <input
          ref={input}
          type="file"
          accept={LAB_FILE_TYPES.join(",")}
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (!file) return;
            if (!LAB_FILE_TYPES.includes(file.type)) return toast.error("Choose a PDF or a photo (JPG, PNG or WebP)");
            if (file.size > MAX_LAB_FILE_BYTES) return toast.error("The file is larger than 5 MB");
            upload.mutate(file);
          }}
        />
        {readOnly ? null : (
          <Button type="button" size="sm" variant="outline" className="h-8 gap-1.5 rounded-lg text-[12px]" loading={upload.isPending} onClick={() => input.current?.click()}>
            <Upload className="size-3.5" />
            {upload.isPending ? (aiReady ? "Reading…" : "Adding…") : "Add report"}
          </Button>
        )}
      </div>
      {!readOnly && !aiReady && reports.data ? (
        <p className="mb-2 flex items-center gap-1.5 rounded-lg bg-muted/50 px-2.5 py-1.5 text-[11.5px] text-muted-foreground">
          <Sparkles className="size-3.5 shrink-0" />
          {role === "owner" ? (
            <span>
              Reports are kept as files. Turn on the{" "}
              <Link href="/app/settings#ai" className="font-medium text-primary hover:underline">
                AI assistant
              </Link>{" "}
              to read them into values.
            </span>
          ) : (
            "Reports are kept as files. With the clinic's AI assistant they are read into values."
          )}
        </p>
      ) : null}
      {reports.isPending ? (
        <Skeleton className="h-16 rounded-xl" />
      ) : reports.data?.reports.length ? (
        <ul className="space-y-2">
          {reports.data.reports.map((report) => (
            <ReportCard key={report.id} report={report} patientId={patientId} aiReady={aiReady} canDelete={!readOnly && (role === "owner" || role === "receptionist")} />
          ))}
        </ul>
      ) : (
        <p className="rounded-xl border border-dashed border-border px-3 py-4 text-center text-[12px] text-muted-foreground">No reports yet.</p>
      )}
    </section>
  );
}
