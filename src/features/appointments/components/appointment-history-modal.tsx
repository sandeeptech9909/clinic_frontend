"use client";

import { type AppointmentItem } from "@/api/appointments/appointments.api";
import { patientDetailQuery } from "@/api/patients/patients.api";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Skeleton } from "@/components/ui/skeleton";
import { hasHouseholdVisits } from "@/features/patients/patient-match";
import { useQuery } from "@tanstack/react-query";
import { formatDateLabel } from "@/lib/dates";
import { visitLogLine } from "../appointment-helpers";
import { StatusPill } from "./appointment-table-row";

export function AppointmentHistoryModal({
  appointment,
  onClose,
}: {
  appointment: AppointmentItem;
  onClose: () => void;
}) {
  const detail = useQuery(patientDetailQuery(appointment.patientId));
  const visits = detail.data?.visits ?? [];
  const mixedPeople = hasHouseholdVisits(visits, appointment.patientId);

  return (
    <Modal
      open
      title="Visits"
      description={`Every visit on ${appointment.patientPhoneMasked || "this number"}, newest first.`}
      onClose={onClose}
      size="lg"
    >
      <div className="mt-1 flex flex-col gap-3">
        <div className="rounded-2xl border border-border/70 bg-muted/20 p-3.5">
          <p className="text-[15px] font-semibold text-foreground">{appointment.patientName}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {[appointment.patientGender ? appointment.patientGender[0]!.toUpperCase() + appointment.patientGender.slice(1) : null, appointment.patientAge != null ? `${appointment.patientAge} y` : null, appointment.patientPhoneMasked].filter(Boolean).join(" · ")}
          </p>
        </div>
        {mixedPeople ? (
          <p className="rounded-xl border border-amber-200/80 bg-amber-50 px-3 py-2 text-[11px] font-medium text-amber-900 dark:border-amber-900/40 dark:bg-amber-950/40 dark:text-amber-100">
            Shared mobile — other people on this number are labelled by name below.
          </p>
        ) : null}
        {detail.isPending ? (
          <Skeleton className="h-24 rounded-2xl" />
        ) : visits.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border/80 p-6 text-center text-xs text-muted-foreground">
            No visits are saved for this number yet.
          </p>
        ) : (
          <ul className="max-h-[50vh] divide-y divide-border/50 overflow-auto rounded-2xl border border-border/70">
            {visits.map((visit, index) => {
              const someoneElse = mixedPeople && visit.patientName && (visit.patientId ?? appointment.patientId) !== appointment.patientId;
              const line = visitLogLine(visit);
              return (
                <li key={`${visit.visitDate}-${visit.tokenNo}-${index}`} className="flex items-start gap-3 px-3.5 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-[13.5px] font-semibold text-foreground">
                      {formatDateLabel(visit.visitDate)} {visit.visitDate.slice(0, 4)}
                      <span className="font-normal text-muted-foreground"> · {visit.doctorName || "Doctor"} · #{visit.tokenNo}</span>
                    </p>
                    {someoneElse ? (
                      <p className="mt-0.5 text-[12px] font-semibold text-foreground">
                        {visit.patientName} <span className="font-normal text-muted-foreground">(same number)</span>
                      </p>
                    ) : null}
                    {line ? <p className="mt-0.5 text-[12px] text-muted-foreground">{line}</p> : null}
                  </div>
                  <StatusPill status={visit.status} />
                </li>
              );
            })}
          </ul>
        )}
        <div className="flex justify-end border-t border-border/60 pt-3">
          <Button type="button" variant="ghost" onClick={onClose} className="h-10 text-xs font-semibold">
            Close
          </Button>
        </div>
      </div>
    </Modal>
  );
}
