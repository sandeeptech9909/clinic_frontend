"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { invalidateDoctorRosterQueries } from "@/api/desk/invalidate";
import { doctorsQuery, setDoctorDuty } from "@/api/doctors/doctors.api";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { toast } from "@/components/ui/toaster";
import { useClinicNow } from "@/lib/clinic-clock";
import { formatClinicRange12 } from "@/lib/clinic-hours";
import { getClinicToday, weekdayOf } from "@/lib/dates";
import { useDutyPromptStore } from "@/stores/duty-prompt-store";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Stethoscope } from "lucide-react";

/** How early before the first shift the question may come up. */
const EARLY_MINUTES = 60;
/** Too close to the end of the OPD for new bookings to matter: do not ask. */
const LATE_MINUTES = 30;

function minutesNow(now: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now);
  const hour = Number(parts.find((part) => part.type === "hour")?.value ?? 0);
  const minute = Number(parts.find((part) => part.type === "minute")?.value ?? 0);
  return hour * 60 + minute;
}

const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
};

/**
 * Once a day, when a doctor who is off duty opens the desk during their OPD hours, ask whether to
 * go on duty. Off duty, patients cannot book them on WhatsApp or the QR page, so a doctor who
 * forgot to switch on would quietly lose the day's bookings.
 */
export function DutyPrompt() {
  const session = useQuery(sessionQuery);
  const isDoctor = session.data?.role === "doctor";
  const staffId = session.data?.id ?? "";
  const doctorId = session.data?.doctorId ?? "";
  const timeZone = session.data?.clinic?.timezone || "Asia/Kolkata";
  const doctors = useQuery({ ...doctorsQuery, enabled: isDoctor });
  const now = useClinicNow(60_000);
  const today = getClinicToday(timeZone, now);
  const askedOn = useDutyPromptStore((state) => state.askedOn[staffId]);
  const markAsked = useDutyPromptStore((state) => state.markAsked);
  const queryClient = useQueryClient();

  const goOn = useMutation({
    mutationFn: () => setDoctorDuty(doctorId, true),
    onSuccess: async () => {
      markAsked(staffId, today);
      await invalidateDoctorRosterQueries(queryClient);
      toast.success("You are on duty. Patients can book you now.");
    },
    onError: (reason) => toast.error(reason instanceof Error ? reason.message : "Could not go on duty. Try the switch in the sidebar."),
  });

  const me = doctors.data?.find((doctor) => doctor.id === doctorId);
  if (!isDoctor || !me || me.onDuty || !me.isActive || askedOn === today) return null;
  if (me.leaves.some((leave) => leave.leaveDate.slice(0, 10) === today)) return null;
  const shifts = me.schedules.filter((row) => row.weekday === weekdayOf(today));
  if (shifts.length === 0) return null;
  const minutes = minutesNow(now, timeZone);
  const first = Math.min(...shifts.map((row) => toMinutes(row.startTime)));
  const last = Math.max(...shifts.map((row) => toMinutes(row.endTime)));
  if (minutes < first - EARLY_MINUTES || minutes >= last - LATE_MINUTES) return null;

  const hoursLabel = shifts
    .slice()
    .sort((a, b) => a.startTime.localeCompare(b.startTime))
    .map((row) => formatClinicRange12(row.startTime, row.endTime))
    .join(" and ");

  return (
    <Modal open title={`Good ${minutes < 12 * 60 ? "morning" : minutes < 17 * 60 ? "afternoon" : "evening"}, ${me.name}`} onClose={() => markAsked(staffId, today)} size="md">
      <div className="flex flex-col gap-4">
        <div className="flex items-start gap-3 rounded-xl bg-primary/5 p-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
            <Stethoscope className="size-5" />
          </span>
          <div className="text-sm">
            <p className="font-semibold text-foreground">Your OPD today: {hoursLabel}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              You are off duty, so patients cannot book you on WhatsApp or the booking QR. Go on duty to open today&apos;s bookings.
            </p>
          </div>
        </div>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="ghost" onClick={() => markAsked(staffId, today)}>
            Stay off today
          </Button>
          <Button type="button" loading={goOn.isPending} onClick={() => goOn.mutate()}>
            Go on duty
          </Button>
        </div>
      </div>
    </Modal>
  );
}
