"use client";

import { useMemo, useState } from "react";
import { Stethoscope, Clock, ArrowRight, Phone, DoorOpen } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { ListToolbar } from "@/components/ui/list-toolbar";
import type { QueueCard } from "@/api/queue/queue.api";

export type PatientRowItem = QueueCard & {
  doctor: {
    id: string;
    name: string;
    roomNumber?: string | null;
  };
  stage: "serving" | "waiting" | "done";
};

export function DashboardLiveTable({
  patients = [],
  doctors = [],
  onOpenDesk,
}: {
  patients: PatientRowItem[];
  doctors: Array<{ id: string; name: string }>;
  onOpenDesk: (doctorId: string, stage: PatientRowItem["stage"]) => void;
}) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "serving" | "waiting" | "done" | "whatsapp" | "walkin">("all");
  const [selectedDoctorId, setSelectedDoctorId] = useState<string>("all");

  const filteredPatients = useMemo(() => {
    return patients.filter((p) => {
      if (selectedDoctorId !== "all" && p.doctor.id !== selectedDoctorId) return false;
      if (statusFilter === "serving" && p.stage !== "serving") return false;
      if (statusFilter === "waiting" && p.stage !== "waiting") return false;
      if (statusFilter === "done" && p.stage !== "done") return false;
      if (statusFilter === "whatsapp" && p.source !== "whatsapp") return false;
      if (statusFilter === "walkin" && p.source !== "walkin") return false;
      if (!search.trim()) return true;
      const q = search.toLowerCase().trim();
      return (
        p.patientName.toLowerCase().includes(q) ||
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
      waiting: patients.filter((p) => p.stage === "waiting").length,
      done: patients.filter((p) => p.stage === "done").length,
      whatsapp: patients.filter((p) => p.source === "whatsapp").length,
      walkin: patients.filter((p) => p.source === "walkin").length,
    };
  }, [patients]);

  const pills: Array<{ key: typeof statusFilter; label: string; count: number }> = [
    { key: "all", label: "All", count: counts.all },
    { key: "waiting", label: "Waiting", count: counts.waiting },
    { key: "serving", label: "In room", count: counts.serving },
    { key: "done", label: "Done", count: counts.done },
    { key: "whatsapp", label: "WhatsApp", count: counts.whatsapp },
  ];

  return (
    <div className="flex flex-col overflow-hidden rounded-xl border border-border bg-card">
      <div className="flex flex-col gap-3 border-b border-border px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold">Today&apos;s patients</h3>
            <p className="mt-0.5 text-xs text-muted-foreground">Live list for every lane</p>
          </div>
          <span className="shrink-0 text-xs text-muted-foreground">{patients.length}</span>
        </div>

        <ListToolbar
          search={search}
          onSearch={setSearch}
          placeholder="Search patient, token or phone"
          filterTitle="Filter patients"
          activeCount={(statusFilter !== "all" ? 1 : 0) + (selectedDoctorId !== "all" ? 1 : 0)}
          onReset={() => {
            setStatusFilter("all");
            setSelectedDoctorId("all");
          }}
          filters={
            <>
              {doctors.length > 1 && (
                <div className="flex items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1 text-xs">
                  <Stethoscope className="size-3.5 shrink-0 text-primary" />
                  <select
                    id="chamber-select"
                    value={selectedDoctorId}
                    onChange={(e) => setSelectedDoctorId(e.target.value)}
                    className="cursor-pointer bg-transparent pr-1 text-xs font-medium outline-none"
                    aria-label="Filter by doctor"
                  >
                    <option value="all">All doctors ({doctors.length})</option>
                    {doctors.map((doc) => (
                      <option key={doc.id} value={doc.id}>
                        {doc.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="flex flex-wrap items-center gap-1.5">
                {pills.map((pill) => (
                  <button
                    key={pill.key}
                    type="button"
                    onClick={() => setStatusFilter(pill.key)}
                    className={cn(
                      "rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap sm:py-1",
                      statusFilter === pill.key
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-muted-foreground hover:text-foreground",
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

      {filteredPatients.length === 0 ? (
        <div className="px-4 py-12 text-center text-sm text-muted-foreground">
          {search ? "No matching patients." : "No patients in queue right now."}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] table-fixed border-collapse text-sm">
            <thead>
              <tr className="border-b border-border text-left text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                <th className="w-16 px-4 py-2.5">Token</th>
                <th className="px-4 py-2.5">Patient</th>
                <th className="hidden w-[18%] px-4 py-2.5 sm:table-cell">Doctor</th>
                <th className="hidden w-[12%] px-4 py-2.5 md:table-cell">Source</th>
                <th className="hidden w-[14%] px-4 py-2.5 md:table-cell">Wait</th>
                <th className="w-[16%] px-4 py-2.5">Stage</th>
                <th className="w-[12%] px-4 py-2.5 text-right"> </th>
              </tr>
            </thead>
            <tbody>
              {filteredPatients.map((p) => {
                const isServing = p.stage === "serving";
                const isDone = p.stage === "done";
                return (
                  <tr
                    key={p.id}
                    tabIndex={0}
                    aria-label={isServing ? `Open doctor desk for token ${p.tokenNo}` : `Open queue for token ${p.tokenNo}`}
                    onClick={() => onOpenDesk(p.doctor.id, p.stage)}
                    onKeyDown={(event) => {
                      if (event.target !== event.currentTarget) return;
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        onOpenDesk(p.doctor.id, p.stage);
                      }
                    }}
                    className={cn("cursor-pointer border-b border-border/70 last:border-0 hover:bg-muted/40", isServing && "bg-primary/4")}
                  >
                    <td className="px-4 py-3 align-middle">
                      <span className="font-mono text-xs font-semibold text-primary">#{p.tokenNo}</span>
                    </td>
                    <td className="px-4 py-3 align-middle">
                      <p className="truncate font-medium">{p.patientName}</p>
                      {p.phoneMasked ? (
                        <p className="mt-0.5 flex items-center gap-1 font-mono text-[11px] text-muted-foreground">
                          <Phone className="size-3" />
                          {p.phoneMasked}
                        </p>
                      ) : null}
                    </td>
                    <td className="hidden px-4 py-3 align-middle sm:table-cell">
                      <p className="truncate">{p.doctor.name}</p>
                      <p className="mt-0.5 flex items-center gap-1 text-[11px] text-muted-foreground">
                        <DoorOpen className="size-3" />
                        {p.doctor.roomNumber ? `Room ${p.doctor.roomNumber}` : "Main room"}
                      </p>
                    </td>
                    <td className="hidden px-4 py-3 align-middle text-xs text-muted-foreground md:table-cell">
                      {p.source === "whatsapp" ? "WhatsApp" : p.source === "walkin" ? "Walk-in" : "Web"}
                    </td>
                    <td className="hidden px-4 py-3 align-middle text-xs text-muted-foreground md:table-cell">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="size-3" />
                        {isServing ? "In room" : p.waitLabel || "—"}
                      </span>
                    </td>
                    <td className="px-4 py-3 align-middle">
                      <span
                        className={cn(
                          "inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium",
                          isServing && "bg-primary/10 text-primary",
                          isDone && "bg-muted text-muted-foreground",
                          !isServing && !isDone && "bg-amber-500/10 text-amber-800 dark:text-amber-300",
                        )}
                      >
                        {isServing ? "In room" : isDone ? "Done" : p.position === 0 ? "Next" : `Wait #${p.position + 1}`}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right align-middle">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={(event) => {
                          event.stopPropagation();
                          onOpenDesk(p.doctor.id, p.stage);
                        }}
                        className="text-primary hover:bg-primary/10 hover:text-primary"
                      >
                        {isServing ? "Desk" : "Queue"}
                        <ArrowRight className="size-3" />
                      </Button>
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
