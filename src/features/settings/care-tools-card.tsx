"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { apiRequest, ApiError } from "@/api/client";
import { Button } from "@/components/ui/button";
import { PanelHead } from "@/components/ui/panel-kit";
import { toast } from "@/components/ui/toaster";
import { CARE_TOOLS, type CareToolKey } from "@/lib/care-tools";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Baby, Boxes, CalendarCheck2, HeartPulse, Pill, RotateCcw, ShieldCheck, Sparkles, Stethoscope, UserCheck, Video, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { z } from "zod";

const ICONS: Record<CareToolKey, LucideIcon> = {
  child: Baby,
  pregnancy: HeartPulse,
  plans: CalendarCheck2,
  readings: Stethoscope,
  teleconsult: Video,
  insurance: ShieldCheck,
  packages: Boxes,
  pharmacy: Pill,
  attendance: UserCheck,
};

function saveCareTools(careTools: string[] | null) {
  return apiRequest({ method: "PUT", url: "/settings/care-tools", data: { careTools } }, z.object({ careTools: z.array(z.string()), custom: z.boolean() }));
}

/**
 * Which specialty tools the clinic shows. They start from the clinic's specialties (a dental clinic
 * gets treatment plans, not vaccines); the owner can switch any of them on or off.
 */
export function CareToolsCard() {
  const session = useQuery(sessionQuery);
  const clinic = session.data?.clinic;
  const queryClient = useQueryClient();
  const saved = new Set(clinic?.careTools ?? []);
  const recommended = new Set(clinic?.careToolsRecommended ?? []);
  const [draft, setDraft] = useState<Set<string> | null>(null);
  const [showAll, setShowAll] = useState(false);
  const current = draft ?? saved;
  const changed = draft !== null && (draft.size !== saved.size || [...draft].some((key) => !saved.has(key)));
  const save = useMutation({
    mutationFn: (value: string[] | null) => saveCareTools(value),
    onSuccess: async (result) => {
      setDraft(null);
      await queryClient.invalidateQueries({ queryKey: sessionQuery.queryKey });
      toast.success(result.custom ? "Care tools saved." : "Back to the tools your specialties suggest.");
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not save."),
  });
  if (session.data?.role !== "owner") return null;

  const toggle = (key: string) => {
    const next = new Set(current);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    setDraft(next);
  };

  return (
    <section className="rounded-2xl border border-border/60 bg-card p-4 shadow-card sm:p-5">
      <PanelHead
        icon={Sparkles}
        title="Care tools"
        hint={clinic?.specialty ? `Suggested for ${clinic.specialty}` : "Add your specialties in Profile to get suggestions"}
        action={
          clinic?.careToolsCustom ? (
            <Button type="button" variant="outline" size="sm" className="gap-1.5 rounded-xl" disabled={save.isPending} onClick={() => save.mutate(null)}>
              <RotateCcw className="size-3.5" />
              Use suggestions
            </Button>
          ) : null
        }
      />
      <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
        Each clinic sees only the tools its work needs. Switched-off tools disappear from the menu and patient files, and send no reminders. Records already saved are kept.
      </p>
      <p className="mt-5 text-[12.5px] font-semibold text-foreground">For your clinic</p>
      <ul className="mt-2 grid gap-2.5 md:grid-cols-2">
        {/* What this clinic's specialties use, and anything the owner already switched on. */}
        {CARE_TOOLS.filter((tool) => recommended.has(tool.key) || saved.has(tool.key) || showAll).map((tool) => {
          const Icon = ICONS[tool.key];
          const on = current.has(tool.key);
          return (
            <li key={tool.key}>
              <button
                type="button"
                role="switch"
                aria-checked={on}
                onClick={() => toggle(tool.key)}
                className={cn(
                  "flex h-full w-full items-start gap-3 rounded-2xl border p-3.5 text-left transition-[border-color,box-shadow]",
                  on ? "border-primary shadow-[0_0_0_3px] shadow-primary/10" : "border-border/70 hover:border-primary/40",
                )}
              >
                <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl border", on ? "border-primary/20 bg-primary/10 text-primary" : "border-border/70 bg-muted text-muted-foreground")}>
                  <Icon className="size-[18px]" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-1.5">
                    <span className="text-sm font-semibold text-foreground">{tool.label}</span>
                    {recommended.has(tool.key) ? (
                      <span className="rounded-full bg-success/10 px-2 py-px text-[10px] font-semibold text-success">Recommended</span>
                    ) : null}
                  </span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">{tool.detail}</span>
                  <span className="mt-1 block text-[11px] text-muted-foreground/80">For: {tool.for}</span>
                </span>
                <span className={cn("relative mt-1 h-5 w-9 shrink-0 rounded-full transition-colors", on ? "bg-primary" : "bg-muted-foreground/25")}>
                  <span className={cn("absolute top-0.5 size-4 rounded-full bg-white shadow transition-[left]", on ? "left-[18px]" : "left-0.5")} />
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {CARE_TOOLS.some((tool) => !recommended.has(tool.key) && !saved.has(tool.key)) ? (
        <button type="button" onClick={() => setShowAll((value) => !value)} className="mt-3 text-[13px] font-medium text-primary hover:underline">
          {showAll ? "Show only my clinic's tools" : `Show tools for other specialties (${CARE_TOOLS.filter((tool) => !recommended.has(tool.key) && !saved.has(tool.key)).length})`}
        </button>
      ) : null}
      {changed ? (
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" className="rounded-xl" onClick={() => setDraft(null)}>
            Discard
          </Button>
          <Button type="button" className="rounded-xl" disabled={save.isPending} onClick={() => save.mutate([...current])}>
            {save.isPending ? "Saving…" : "Save care tools"}
          </Button>
        </div>
      ) : null}
    </section>
  );
}
