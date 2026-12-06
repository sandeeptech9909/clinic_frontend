"use client";

import { ApiError } from "@/api/client";
import { invalidateDeskQueries, invalidateDoctorRosterQueries } from "@/api/desk/invalidate";
import { getLeaveImpact, handoffDoctorToday } from "@/api/doctors/doctors.api";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRightLeft, Loader2, TriangleAlert } from "lucide-react";
import { useState } from "react";

export const VISIT_STATE: Record<string, string> = {
  booked: "Booked",
  arrived: "At the clinic",
  in_consultation: "In the room",
};

/**
 * A doctor on leave today who still has open visits: the desk (or the doctor) moves them all to a
 * doctor working today in one tap. Each patient gets the new token on WhatsApp. Shows nothing when
 * there is nobody left to move.
 */
export function LeaveTodayMover({
  doctorId,
  doctorName,
  todayIso,
  className,
}: {
  doctorId: string;
  doctorName: string;
  todayIso: string;
  className?: string;
}) {
  const queryClient = useQueryClient();
  const impact = useQuery({
    queryKey: ["leave-impact", doctorId, todayIso],
    queryFn: () => getLeaveImpact(doctorId, [todayIso]),
    enabled: Boolean(doctorId && todayIso),
  });
  const visits = impact.data?.days[0]?.visits ?? [];
  const takers = impact.data?.takers ?? [];
  const [picked, setPicked] = useState("");
  const target = takers.find((row) => row.id === picked) ?? takers[0];

  const move = useMutation({
    mutationFn: () => handoffDoctorToday(doctorId, target!.id),
    onSuccess: async (result) => {
      await Promise.all([
        invalidateDeskQueries(queryClient),
        invalidateDoctorRosterQueries(queryClient),
        queryClient.invalidateQueries({ queryKey: ["leave-impact"] }),
      ]);
      toast.success(
        result.left.length > 0
          ? `${result.moved} moved to ${result.targetDoctorName}. ${result.left.length} could not move: ${result.left[0]!.reason}`
          : `${result.moved} patient${result.moved === 1 ? "" : "s"} moved to ${result.targetDoctorName}. Each got the new token on WhatsApp.`,
      );
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not move the patients. Try again."),
  });

  if (visits.length === 0) return null;
  const atClinic = visits.filter((visit) => visit.status !== "booked").length;

  return (
    <div className={cn("rounded-2xl border border-amber-500/30 bg-amber-500/[0.07] p-3.5", className)} role="status">
      <div className="flex items-start gap-2.5">
        <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-600" />
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-semibold text-foreground">
            {doctorName} is on leave today. {visits.length} patient{visits.length === 1 ? " is" : "s are"} still in the queue.
          </p>
          <p className="mt-0.5 text-[12px] text-muted-foreground">
            {atClinic > 0 ? `${atClinic} already at the clinic. ` : ""}
            {takers.length > 0
              ? "Move them all to a doctor working today. Each patient gets the new token on WhatsApp."
              : "No other doctor works today with free places. Tell them at the desk, or cancel their visits; booked patients already got the leave notice."}
          </p>
          <p className="mt-1.5 truncate text-[12px] text-foreground/80">
            {visits.map((visit) => `#${visit.tokenNo} ${visit.patientName} (${VISIT_STATE[visit.status] ?? visit.status})`).join(" · ")}
          </p>
        </div>
      </div>
      {takers.length > 0 && target ? (
        <div className="mt-3 flex flex-wrap items-center gap-2 sm:pl-6.5">
          <Select
            variant="pill"
            aria-label="Move to doctor"
            value={target.id}
            onChange={(event) => setPicked(event.target.value)}
          >
            {takers.map((row) => (
              <option key={row.id} value={row.id}>
                {row.name} ({row.free} free)
              </option>
            ))}
          </Select>
          <Button type="button" size="sm" disabled={move.isPending} onClick={() => move.mutate()}>
            {move.isPending ? <Loader2 className="size-3.5 animate-spin" /> : <ArrowRightLeft className="size-3.5" />}
            Move all {visits.length} to {target.name}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
