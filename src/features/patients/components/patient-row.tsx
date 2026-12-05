"use client";

import { type PatientsPage } from "@/api/patients/patients.api";
import { useRevealedPhone } from "@/api/patients/phone";
import { formatDateLabel } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { Eye, ListPlus, MessageCircle, Trash2 } from "lucide-react";

export type PatientRowItem = PatientsPage["items"][number];

type RowProps = {
  patient: PatientRowItem;
  today: string;
  owner: boolean;
  desk: boolean;
  onOpen: () => void;
  onQueue: () => void;
  onDelete: () => void;
};

function genderAge(patient: PatientRowItem) {
  const gender = patient.gender ? patient.gender[0]!.toUpperCase() + patient.gender.slice(1) : null;
  return [gender, patient.age != null ? `${patient.age} y` : null].filter(Boolean).join(" · ");
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  return (parts.length >= 2 ? `${parts[0]![0]}${parts[parts.length - 1]![0]}` : name.slice(0, 2)).toUpperCase();
}

/** "Today", "Yesterday", "Fri, 4 Dec", with the year only when it is not this year. */
function dayWord(date: string, today: string) {
  if (date === today) return "Today";
  const label = formatDateLabel(date);
  return date.slice(0, 4) === today.slice(0, 4) ? label : `${label} ${date.slice(0, 4)}`;
}

function VisitLine({ patient, today }: { patient: PatientRowItem; today: string }) {
  if (patient.nextVisit) {
    return (
      <span className="text-primary">
        Booked {dayWord(patient.nextVisit, today).replace(/^Today$/, "today")}
      </span>
    );
  }
  if (patient.lastVisit) return <span>Last seen {dayWord(patient.lastVisit, today).replace(/^Today$/, "today")}</span>;
  return <span>No visit yet</span>;
}

function Avatar({ name }: { name: string }) {
  return (
    <span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary/10 text-[12px] font-semibold text-primary" aria-hidden="true">
      {initials(name)}
    </span>
  );
}

/** One patient as a table row, for a computer or tablet. */
export function PatientTableRow({ patient, today, owner, desk, onOpen, onQueue, onDelete }: RowProps) {
  const revealed = useRevealedPhone(patient.id);
  return (
    <tr className="group transition-colors hover:bg-muted/30">
      <td className="py-2.5 pr-3 pl-4">
        <button
          type="button"
          onClick={onOpen}
          className="flex min-w-0 items-center gap-3 rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label={`View details for ${patient.name}`}
        >
          <Avatar name={patient.name} />
          <span className="min-w-0">
            <span className="block truncate text-[14px] font-semibold text-foreground group-hover:text-primary">{patient.name}</span>
            <span className="block text-[12px] text-muted-foreground">{genderAge(patient) || "—"}</span>
          </span>
        </button>
      </td>
      <td className="hidden px-3 py-2.5 md:table-cell">
        {desk && revealed.phone ? (
          <span className="inline-flex items-center gap-1.5">
            <span className="text-[13px] tabular-nums text-foreground">{revealed.phone}</span>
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
        ) : desk ? (
          <button
            type="button"
            onClick={() => revealed.reveal.mutate()}
            disabled={revealed.reveal.isPending}
            className="-ml-1.5 inline-flex items-center gap-1.5 rounded-lg px-1.5 py-1 text-[13px] tabular-nums text-muted-foreground hover:bg-muted hover:text-foreground"
            title="Show the full number"
          >
            {patient.phoneMasked.replace(/[•*]+/g, "•••• ")}
            <Eye className="size-3.5" />
          </button>
        ) : (
          <span className="text-[13px] tabular-nums text-muted-foreground">{patient.phoneMasked}</span>
        )}
      </td>
      <td className="hidden px-3 py-2.5 lg:table-cell">
        <p className="text-[13px] text-foreground">
          <VisitLine patient={patient} today={today} />
        </p>
        {patient.visits > 0 ? <p className="text-[12px] text-muted-foreground">{`${patient.visits} ${patient.visits === 1 ? "visit" : "visits"}`}</p> : null}
      </td>
      <td className="py-2.5 pr-4 pl-2 text-right">
        <div className="inline-flex items-center justify-end gap-1">
          {desk ? (
            <button
              type="button"
              onClick={onQueue}
              title="Add to today's queue"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-primary/30 bg-primary/5 px-2.5 text-[12.5px] font-semibold text-primary hover:bg-primary/10"
            >
              <ListPlus className="size-4" />
              <span className="hidden xl:inline">Add to queue</span>
            </button>
          ) : null}
          {owner ? (
            <button
              type="button"
              onClick={onDelete}
              title="Delete patient"
              aria-label={`Delete ${patient.name}`}
              className="grid size-8 place-items-center rounded-lg text-muted-foreground opacity-60 hover:bg-destructive/10 hover:text-destructive hover:opacity-100 group-hover:opacity-100"
            >
              <Trash2 className="size-4" />
            </button>
          ) : null}
        </div>
      </td>
    </tr>
  );
}

/** One patient as a card, for a phone. */
export function PatientCardRow({ patient, today, desk, onOpen, onQueue }: RowProps) {
  return (
    <li className="flex items-center gap-3 px-4 py-3">
      <button type="button" onClick={onOpen} className="flex min-w-0 flex-1 items-center gap-3 text-left" aria-label={`View details for ${patient.name}`}>
        <Avatar name={patient.name} />
        <span className="min-w-0">
          <span className="block truncate text-[14.5px] font-semibold text-foreground">{patient.name}</span>
          <span className="block truncate text-[12.5px] text-muted-foreground">
            {genderAge(patient)}
            {genderAge(patient) ? " · " : ""}
            <VisitLine patient={patient} today={today} />
          </span>
        </span>
      </button>
      {desk ? (
        <button
          type="button"
          onClick={onQueue}
          aria-label={`Add ${patient.name} to today's queue`}
          className={cn("grid size-10 shrink-0 place-items-center rounded-xl border border-primary/30 bg-primary/5 text-primary")}
        >
          <ListPlus className="size-4.5" />
        </button>
      ) : null}
    </li>
  );
}
