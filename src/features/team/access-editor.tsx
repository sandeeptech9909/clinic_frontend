"use client";

import { ApiError } from "@/api/client";
import { setStaffPermissions, staffAccessQuery, type AccessLogin } from "@/api/staff/staff.api";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toaster";
import { PERMISSIONS, PERMISSION_GROUPS, PERMISSION_INFO, type Permission } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { KeyRound, RotateCcw, ShieldCheck } from "lucide-react";
import { useState } from "react";

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (next: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
        checked ? "border-primary bg-primary" : "border-border bg-muted",
      )}
    >
      <span className={cn("inline-block size-4.5 rounded-full bg-white shadow-sm transition-transform", checked ? "translate-x-[22px]" : "translate-x-[3px]")} />
    </button>
  );
}

/**
 * The owner's switches for one login: each page on or off, grouped. Saved together; the API closes
 * switched-off pages too. "Back to defaults" returns the role's usual pages.
 */
export function AccessForm({ login, onDone }: { login: AccessLogin; onDone?: () => void }) {
  const queryClient = useQueryClient();
  const [picked, setPicked] = useState<Set<string>>(() => new Set(login.permissions));
  const changed = picked.size !== login.permissions.length || login.permissions.some((key) => !picked.has(key));
  const save = useMutation({
    mutationFn: (list: string[] | null) => setStaffPermissions(login.id, list),
    onSuccess: async (result) => {
      setPicked(new Set(result.permissions));
      toast.success(`${login.name}'s access is saved. It applies on their next screen.`);
      await queryClient.invalidateQueries({ queryKey: ["staff-access"] });
      onDone?.();
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not save access"),
  });

  function toggle(key: Permission, on: boolean) {
    setPicked((current) => {
      const next = new Set(current);
      if (on) next.add(key);
      else next.delete(key);
      return next;
    });
  }

  const changes = PERMISSIONS.filter((key) => picked.has(key) !== login.defaults.includes(key)).length;
  const roleWord = login.role === "doctor" ? (login.soloDesk ? "solo doctor" : "doctor") : "reception";
  return (
    <div className="space-y-4">
      <div className={cn("flex items-start gap-2.5 rounded-xl px-3 py-2.5 text-[12.5px]", changes ? "bg-primary/6 text-foreground" : "bg-muted/60 text-muted-foreground")}>
        <ShieldCheck className={cn("mt-0.5 size-4 shrink-0", changes ? "text-primary" : "text-muted-foreground")} />
        <p>
          {changes ? (
            <>
              <span className="font-semibold">Custom access</span>: {changes} {changes === 1 ? "change" : "changes"} from the {roleWord} defaults.
            </>
          ) : (
            <>
              <span className="font-semibold text-foreground">Using the {roleWord} defaults.</span>{" "}
              {login.soloDesk ? "As the only doctor with no reception login, the desk's pages are included." : "Switch a page to change it."}
            </>
          )}
        </p>
      </div>
      {PERMISSION_GROUPS.map((group) => (
        <div key={group.title}>
          <p className="mb-1.5 px-0.5 text-[11px] font-semibold tracking-[0.08em] text-muted-foreground uppercase">{group.title}</p>
          <div className="divide-y divide-border/70 overflow-hidden rounded-xl border border-border/80">
            {group.keys.map((key) => {
              const info = PERMISSION_INFO[key];
              const on = picked.has(key);
              const isDefault = login.defaults.includes(key);
              return (
                <div key={key} className={cn("flex items-center gap-3 bg-card px-3 py-2.5", !on && "bg-muted/30")}>
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-1.5 text-[13px] font-semibold text-foreground">
                      {info.label}
                      {on !== isDefault ? (
                        <span className={cn("rounded-full px-1.5 py-px text-[10px] font-semibold", on ? "bg-success/12 text-success" : "bg-warning/15 text-warning")}>{on ? "Given" : "Taken away"}</span>
                      ) : (
                        <span className="rounded-full bg-muted px-1.5 py-px text-[10px] font-medium text-muted-foreground">Default</span>
                      )}
                    </p>
                    <p className="text-[11.5px] leading-snug text-muted-foreground">{info.detail}</p>
                  </div>
                  <Switch checked={on} label={info.label} onChange={(next) => toggle(key, next)} />
                </div>
              );
            })}
          </div>
        </div>
      ))}
      {!picked.has("queue") && !picked.has("doctorDesk") ? (
        <p className="rounded-xl bg-warning/10 px-3 py-2 text-[12px] text-warning">With neither the queue nor the doctor desk, this login only sees the dashboard and the pages above.</p>
      ) : null}
      <div className="flex flex-col-reverse gap-2 border-t border-border/60 pt-3 sm:flex-row sm:items-center sm:justify-between">
        <button
          type="button"
          disabled={save.isPending || (!login.custom && changes === 0)}
          onClick={() => (login.custom ? save.mutate(null) : setPicked(new Set(login.defaults)))}
          className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-muted-foreground hover:text-foreground disabled:opacity-40"
        >
          <RotateCcw className="size-3.5" />
          Reset to {roleWord} defaults
        </button>
        <Button type="button" className="h-10 rounded-xl px-4 font-semibold" disabled={!changed} loading={save.isPending} onClick={() => save.mutate([...picked])}>
          Save access
        </Button>
      </div>
    </div>
  );
}

/** Inline, for a page section (the doctor's profile). Owner only. */
export function AccessPanel({ staffId, doctorId }: { staffId?: string | null; doctorId?: string | null }) {
  const access = useQuery(staffAccessQuery);
  if (access.isPending) return <Skeleton className="h-40 rounded-xl" />;
  if (access.isError) return <p className="text-[13px] text-destructive">Could not load access.</p>;
  const login = access.data.logins.find((row) => (staffId ? row.id === staffId : row.doctorId === doctorId));
  if (!login) return <p className="text-[13px] text-muted-foreground">This doctor has no login yet, so there is nothing to limit.</p>;
  return <AccessForm key={`${login.id}:${login.permissions.join(",")}`} login={login} />;
}

/** A button on a login card that opens the switches in a modal. Owner only. */
export function AccessButton({ staffId, name, className }: { staffId: string; name: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const access = useQuery({ ...staffAccessQuery, enabled: open });
  const login = access.data?.logins.find((row) => row.id === staffId);
  return (
    <>
      <Button type="button" variant="outline" className={cn("h-9 gap-1.5", className)} onClick={() => setOpen(true)}>
        <KeyRound className="size-3.5" />
        Access
      </Button>
      <Modal open={open} title={`What ${name} can open`} description="Pages switched off leave their menu and are closed on the server too." onClose={() => setOpen(false)}>
        {access.isPending ? (
          <Skeleton className="h-64 rounded-xl" />
        ) : login ? (
          <AccessForm key={`${login.id}:${login.permissions.join(",")}`} login={login} onDone={() => setOpen(false)} />
        ) : (
          <p className="text-[13px] text-muted-foreground">This login could not be found.</p>
        )}
      </Modal>
    </>
  );
}
