"use client";

import { bookingSourceLabel } from "@/lib/booking-source";
import { type AppointmentItem } from "@/api/appointments/appointments.api";
import { useRevealedPhone } from "@/api/patients/phone";
import { formatTimeFromMinutes } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { CalendarPlus, Clock, History, Lock, MessageSquare, RefreshCw, Stethoscope, X, type LucideIcon } from "lucide-react";
import { useMemo } from "react";
import { canBookNextAppointment, canRescheduleAppointment } from "../appointment-helpers";

// ------------------------------------------------------------------------------------------------
// Appointment Row
// ------------------------------------------------------------------------------------------------
export function AppointmentTableRow({
  appointment,
  index,
  onReschedule,
  onBookNext,
  onHistory,
  onCancel,
  onSuccessAction: _onSuccessAction,
}: {
  appointment: AppointmentItem;
  index?: number;
  onReschedule: () => void;
  /** Books a further visit for this patient; this one stays as it is. */
  onBookNext?: () => void;
  onHistory: () => void;
  onCancel: () => void;
  onSuccessAction: (msg: string) => void;
}) {
  const showNextAppointment = canBookNextAppointment(appointment.status);
  const showReschedule = canRescheduleAppointment(appointment.status);
  const revealed = useRevealedPhone(appointment.patientId);

  const estTimeFormatted = useMemo(() => {
    // Starting clinic standard 09:00 AM (540 mins) + estWaitMinutes
    const startMinutes = 9 * 60;
    const estMinutes = startMinutes + appointment.estWaitMinutes;
    return formatTimeFromMinutes(estMinutes);
  }, [appointment.estWaitMinutes]);

  const initials = useMemo(() => {
    const parts = appointment.patientName.trim().split(" ");
    if (parts.length >= 2) return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
    return appointment.patientName.slice(0, 2).toUpperCase();
  }, [appointment.patientName]);

  return (
    <tr className="hover:bg-muted/30 transition-colors">
      {/* Serial No. */}
      {index !== undefined && (
        <td className="hidden w-12 px-2 py-2 text-center font-mono text-xs font-bold text-muted-foreground sm:table-cell sm:px-3 sm:py-3.5">
          {index}
        </td>
      )}

      {/* Token & EST */}
      <td className="px-2 py-2 sm:px-4 sm:py-3.5 sm:px-5">
        <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
          <span className="rounded-lg border border-primary/20 bg-primary/10 px-1.5 py-0.5 font-mono text-xs font-bold text-primary sm:rounded-xl sm:px-2.5 sm:py-1 sm:text-sm">
            #{appointment.tokenNo}
          </span>
          <div>
            {appointment.timeSlot ? (
              <>
                <p className="hidden whitespace-nowrap font-semibold text-xs text-foreground sm:flex sm:items-center sm:gap-1">
                  <Clock className="size-3 text-muted-foreground" />
                  <span title={appointment.timeSlot}>{appointment.timeSlot.split(" - ")[0]}</span>
                </p>
                <p className="hidden whitespace-nowrap text-[10px] text-muted-foreground sm:block">Booked time</p>
              </>
            ) : (
              <>
                <p className="hidden whitespace-nowrap font-semibold text-xs text-foreground sm:flex sm:items-center sm:gap-1">
                  <Clock className="size-3 text-muted-foreground" />
                  <span title="Estimated time">≈ {estTimeFormatted}</span>
                </p>
                <p className="hidden whitespace-nowrap text-[10px] text-muted-foreground sm:block">
                  {appointment.estWaitMinutes > 0 ? `+${appointment.estWaitMinutes}m queue time` : "First in queue"}
                </p>
              </>
            )}
          </div>
        </div>
      </td>

      {/* Patient */}
      <td className="px-2 py-2 sm:px-4 sm:py-3.5">
        <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
          <div
            className={cn(
              "hidden size-9 shrink-0 place-items-center rounded-xl font-display text-xs font-bold ring-1 sm:grid",
              appointment.patientGender === "female"
                ? "bg-destructive/10 text-destructive ring-destructive/20"
                : appointment.patientGender === "male"
                ? "bg-info/10 text-info ring-info/20"
                : "bg-primary/10 text-primary ring-primary/20",
            )}
          >
            {initials}
          </div>
          <div className="min-w-0">
            <button
              type="button"
              onClick={onHistory}
              className="max-w-[120px] truncate text-left font-semibold text-xs text-foreground hover:text-primary hover:underline sm:max-w-[140px]"
              title="Open patient visits"
            >
              {appointment.patientName}
            </button>
            <div className="flex items-center gap-1 whitespace-nowrap text-[11px] text-muted-foreground">
              {appointment.patientGender && <span className="capitalize">{appointment.patientGender} · </span>}
              <span>{appointment.patientAge ? `${appointment.patientAge}y` : "Age —"}</span>
              <span className="sm:hidden">· {appointment.timeSlot ? appointment.timeSlot.split(" - ")[0] : `≈ ${estTimeFormatted}`}</span>
            </div>
          </div>
        </div>
      </td>

      {/* Doctor */}
      <td className="hidden px-4 py-3.5 sm:table-cell">
        <div className="flex items-center gap-1.5">
          <Stethoscope className="size-3.5 text-primary shrink-0" />
          <span className="font-medium text-xs text-foreground truncate">{appointment.doctorName}</span>
        </div>
      </td>

      {/* Contact */}
      <td className="hidden px-4 py-3.5 md:table-cell">
        <div className="flex items-center gap-1.5">
          {revealed.phone ? (
            <>
              <span className="font-mono text-xs font-medium text-foreground">{revealed.phone}</span>
              <a
                href={`https://wa.me/${revealed.phone.replace(/\D/g, "")}`}
                target="_blank"
                rel="noopener noreferrer"
                className="size-6 grid place-items-center rounded-md bg-success/10 text-success hover:bg-success/20 transition-colors"
                title="Chat on WhatsApp"
              >
                <MessageSquare className="size-3" />
              </a>
            </>
          ) : (
            <>
              <span className="font-mono text-xs text-muted-foreground">{appointment.patientPhoneMasked}</span>
              <button
                type="button"
                onClick={() => revealed.reveal.mutate()}
                className="size-6 grid place-items-center rounded-md text-muted-foreground hover:bg-muted"
                title="Reveal phone"
              >
                <Lock className="size-3" />
              </button>
            </>
          )}
        </div>
      </td>

      {/* Source */}
      <td className="hidden px-4 py-3.5 md:table-cell">
        <span
          className={cn(
            "inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider",
            appointment.source === "walkin"
              ? "bg-warning/10 text-warning border border-warning/20"
              : appointment.source === "whatsapp"
              ? "bg-success/10 text-success border border-success/20"
              : "bg-info/10 text-info border border-info/20",
          )}
        >
          {bookingSourceLabel(appointment.source, appointment.online)}
        </span>
        {appointment.online && appointment.phoneVerified === false ? (
          <span className="mt-1 block text-[10px] font-semibold text-warning" title="Booked online without a code check">
            Not verified
          </span>
        ) : null}
      </td>

      {/* Status */}
      <td className="px-2 py-2 sm:px-4 sm:py-3.5">
        <span
          className={cn(
            "inline-block rounded-md px-2 py-0.5 text-[11px] font-semibold capitalize",
            appointment.status === "done"
              ? "bg-success/10 text-success"
              : appointment.status === "in_consultation"
              ? "bg-info/10 text-info"
              : appointment.status === "arrived"
              ? "bg-warning/10 text-warning"
              :             appointment.status === "cancelled"
              ? "bg-destructive/10 text-destructive"
              : appointment.status === "rescheduled"
              ? "bg-primary/10 text-primary"
              : "bg-muted text-muted-foreground",
          )}
        >
          {appointment.status.replace("_", " ")}
        </span>
      </td>

      {/* Actions: labelled buttons on wide screens, icon buttons on a phone so the row stays one line. */}
      <td className="px-2 py-2 text-right sm:px-4 sm:py-3.5">
        <div className="inline-flex items-center justify-end gap-1">
          <RowAction icon={History} label="History" title="Appointment history for this number" onClick={onHistory} />
          {showNextAppointment ? (
            <RowAction
              icon={CalendarPlus}
              label="Next visit"
              title="Book the patient's next visit — completed visit stays on record"
              tone="primary"
              onClick={appointment.status === "done" ? onReschedule : (onBookNext ?? onReschedule)}
            />
          ) : null}
          {showReschedule ? (
            <RowAction
              icon={RefreshCw}
              label="Reschedule"
              title={appointment.status === "no_show" ? "Move this missed visit to a new date" : "Reschedule appointment"}
              onClick={onReschedule}
            />
          ) : null}
          {showReschedule && appointment.status !== "no_show" ? (
            <button
              type="button"
              onClick={onCancel}
              aria-label="Cancel booking"
              title="Cancel booking"
              className="grid size-9 shrink-0 place-items-center rounded-xl text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
            >
              <X className="size-4" />
            </button>
          ) : null}
        </div>
      </td>
    </tr>
  );
}

function RowAction({
  icon: Icon,
  label,
  title,
  onClick,
  tone = "plain",
}: {
  icon: LucideIcon;
  label: string;
  title: string;
  onClick: () => void;
  tone?: "plain" | "primary";
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-label={label}
      className={cn(
        "inline-flex size-9 shrink-0 items-center justify-center gap-1.5 rounded-xl border text-xs font-semibold transition-colors xl:w-auto xl:px-3",
        tone === "primary"
          ? "border-primary/30 bg-primary/5 text-primary hover:bg-primary/10"
          : "border-border/80 bg-card text-foreground hover:bg-muted",
      )}
    >
      <Icon className={cn("size-4", tone === "plain" && "text-muted-foreground")} />
      <span className="hidden xl:inline">{label}</span>
    </button>
  );
}
