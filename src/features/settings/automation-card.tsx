"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { ApiError } from "@/api/client";
import { updateSettings, type ClinicAutomation } from "@/api/settings/settings.api";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

const SWITCHES: Array<{ key: keyof ClinicAutomation; title: string; detail: string }> = [
  {
    key: "dailySummary",
    title: "Evening summary email",
    detail: "Patients seen, no-shows, and fees collected, sent to the owner at 8 pm.",
  },
  {
    key: "noShowRebook",
    title: "Missed visit message",
    detail: "Asks patients who did not come if they want a new day. They reply REBOOK.",
  },
  {
    key: "refillReminders",
    title: "Medicine refill reminder",
    detail: "Sent 3 days before a prescribed course of 14 days or more runs out.",
  },
  {
    key: "chronicRecalls",
    title: "Periodic check-up recall",
    detail: "For patients you set a recall on, from their record on the Patients page.",
  },
];

export function AutomationCard() {
  const session = useQuery(sessionQuery);
  const queryClient = useQueryClient();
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

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 sm:p-5">
      <div>
        <h3 className="text-base font-semibold text-foreground">Automatic messages</h3>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Patient messages go out between 9 am and 8 pm. A patient can reply STOP to end them.
        </p>
      </div>
      {SWITCHES.map((item) => (
        <label key={item.key} className="flex cursor-pointer items-start gap-3 rounded-lg border border-border/70 p-3">
          <input
            type="checkbox"
            className="mt-0.5 size-4 accent-primary"
            checked={automation[item.key]}
            disabled={save.isPending}
            onChange={(event) => save.mutate({ [item.key]: event.target.checked })}
          />
          <span className="min-w-0">
            <span className="block text-sm font-medium text-foreground">{item.title}</span>
            <span className="block text-xs text-muted-foreground">{item.detail}</span>
          </span>
        </label>
      ))}
      {save.error ? (
        <p className="text-xs text-destructive">
          {save.error instanceof ApiError ? save.error.message : "That change could not be saved."}
        </p>
      ) : null}
    </div>
  );
}
