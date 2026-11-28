"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { ApiError } from "@/api/client";
import {
  clinicWhatsAppTemplatesQuery,
  creditsQuery,
  updateSettings,
  type ClinicAutomation,
} from "@/api/settings/settings.api";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Lock, MessageCircle } from "lucide-react";
import { TEMPLATE_TONE_PILL, findTemplateRow, templateStatusInfo } from "./whatsapp-template-status";

type Switch = {
  key: keyof ClinicAutomation;
  title: string;
  detail: string;
  /** Meta template name, to show how many went out this month. */
  template?: string;
  /** Plan flag the message needs; the switch shows locked without it. */
  needs?: "allowGoogleReview" | "allowAdvancedAutomation";
};

const NEEDS_LABEL: Record<NonNullable<Switch["needs"]>, string> = {
  allowGoogleReview: "Pro",
  allowAdvancedAutomation: "Pro",
};

const GROUPS: Array<{ title: string; note?: string; items: Switch[] }> = [
  {
    title: "Booking",
    items: [
      { key: "bookingConfirmation", template: "visit_booked", title: "Booking confirmed", detail: "Queue number and date, right after a booking." },
      { key: "bookingCancelled", template: "booking_cancelled", title: "Cancelled by clinic", detail: "When the desk cancels a booking. Patients can reply REBOOK." },
      { key: "leaveNotice", template: "leave_notice", title: "Doctor on leave", detail: "Booked patients are asked to pick another day." },
    ],
  },
  {
    title: "Visit day",
    items: [
      { key: "reminderEvening", template: "reminder_tomorrow", title: "Evening reminder", detail: "6 pm the day before the visit." },
      { key: "reminderMorning", template: "reminder_today", title: "Reminder on the day", detail: "About an hour before the booked time, with the live queue link. Queue visits booked earlier get it before the doctor's first shift." },
      { key: "turnAlert", template: "turn_alert", title: "Turn alert", detail: "When only a few patients are ahead. Set how many in Clinic profile." },
      { key: "yourTurn", template: "your_turn", title: "It's your turn", detail: "When the patient is called into the room." },
      { key: "delayNotice", template: "delay_update", title: "Running late", detail: "When the desk marks the doctor late." },
      { key: "chamberHandoff", template: "chamber_refer", title: "Referred to another doctor", detail: "New doctor and queue number after a handoff." },
      {
        key: "paymentReminder",
        template: "visit_payment_due",
        title: "Fee due reminder",
        detail: "When the desk taps Pay on a Due visit. Pro with Razorpay/UPI sends a pay link; otherwise it asks them to pay at the desk.",
      },
    ],
  },
  {
    title: "After the visit",
    items: [
      {
        key: "paymentReceipt",
        template: "payment_receipt",
        title: "Payment receipt",
        detail: "When the desk marks Paid, or taps Send receipt — patient gets a private PDF link (GST invoice if GSTIN is set).",
      },
      { key: "prescriptionSummary", template: "prescription_summary", title: "Prescription", detail: "Medicines, advice and the PDF link when the doctor taps Save & Send Rx." },
      { key: "npsFeedback", template: "nps_feedback", title: "Google review request", detail: "After a finished visit, with your review link.", needs: "allowGoogleReview" },
      { key: "followUpRecall", template: "follow_up_recall", title: "Follow-up due", detail: "On the follow-up date the doctor set." },
      {
        key: "doseReminders",
        template: "medicine_dose_reminder",
        title: "Medicine time reminders",
        detail: "Add-on. At each dose time (8 am, 1:30 pm, 6 pm, 9 pm) for prescriptions where the doctor ticks it. About 2 messages a day per patient, from your credits.",
      },
    ],
  },
  {
    title: "Bring patients back",
    note: "Sent 9 am to 8 pm. Patients can reply STOP to end them.",
    items: [
      { key: "noShowRebook", template: "no_show_rebook", title: "Missed visit", detail: "When the desk marks missed (or overnight auto-close), asks them to pick a new day on WhatsApp." },
      { key: "refillReminders", template: "refill_reminder", title: "Medicine refill", detail: "3 days before a course of 14 days or more runs out." },
      { key: "chronicRecalls", template: "chronic_recall", title: "Periodic check-up", detail: "For patients you set a recall on, from the Patients page." },
    ],
  },
  {
    title: "Run the clinic",
    note: "Pro and Enterprise",
    items: [
      {
        key: "doctorBrief",
        template: "doctor_brief",
        title: "Doctor's morning brief",
        detail: "An hour before the first shift, each doctor gets today's bookings and their queue link on their own WhatsApp.",
        needs: "allowAdvancedAutomation",
      },
      {
        key: "longWaitAlert",
        title: "Long-wait alert",
        detail: `The desk is alerted when 15 patients wait for one doctor, or the first in line has waited an hour. Free.`,
        needs: "allowAdvancedAutomation",
      },
      {
        key: "weeklyReport",
        title: "Weekly report email",
        detail: "Every Monday morning: last week's visits, turn-up rate, new patients, fees and each doctor's count. Free.",
        needs: "allowAdvancedAutomation",
      },
    ],
  },
];

/** A lab sends its own lab_* messages on the same switches; doctor-only ones are left out. */
const LAB_GROUPS: Array<{ title: string; note?: string; items: Switch[] }> = [
  {
    title: "Booking",
    items: [
      { key: "bookingConfirmation", template: "lab_booked", title: "Tests booked", detail: "Tests, total, time and fasting, right after a booking. Patients can cancel or change from the message." },
      { key: "bookingCancelled", template: "lab_cancelled", title: "Cancelled by the lab", detail: "When the desk cancels a booking, with a button to book a new day." },
    ],
  },
  {
    title: "Collection day",
    items: [
      { key: "reminderEvening", template: "lab_reminder_tomorrow", title: "Evening reminder", detail: "6 pm the day before: tests, time, place and how long to fast." },
      { key: "reminderMorning", template: "lab_reminder_today", title: "Reminder on the day", detail: "About an hour before the booked time. Not sent when the booking was made less than 90 minutes before." },
      { key: "turnAlert", template: "lab_collector_on_way", title: "Collector on the way", detail: "Home collection: when the desk taps On the way, with the collector's name." },
      { key: "yourTurn", template: "lab_sample_collected", title: "Sample collected", detail: "When the sample is taken, with when the report will be ready." },
    ],
  },
  {
    title: "Reports",
    items: [
      { key: "prescriptionSummary", template: "lab_report_ready", title: "Report ready", detail: "A private PDF link when you upload the report. The link works for 90 days." },
      { key: "npsFeedback", template: "lab_review", title: "Google review request", detail: "After the report is sent, with your review link.", needs: "allowGoogleReview" },
    ],
  },
  {
    title: "Bring patients back",
    note: "Sent 9 am to 8 pm. Patients can reply STOP to end them.",
    items: [{ key: "noShowRebook", template: "lab_missed", title: "Missed visit", detail: "Asks patients who did not come for their tests to pick a new day." }],
  },
  {
    title: "Run the lab",
    note: "Pro and Enterprise",
    items: [
      {
        key: "weeklyReport",
        title: "Weekly report email",
        detail: "Every Monday morning: last week's visits, new patients and money collected. Free.",
        needs: "allowAdvancedAutomation",
      },
    ],
  },
];

export function AutomationCard() {
  const session = useQuery(sessionQuery);
  const credits = useQuery({ ...creditsQuery, enabled: session.data?.role === "owner" });
  const queryClient = useQueryClient();
  const templates = useQuery({ ...clinicWhatsAppTemplatesQuery, staleTime: 60_000 });
  const templateRows = templates.data?.connected ? templates.data.templates : undefined;
  const clinic = session.data?.clinic;
  const save = useMutation({
    mutationFn: (change: Partial<ClinicAutomation>) => {
      if (!clinic) throw new Error("Clinic is still loading");
      return updateSettings({
        name: clinic.name,
        address: clinic.address,
        phone: clinic.phone,
        turnAlertAhead: clinic.turnAlertAhead,
        automation: change,
      });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: sessionQuery.queryKey });
    },
  });
  if (!clinic?.automation) return null;
  const automation = clinic.automation;
  const usage = credits.data?.usage ?? {};
  // Starter sends a fixed set of the essential messages; Pro and Enterprise choose their own.
  const canChoose = clinic.allowChooseAutomation === true;
  const isLab = clinic.kind === "lab";
  const groups = isLab ? LAB_GROUPS : GROUPS;
  const onCount = groups.flatMap((group) => group.items).filter((item) => automation[item.key]).length;
  const total = groups.flatMap((group) => group.items).length;

  return (
    <section
      id="whatsapp-messages"
      className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-border/70 bg-card"
    >
      <div className="flex shrink-0 items-start justify-between gap-3 border-b border-border/60 px-4 py-4 sm:px-5">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-base font-semibold tracking-tight text-foreground sm:text-[17px]">
            <MessageCircle className="size-4 text-success" />
            WhatsApp messages
          </h2>
          <p className="mt-1 text-[12px] leading-relaxed text-muted-foreground sm:text-[13px]">
            {canChoose
              ? `Choose what your ${isLab ? "lab" : "clinic"} sends on its own. ${onCount} of ${total} are on. Each send uses 1 credit; patient replies stay free.`
              : `Starter sends the ${onCount} essential visit messages below, within your monthly message limit. Choosing WhatsApp messages, recalls and reviews come with Pro — you can still turn the free evening email on or off.`}
          </p>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 py-4 sm:px-5 sm:py-5">
      {groups.map((group) => (
        <div key={group.title} className="flex flex-col gap-1.5">
          <div className="flex items-baseline justify-between gap-2 px-0.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">{group.title}</p>
            {group.note ? <p className="text-[10.5px] text-muted-foreground">{group.note}</p> : null}
          </div>
          <div className="divide-y divide-border/70 overflow-hidden rounded-xl border border-border/80">
            {group.items.map((item) => {
              // On Starter nothing is switchable: a message is either part of the fixed set or a Pro one.
              const included = !canChoose && automation[item.key];
              const locked = !canChoose || (item.needs ? !clinic[item.needs] : false);
              const on = automation[item.key] && (included || !locked);
              const sent = item.template ? (usage[item.template] ?? 0) : 0;
              const row = item.template ? findTemplateRow(templateRows, item.template) : undefined;
              const info = row ? templateStatusInfo(row.status) : null;
              return (
                <div key={item.key} className={cn("flex items-center gap-3 bg-card px-3 py-2.5", !on && "bg-muted/30")}>
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-1.5 text-[13.5px] font-semibold text-foreground">
                      {item.title}
                      {included ? (
                        <span className="rounded-full bg-success/10 px-1.5 py-px text-[10px] font-semibold text-success">Included in Starter</span>
                      ) : locked ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-muted px-1.5 py-px text-[10px] font-semibold text-muted-foreground">
                          <Lock className="size-2.5" /> {item.needs ? NEEDS_LABEL[item.needs] : "Pro"}
                        </span>
                      ) : null}
                      {info ? (
                        <span
                          className={cn(
                            "rounded-full px-1.5 py-px text-[10px] font-semibold",
                            TEMPLATE_TONE_PILL[info.tone],
                          )}
                          title={`Meta template: ${row?.name}`}
                        >
                          {info.label}
                        </span>
                      ) : null}
                      {sent > 0 ? (
                        <span className="rounded-full bg-primary/10 px-1.5 py-px text-[10px] font-semibold text-primary tabular-nums">
                          {sent} this month
                        </span>
                      ) : null}
                    </p>
                    <p className="text-xs leading-snug text-muted-foreground">{item.detail}</p>
                  </div>
                  <Toggle
                    label={item.title}
                    checked={on}
                    disabled={save.isPending || locked}
                    onChange={(next) => save.mutate({ [item.key]: next })}
                  />
                </div>
              );
            })}
          </div>
        </div>
      ))}

      <div className="flex items-center gap-3 rounded-xl border border-border/80 px-3 py-2.5">
        <div className="min-w-0 flex-1">
          <p className="text-[13.5px] font-semibold text-foreground">Evening summary email</p>
          <p className="text-xs text-muted-foreground">
            Seen, collection, average wait, busiest hour and doctor load — to the owner at 8 pm. Free.
          </p>
        </div>
        <Toggle
          label="Evening summary email"
          checked={automation.dailySummary}
          disabled={save.isPending}
          onChange={(next) => save.mutate({ dailySummary: next })}
        />
      </div>

      {save.error ? (
        <p className="text-xs text-destructive">
          {save.error instanceof ApiError ? save.error.message : "That change could not be saved."}
        </p>
      ) : null}
      </div>
    </section>
  );
}

function Toggle({
  label,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50",
        checked ? "border-primary bg-primary" : "border-border bg-muted",
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "inline-block size-[18px] rounded-full bg-white shadow-sm transition-transform duration-200 motion-reduce:transition-none",
          checked ? "translate-x-[22px]" : "translate-x-[2px]",
        )}
      />
    </button>
  );
}
