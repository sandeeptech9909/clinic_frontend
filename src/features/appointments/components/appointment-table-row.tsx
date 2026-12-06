"use client";

import { bookingSourceLabel } from "@/lib/booking-source";
import { type AppointmentItem } from "@/api/appointments/appointments.api";
import { useRevealedPhone } from "@/api/patients/phone";
import { formatTimeFromMinutes } from "@/lib/dates";
import { cn } from "@/lib/utils";
import {
  CalendarPlus,
  Eye,
  History,
  MessageCircle,
  RefreshCw,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  canBookNextAppointment,
  canRescheduleAppointment,
} from "../appointment-helpers";

/** How the desk says each status, and its colour. */
export const STATUS_META: Record<string, { label: string; className: string }> =
  {
    booked: { label: "Booked", className: "bg-muted text-foreground/80" },
    arrived: { label: "Arrived", className: "bg-warning/12 text-warning" },
    in_consultation: {
      label: "With doctor",
      className: "bg-info/12 text-info",
    },
    done: { label: "Done", className: "bg-success/12 text-success" },
    no_show: {
      label: "Missed",
      className: "bg-destructive/8 text-destructive/90",
    },
    cancelled: {
      label: "Cancelled",
      className:
        "bg-destructive/8 text-destructive/90 line-through decoration-1",
    },
    rescheduled: { label: "Moved", className: "bg-primary/10 text-primary" },
  };

export function statusMeta(status: string) {
  return (
    STATUS_META[status] ?? {
      label: status.replace(/_/g, " "),
      className: "bg-muted text-muted-foreground",
    }
  );
}

/**
 * When to expect the patient: the slot they booked, or, for a queue visit still to come, the
 * doctor's start that day plus the wait in front of them. Finished visits show no time.
 */
export function visitTime(
  appointment: AppointmentItem,
  shiftStartMin?: number | null,
) {
  if (appointment.timeSlot)
    return appointment.timeSlot.split(" - ")[0]?.toLowerCase() ?? null;
  const upcoming =
    appointment.status === "booked" || appointment.status === "arrived";
  if (!upcoming || shiftStartMin == null) return null;
  return `~${formatTimeFromMinutes(shiftStartMin + appointment.estWaitMinutes).toLowerCase()}`;
}

type RowProps = {
  appointment: AppointmentItem;
  /** The doctor's first start that day, in minutes after midnight. */
  shiftStartMin?: number | null;
  showDoctor?: boolean;
  /** The doctor is on leave that day: the patient was told on WhatsApp; the desk follows up. */
  doctorOnLeave?: boolean;
  onReschedule: () => void;
  /** Books a further visit for this patient; this one stays as it is. */
  onBookNext?: () => void;
  onHistory: () => void;
  onCancel: () => void;
};

function useRowActions({
  appointment,
  onReschedule,
  onBookNext,
  onCancel,
}: RowProps) {
  const actions: Array<{
    key: string;
    icon: LucideIcon;
    label: string;
    title: string;
    onClick: () => void;
    tone?: "primary" | "danger";
  }> = [];
  if (canBookNextAppointment(appointment.status)) {
    actions.push({
      key: "next",
      icon: CalendarPlus,
      label: "Next visit",
      title: "Book this patient's next visit; this one stays on record",
      tone: "primary",
      onClick:
        appointment.status === "done"
          ? onReschedule
          : (onBookNext ?? onReschedule),
    });
  }
  if (canRescheduleAppointment(appointment.status)) {
    actions.push({
      key: "move",
      icon: RefreshCw,
      label: appointment.status === "no_show" ? "New date" : "Move",
      title:
        appointment.status === "no_show"
          ? "Give this missed visit a new date"
          : "Move to another day or time",
      onClick: onReschedule,
    });
  }
  // A missed visit gets a new date; it is not cancelled.
  if (
    canRescheduleAppointment(appointment.status) &&
    appointment.status !== "no_show"
  ) {
    actions.push({
      key: "cancel",
      icon: X,
      label: "Cancel",
      title: "Cancel this booking",
      tone: "danger",
      onClick: onCancel,
    });
  }
  // A visit still to come: moving it is the usual job, so that one leads.
  if (appointment.status === "booked")
    actions.sort((a, b) => (a.key === "move" ? -1 : b.key === "move" ? 1 : 0));
  return actions;
}

function QueueNumber({ tokenNo }: { tokenNo: number }) {
  return (
    <span
      className="inline-grid h-7 min-w-9 place-items-center rounded-lg bg-primary/10 px-2 text-[13px] font-semibold tabular-nums text-primary"
      title={`Queue number ${tokenNo}`}
    >
      #{tokenNo}
    </span>
  );
}

/** A visit still open on its doctor's leave day: call the patient or move the visit. */
function LeaveTag() {
  return (
    <span
      className="inline-flex items-center rounded-md bg-amber-500/12 px-1.5 py-0.5 text-[11px] font-semibold whitespace-nowrap text-amber-700 dark:text-amber-400"
      title="The doctor is on leave this day. The patient was asked on WhatsApp to pick another day; call them if they have not."
    >
      Doctor on leave
    </span>
  );
}

export function StatusPill({ status }: { status: string }) {
  const meta = statusMeta(status);
  return (
    <span
      className={cn(
        "inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-[12px] font-semibold",
        meta.className,
      )}
    >
      {meta.label}
    </span>
  );
}

function ageLine(appointment: AppointmentItem) {
  const gender = appointment.patientGender
    ? appointment.patientGender[0]!.toUpperCase() +
      appointment.patientGender.slice(1)
    : null;
  const age =
    appointment.patientAge != null ? `${appointment.patientAge} y` : null;
  return [gender, age].filter(Boolean).join(" · ");
}

/** One visit as a table row, for a computer or tablet. */
export function AppointmentTableRow(props: RowProps) {
  const { appointment, shiftStartMin, showDoctor = true, onHistory } = props;
  const revealed = useRevealedPhone(appointment.patientId);
  const actions = useRowActions(props);
  const time = visitTime(appointment, shiftStartMin);
  const faded =
    appointment.status === "cancelled" || appointment.status === "no_show";

  return (
    <tr
      className={cn(
        "group transition-colors hover:bg-muted/30",
        faded && "text-muted-foreground",
      )}
    >
      <td className="py-3 pr-2 pl-4">
        <div className="flex items-center gap-2.5">
          <QueueNumber tokenNo={appointment.tokenNo} />
          <span className="text-[12.5px] whitespace-nowrap text-muted-foreground tabular-nums">
            {time ?? ""}
          </span>
        </div>
      </td>
      <td className="px-3 py-3">
        <button
          type="button"
          onClick={onHistory}
          className="block max-w-[220px] truncate text-left text-[14px] font-semibold text-foreground hover:text-primary hover:underline"
          title="See this patient's visits"
        >
          {appointment.patientName}
        </button>
        <p className="text-[12px] text-muted-foreground">
          {ageLine(appointment) || "—"}
        </p>
      </td>
      <td className="hidden px-3 py-3 lg:table-cell">
        {revealed.phone ? (
          <span className="inline-flex items-center gap-1.5">
            <span className="text-[13px] tabular-nums text-foreground">
              {revealed.phone}
            </span>
            <a
              href={`https://wa.me/${revealed.phone.replace(/\D/g, "")}`}
              target="_blank"
              rel="noopener noreferrer"
              className="grid size-7 place-items-center rounded-lg text-success hover:bg-success/10"
              title="Chat on WhatsApp"
              aria-label="Chat on WhatsApp"
            >
              <MessageCircle className="size-3.5" />
            </a>
          </span>
        ) : appointment.patientPhoneMasked ? (
          <button
            type="button"
            onClick={() => revealed.reveal.mutate()}
            className="inline-flex items-center gap-1.5 rounded-lg px-1.5 py-1 -ml-1.5 text-[13px] tabular-nums text-muted-foreground hover:bg-muted hover:text-foreground"
            title="Show the full number"
          >
            {appointment.patientPhoneMasked.replace(/[•*]+/g, "•••• ")}
            <Eye className="size-3.5" />
          </button>
        ) : (
          <span className="text-[13px] text-muted-foreground">—</span>
        )}
      </td>
      {showDoctor ? (
        <td className="hidden px-3 py-3 text-[13px] text-foreground md:table-cell">
          {appointment.doctorName}
        </td>
      ) : null}
      <td className="hidden px-3 py-3 xl:table-cell">
        <span className="text-[13px] text-muted-foreground">
          {bookingSourceLabel(appointment.source, appointment.online)}
        </span>
        {appointment.online && appointment.phoneVerified === false ? (
          <span
            className="block text-[11.5px] font-semibold text-warning"
            title="Booked online without a code check"
          >
            Number not checked
          </span>
        ) : null}
      </td>
      <td className="px-3 py-3">
        <div className="flex flex-wrap items-center gap-1">
          <StatusPill status={appointment.status} />
          {props.doctorOnLeave ? <LeaveTag /> : null}
        </div>
      </td>
      <td className="py-3 pr-4 pl-2 text-right">
        <div className="inline-flex items-center justify-end gap-1">
          <IconAction
            icon={History}
            label="Visits"
            title="This patient's visits"
            onClick={onHistory}
          />
          {actions.map((action, index) => (
            <IconAction {...action} key={action.key} labelled={index === 0} />
          ))}
        </div>
      </td>
    </tr>
  );
}

/** One visit as a card, for a phone. */
export function AppointmentCardRow(props: RowProps) {
  const { appointment, shiftStartMin, showDoctor = true, onHistory } = props;
  const actions = useRowActions(props);
  const time = visitTime(appointment, shiftStartMin);
  const meta = [
    time,
    showDoctor ? appointment.doctorName : null,
    bookingSourceLabel(appointment.source, appointment.online),
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <li className="flex items-start gap-3 px-4 py-3">
      <QueueNumber tokenNo={appointment.tokenNo} />
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <button
            type="button"
            onClick={onHistory}
            className="min-w-0 truncate text-left text-[14.5px] font-semibold text-foreground"
          >
            {appointment.patientName}
          </button>
          <span className="flex shrink-0 items-center gap-1">
            {props.doctorOnLeave ? <LeaveTag /> : null}
            <StatusPill status={appointment.status} />
          </span>
        </div>
        <p className="mt-0.5 truncate text-[12.5px] text-muted-foreground">
          {[ageLine(appointment), meta].filter(Boolean).join(" · ")}
        </p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {actions.map((action) => (
            <button
              key={action.key}
              type="button"
              onClick={action.onClick}
              title={action.title}
              className={cn(
                "inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[12.5px] font-semibold",
                action.tone === "primary" &&
                  "border-primary/30 bg-primary/5 text-primary",
                action.tone === "danger" &&
                  "border-border/80 text-muted-foreground",
                !action.tone && "border-border/80 text-foreground",
              )}
            >
              <action.icon className="size-3.5" />
              {action.label}
            </button>
          ))}
          <button
            type="button"
            onClick={onHistory}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-[12.5px] font-semibold text-muted-foreground"
          >
            <History className="size-3.5" />
            Visits
          </button>
        </div>
      </div>
    </li>
  );
}

function IconAction({
  icon: Icon,
  label,
  title,
  onClick,
  tone,
  labelled = false,
}: {
  icon: LucideIcon;
  label: string;
  title: string;
  onClick: () => void;
  tone?: "primary" | "danger";
  labelled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-label={label}
      className={cn(
        "inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-lg text-[12.5px] font-semibold transition-colors",
        labelled ? "border px-2.5" : "w-8",
        tone === "primary" &&
          "border-primary/30 bg-primary/5 text-primary hover:bg-primary/10",
        tone === "danger" &&
          "text-muted-foreground hover:bg-destructive/10 hover:text-destructive",
        !tone &&
          (labelled
            ? "border-border/80 text-foreground hover:bg-muted"
            : "text-muted-foreground hover:bg-muted hover:text-foreground"),
      )}
    >
      <Icon className="size-4" />
      {labelled ? <span className="hidden xl:inline">{label}</span> : null}
    </button>
  );
}
