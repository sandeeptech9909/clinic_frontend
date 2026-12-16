"use client";

import { PatientFlow } from "./patient-flow";
import { Activity, List, LayoutGrid } from "lucide-react";
import { bookingSourceLabel } from "@/lib/booking-source";
import { Select } from "@/components/ui/select";
import { useMemo, useState } from "react";
import { Stethoscope, Clock, ArrowRight, Phone, DoorOpen, MessageSquare, UserCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { ListToolbar } from "@/components/ui/list-toolbar";
import { AvatarMark, StatusDot } from "@/components/shell/page";
import type { QueueCard } from "@/api/queue/queue.api";

export type PatientRowItem = QueueCard & {
  doctor: {
    id: string;
    name: string;
    roomNumber?: string | null;
  };
  stage: "serving" | "waiting" | "done" | "cancelled" | "no_show";
};

type StatusFilter = "all" | "serving" | "waiting" | "done" | "whatsapp" | "walkin";

export function DashboardLiveTable({
  patients = [],
  doctors = [],
  openQueue,
  openDoctor,
  statusFilter: controlledFilter,
  onStatusFilterChange,
}: {
  patients: PatientRowItem[];
  doctors: Array<{ id: string; name: string }>;
  openQueue?: (doctorId: string) => void;
  openDoctor?: (doctorId: string) => void;
  statusFilter?: StatusFilter;
  onStatusFilterChange?: (next: StatusFilter) => void;
}) {
  const [board, setBoard] = useState(true);
  const [search, setSearch] = useState("");
  const [uncontrolledFilter, setUncontrolledFilter] = useState<StatusFilter>("all");
  const statusFilter = controlledFilter ?? uncontrolledFilter;
  const setStatusFilter = onStatusFilterChange ?? setUncontrolledFilter;
  const [selectedDoctorId, setSelectedDoctorId] = useState<string>("all");

  const filteredPatients = useMemo(() => {
    return patients.filter((p) => {
      if (selectedDoctorId !== "all" && p.doctor.id !== selectedDoctorId) return false;
      if (statusFilter === "serving" && p.stage !== "serving") return false;
      if (statusFilter === "waiting" && (p.stage !== "waiting" || p.status === "booked")) return false;
      if (statusFilter === "done" && p.stage !== "done") return false;
      if (statusFilter === "whatsapp" && p.source !== "whatsapp") return false;
      if (statusFilter === "walkin" && p.source !== "walkin") return false;
      if (!search.trim()) return true;
      const q = search.toLowerCase().trim();
      return (
        p.patientName.toLowerCase().includes(q) ||
        p.caseId?.toLowerCase().includes(q) ||
        String(p.tokenNo).includes(q) ||
        p.doctor.name.toLowerCase().includes(q) ||
        (p.phoneMasked ? p.phoneMasked.toLowerCase().includes(q) : false) ||
        (p.doctor.roomNumber ? p.doctor.roomNumber.toLowerCase().includes(q) : false)
      );
    });
  }, [patients, search, statusFilter, selectedDoctorId]);

  const counts = useMemo(() => {
    return {
      all: patients.length,
      serving: patients.filter((p) => p.stage === "serving").length,
      waiting: patients.filter((p) => p.stage === "waiting" && p.status !== "booked").length,
      done: patients.filter((p) => p.stage === "done").length,
      whatsapp: patients.filter((p) => p.source === "whatsapp").length,
      walkin: patients.filter((p) => p.source === "walkin").length,
    };
  }, [patients]);

  const showDoctor = doctors.length !== 1 || patients.some(row => row.doctor.id !== doctors[0]?.id);
  const pills: Array<{ key: StatusFilter; label: string; count: number }> = [
    { key: "all", label: "All", count: counts.all },
    { key: "waiting", label: "Waiting", count: counts.waiting },
    { key: "serving", label: "In room", count: counts.serving },
    { key: "done", label: "Checked", count: counts.done },
    { key: "walkin", label: "Walk-in", count: counts.walkin },
    { key: "whatsapp", label: "WhatsApp", count: counts.whatsapp },
  ];

  return (
    <div
      id="todays-patients"
      className="flex scroll-mt-24 flex-col overflow-hidden rounded-2xl border border-border/80 bg-card shadow-card"
    >
      <div className="flex flex-col gap-2 border-b border-border/70 p-2 sm:p-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Activity className="size-5 text-primary" />
            <h3 className="font-semibold tracking-tight">Patient flow</h3>
            <span className="sr-only">Today&apos;s Patients</span>
          </div>
          <div className="flex rounded-full bg-muted p-1">
            {[true,false].map(mode => <button key={String(mode)} type="button" aria-label={mode ? "Board view" : "List view"} aria-pressed={board===mode} onClick={()=>setBoard(mode)} className="flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-muted-foreground aria-pressed:bg-card aria-pressed:text-primary aria-pressed:shadow-sm">
              {mode ? <LayoutGrid className="size-4"/> : <List className="size-4"/>}<span className="hidden sm:inline">{mode ? "Board" : "List"}</span>
            </button>)}
          </div>
        </div>

        <ListToolbar
          search={search}
          onSearch={setSearch}
          placeholder="Name, Case ID, token or phone…"
          filterTitle="Filter patients"
          activeCount={(statusFilter !== "all" ? 1 : 0) + (selectedDoctorId !== "all" ? 1 : 0)}
          onReset={() => {
            setStatusFilter("all");
            setSelectedDoctorId("all");
          }}
          filters={
            <>
              {doctors.length > 1 && (
                <Select
                  variant="pill"
                  icon={<Stethoscope className="size-3.5 shrink-0 text-primary" />}
                    id="chamber-select"
                    value={selectedDoctorId}
                    onChange={(e) => setSelectedDoctorId(e.target.value)}
                    aria-label="Filter by doctor"
                  >
                    <option value="all">All doctors ({doctors.length})</option>
                    {doctors.map((doc) => (
                      <option key={doc.id} value={doc.id}>
                        {doc.name}
                      </option>
                    ))}
                  </Select>
              )}
              <div className="flex flex-wrap items-center gap-1.5">
                {pills.map((pill) => (
                  <button
                    key={pill.key}
                    type="button"
                    onClick={() => setStatusFilter(pill.key)}
                    className={cn(
                      "rounded-xl px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-all duration-150 shadow-2xs",
                      statusFilter === pill.key
                        ? "bg-primary text-primary-foreground shadow-brand"
                        : "border border-border/80 bg-muted/30 text-muted-foreground hover:bg-muted/70 hover:text-foreground",
                    )}
                  >
                    {pill.label} ({pill.count})
                  </button>
                ))}
              </div>
            </>
          }
        />
      </div>

      {board && (filteredPatients.length > 0 || !patients.length) ? (
        <PatientFlow patients={filteredPatients} openQueue={openQueue} openDoctor={openDoctor} />
      ) : filteredPatients.length === 0 ? (
        <div className="px-4 py-12 text-center text-sm text-muted-foreground">
          {search ? "No matching patients found." : "No visits match this view."}
        </div>
      ) : (
        <div className="@container">
          <table className="w-full table-fixed border-collapse text-sm @max-[860px]:block">
            <thead className="@max-[860px]:sr-only">
              <tr className="border-b border-border/70 bg-muted/20 text-left text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                <th className="w-20 px-4 py-3">Token</th>
                <th className="px-4 py-3">Patient</th>
                {showDoctor && <th className="w-[20%] px-4 py-3">Doctor</th>}
                <th className="hidden w-[12%] px-4 py-3 md:table-cell">Source</th>
                <th className="hidden w-[14%] px-4 py-3 md:table-cell">Wait Time</th>
                <th className="w-[16%] px-4 py-3">Stage</th>
                <th className="w-[12%] px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60 @max-[860px]:block">
              {filteredPatients.map((p) => {
                const isServing = p.stage === "serving";
                const open = isServing ? openDoctor ?? openQueue : openQueue ?? openDoctor;
                const desk = open === openDoctor;
                const isDone = p.stage === "done";
                const isCancelled = p.stage === "cancelled";
                const isNoShow = p.stage === "no_show";
                return (
                  <tr
                    key={p.id}
                    tabIndex={open ? 0 : undefined}
                    aria-label={!open ? undefined : desk ? `Open doctor desk for token ${p.tokenNo}` : `Open queue for token ${p.tokenNo}`}
                    onClick={() => open?.(p.doctor.id)}
                    onKeyDown={(event) => {
                      if (event.target !== event.currentTarget) return;
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        open?.(p.doctor.id);
                      }
                    }}
                    className={cn(
                      "@max-[860px]:grid @max-[860px]:grid-cols-[auto_minmax(0,1fr)_auto] @max-[860px]:items-center @max-[860px]:gap-x-2 @max-[860px]:p-3 @max-[860px]:[&>td]:p-0",
                      open && "cursor-pointer transition-colors hover:bg-muted/40",
                      isServing && "bg-primary/[0.04]",
                    )}
                  >
                    <td className="px-4 py-3 align-middle">
                      <span className="inline-flex items-center rounded-lg bg-primary/10 px-2.5 py-1 font-mono text-xs font-bold text-primary">
                        #{p.tokenNo}
                      </span>
                    </td>
                    <td className={cn("px-4 py-3 align-middle", !showDoctor && "@max-[860px]:row-span-2")}>
                      <div className="flex items-center gap-2.5">
                        <AvatarMark name={p.patientName} tone="teal" className="size-8 rounded-lg text-xs @max-[860px]:hidden" />
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-foreground text-xs">{p.patientName}</p>
                          <p className="truncate text-[11px] text-muted-foreground @min-[860px]:hidden">
                            {bookingSourceLabel(p.source, (p as { online?: boolean }).online)}{p.waitLabel ? " · " + p.waitLabel : ""}
                          </p>
                          {p.caseId && <p className="text-[11px] tabular-nums text-muted-foreground">{p.caseId}</p>}
                          {p.phoneMasked ? (
                            <p className="mt-0.5 flex items-center gap-1 font-mono text-[11px] text-muted-foreground">
                              <Phone className="size-3" />
                              {p.phoneMasked}
                            </p>
                          ) : null}
                        </div>
                      </div>
                    </td>
                    {showDoctor && <td className="px-4 py-3 align-middle @max-[860px]:col-start-2 @max-[860px]:row-start-2">
                      <p className="truncate text-xs font-semibold text-foreground">{p.doctor.name}</p>
                      <p className="mt-0.5 flex items-center gap-1 text-[11px] text-muted-foreground @max-[860px]:hidden">
                        <DoorOpen className="size-3" />
                        {p.doctor.roomNumber ? `Room ${p.doctor.roomNumber}` : "Main OPD"}
                      </p>
                    </td>}
                    <td className="px-4 py-3 align-middle text-xs @max-[860px]:hidden">
                      {p.source === "whatsapp" ? (
                        <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                          <MessageSquare className="size-3" />
                          WhatsApp
                        </span>
                      ) : p.source === "walkin" ? (
                        <span className="inline-flex items-center gap-1 rounded-md bg-sky-500/10 px-2 py-0.5 text-[11px] font-semibold text-sky-700 dark:text-sky-400">
                          <UserCheck className="size-3" />
                          Walk-in
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">
                          {bookingSourceLabel(p.source, (p as { online?: boolean }).online)}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 align-middle text-xs text-muted-foreground font-medium @max-[860px]:hidden">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="size-3 text-muted-foreground" />
                        {isServing ? "In consult" : p.waitLabel || "—"}
                      </span>
                    </td>
                    <td className="px-4 py-3 align-middle @max-[860px]:justify-self-end">
                      {isServing ? (
                        <StatusDot tone="ok" label="In Room" pulse />
                      ) : isDone ? (
                        <StatusDot tone="neutral" label="Checked" />
                      ) : isCancelled ? (
                        <StatusDot tone="neutral" label="Cancelled" />
                      ) : isNoShow ? (
                        <StatusDot tone="warn" label="No-show" />
                      ) : p.position === 0 ? (
                        <StatusDot tone="warn" label="Next Up" pulse />
                      ) : (
                        <StatusDot tone="warn" label={`Wait #${p.position + 1}`} />
                      )}
                    </td>
                    <td className="px-4 py-3 text-right align-middle @max-[860px]:col-start-3 @max-[860px]:row-start-2">
                      {open && <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={(event) => {
                          event.stopPropagation();
                          open?.(p.doctor.id);
                        }}
                        className="h-8 gap-1 px-2.5 @max-[860px]:h-10 text-xs font-semibold text-primary hover:bg-primary/10 hover:text-primary"
                      >
                        {desk ? "Desk" : "Queue"}
                        <ArrowRight className="size-3" />
                      </Button>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
