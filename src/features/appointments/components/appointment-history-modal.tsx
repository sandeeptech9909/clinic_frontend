"use client";

import { type AppointmentItem } from "@/api/appointments/appointments.api";
import { patientDetailQuery } from "@/api/patients/patients.api";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Skeleton } from "@/components/ui/skeleton";
import { hasHouseholdVisits } from "@/features/patients/patient-match";
import { useQuery } from "@tanstack/react-query";
import { visitLogLine } from "../appointment-helpers";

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
      title="Appointment history"
      description={`Every visit saved on ${appointment.patientPhoneMasked || "this number"}.`}
      onClose={onClose}
      size="lg"
    >
      <div className="mt-1 flex flex-col gap-3">
        <div className="rounded-2xl border border-border/70 bg-muted/20 p-3.5">
          <p className="text-sm font-bold text-foreground">{appointment.patientName}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {appointment.patientPhoneMasked} · same mobile number, including older bookings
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
          <div className="max-h-[50vh] overflow-auto rounded-2xl border border-border/70">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-muted/70 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-3 py-2">Date</th>
                  <th className="px-3 py-2">Doctor</th>
                  <th className="px-3 py-2">Token</th>
                  <th className="px-3 py-2 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {visits.map((visit, index) => (
                  <tr key={`${visit.visitDate}-${visit.tokenNo}-${index}`}>
                    <td className="px-3 py-2.5 font-mono text-muted-foreground">
                      <div>{visit.visitDate}</div>
                      {mixedPeople &&
                      visit.patientName &&
                      (visit.patientId ?? appointment.patientId) !== appointment.patientId ? (
                        <p className="mt-0.5 font-sans text-[11px] font-semibold text-foreground">
                          {visit.patientName}
                          <span className="ml-1 font-medium text-muted-foreground">(same number)</span>
                        </p>
                      ) : null}
                      {visitLogLine(visit) ? (
                        <p className="mt-0.5 max-w-[240px] font-sans text-[10px] font-medium normal-case tracking-normal">
                          {visitLogLine(visit)}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-3 py-2.5 font-medium text-foreground">{visit.doctorName || "Doctor"}</td>
                    <td className="px-3 py-2.5 font-mono font-bold">#{visit.tokenNo}</td>
                    <td className="px-3 py-2.5 text-right capitalize">{visit.status.replaceAll("_", " ")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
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
