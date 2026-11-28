"use client";

import { ApiError } from "@/api/client";
import { setRoleAccess, staffAccessQuery, type AccessLogin, type RoleAccessRow } from "@/api/staff/staff.api";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toaster";
import { Switch } from "@/features/team/access-editor";
import { PERMISSIONS, PERMISSION_GROUPS, PERMISSION_INFO } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowUpRight, Check, Headset, Minus, RotateCcw, Stethoscope, UserPlus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

const ROLE = {
  receptionist: { title: "Reception", icon: Headset, hint: "Every reception login opens these pages, unless you change one person on the Reception page." },
  doctor: { title: "Doctors", icon: Stethoscope, hint: "Every doctor login opens these pages, unless you change one doctor on their profile." },
} as const;

/** One role's default pages: switches grouped like the menu, saved together. */
function RoleCard({ row, people }: { row: RoleAccessRow; people: number }) {
  const queryClient = useQueryClient();
  const meta = ROLE[row.role];
  const [picked, setPicked] = useState<Set<string>>(() => new Set(row.permissions));
  const changed = picked.size !== row.permissions.length || row.permissions.some((key) => !picked.has(key));
  const fromBuiltIn = PERMISSIONS.filter((key) => picked.has(key) !== row.builtIn.includes(key)).length;
  const save = useMutation({
    mutationFn: (list: string[] | null) => setRoleAccess(row.role, list),
    onSuccess: async (result) => {
      setPicked(new Set(result.permissions));
      toast.success(`${meta.title} access is saved. It applies on their next screen.`);
      await queryClient.invalidateQueries({ queryKey: ["staff-access"] });
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Could not save access"),
  });

  return (
    <section className="flex min-w-0 flex-col rounded-2xl border border-border/70">
      <div className="flex flex-wrap items-start gap-3 border-b border-border/60 px-4 py-3.5">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
          <meta.icon className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-1.5 text-[14.5px] font-semibold">
            {meta.title}
            <span className={cn("rounded-md px-1.5 py-0.5 text-[10.5px] font-semibold", row.custom ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground")}>
              {row.custom ? "Your defaults" : "ClinicTurn defaults"}
            </span>
          </p>
          <p className="mt-0.5 text-[12px] leading-snug text-muted-foreground">{meta.hint}</p>
        </div>
        <span className="w-full shrink-0 text-[12px] text-muted-foreground tabular-nums sm:w-auto">
          {picked.size}/{PERMISSIONS.length} pages · {people} {people === 1 ? "login" : "logins"}
        </span>
      </div>

      <div className="flex-1 space-y-3 px-4 py-3.5">
        {PERMISSION_GROUPS.map((group) => (
          <div key={group.title}>
            <p className="mb-1 text-[10.5px] font-semibold tracking-[0.08em] text-muted-foreground uppercase">{group.title}</p>
            <div className="divide-y divide-border/60">
              {group.keys.map((key) => {
                const on = picked.has(key);
                return (
                  <div key={key} className="flex items-center gap-3 py-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-medium text-foreground">{PERMISSION_INFO[key].label}</p>
                      <p className="truncate text-[11.5px] text-muted-foreground" title={PERMISSION_INFO[key].detail}>
                        {PERMISSION_INFO[key].detail}
                      </p>
                    </div>
                    <Switch
                      checked={on}
                      label={`${meta.title}: ${PERMISSION_INFO[key].label}`}
                      onChange={(next) =>
                        setPicked((current) => {
                          const set = new Set(current);
                          if (next) set.add(key);
                          else set.delete(key);
                          return set;
                        })
                      }
                    />
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-border/60 px-4 py-3">
        <button
          type="button"
          disabled={save.isPending || (!row.custom && fromBuiltIn === 0)}
          onClick={() => (row.custom ? save.mutate(null) : setPicked(new Set(row.builtIn)))}
          className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-muted-foreground hover:text-foreground disabled:opacity-40"
        >
          <RotateCcw className="size-3.5" />
          ClinicTurn defaults
        </button>
        <Button type="button" className="h-9 rounded-xl px-4 text-[13px] font-semibold" disabled={!changed} loading={save.isPending} onClick={() => save.mutate([...picked])}>
          Save {meta.title.toLowerCase()} access
        </Button>
      </div>
    </section>
  );
}

const pageOf = (login: AccessLogin) => (login.role === "doctor" && login.doctorId ? `/app/doctors/${login.doctorId}/edit#access` : "/app/team");

/**
 * Roles & access. The owner sets what each role opens by default; one person who needs more or
 * less is changed on their own page (the Reception page, or the doctor's profile). The grid shows
 * who can open what right now. The owner always has everything.
 */
export function AccessScreen() {
  const access = useQuery(staffAccessQuery);

  if (access.isPending) {
    return (
      <div className="grid gap-3 xl:grid-cols-2">
        <Skeleton className="h-[28rem] rounded-2xl" />
        <Skeleton className="h-[28rem] rounded-2xl" />
      </div>
    );
  }
  if (access.isError) return <p className="rounded-xl bg-destructive/8 px-4 py-3 text-[13px] text-destructive">Could not load staff access. Try again in a moment.</p>;

  const { logins, roles } = access.data;
  const own = logins.filter((login) => login.custom);

  return (
    <div className="min-w-0 space-y-4">
      <div className="grid grid-cols-1 items-start gap-3 xl:grid-cols-2 [&>*]:min-w-0">
        {roles.map((row) => (
          <RoleCard key={`${row.role}:${row.permissions.join(",")}`} row={row} people={logins.filter((login) => login.role === row.role).length} />
        ))}
      </div>

      <section className="rounded-2xl border border-border/70">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 px-4 py-3">
          <div>
            <p className="text-[14px] font-semibold">People with their own access</p>
            <p className="text-[12px] text-muted-foreground">Changed one by one on their page. Everyone else follows their role above.</p>
          </div>
          <Link href="/app/team" className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[12.5px] font-medium ring-1 ring-border hover:bg-muted">
            <UserPlus className="size-3.5" />
            Add a login
          </Link>
        </div>
        {own.length === 0 ? (
          <p className="px-4 py-5 text-[12.5px] text-muted-foreground">Nobody yet. Open a person on the Reception page or a doctor&apos;s profile to give them more or less than their role.</p>
        ) : (
          <ul className="divide-y divide-border/60">
            {own.map((login) => {
              const added = login.permissions.filter((key) => !login.defaults.includes(key));
              const removed = login.defaults.filter((key) => !login.permissions.includes(key));
              return (
                <li key={login.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-semibold">
                      {login.name}
                      <span className="ml-1.5 text-[11.5px] font-normal text-muted-foreground">{login.role === "doctor" ? "Doctor" : "Reception"}</span>
                    </p>
                    <p className="truncate text-[11.5px]">
                      {added.length ? <span className="text-success">+ {added.map((key) => PERMISSION_INFO[key as keyof typeof PERMISSION_INFO]?.label ?? key).join(", ")}</span> : null}
                      {added.length && removed.length ? <span className="text-muted-foreground"> · </span> : null}
                      {removed.length ? <span className="text-warning">− {removed.map((key) => PERMISSION_INFO[key as keyof typeof PERMISSION_INFO]?.label ?? key).join(", ")}</span> : null}
                    </p>
                  </div>
                  <Link href={pageOf(login)} className="inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-[12.5px] font-medium text-primary hover:bg-primary/8">
                    Change
                    <ArrowUpRight className="size-3.5" />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {logins.length ? (
        <section className="hidden overflow-hidden rounded-2xl border border-border/70 md:block">
          <div className="border-b border-border/60 px-4 py-3">
            <p className="text-[14px] font-semibold">Who can open what</p>
            <p className="text-[12px] text-muted-foreground">
              <Check className="inline size-3 text-success" /> by role · <Check className="inline size-3 text-primary" /> given to that person ·{" "}
              <Minus className="inline size-3 text-warning" /> taken from that person
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-[12px]">
              <thead>
                <tr className="border-b border-border/60 text-muted-foreground">
                  <th className="sticky left-0 bg-card px-4 py-2 text-left font-medium">Page</th>
                  {logins.map((login) => (
                    <th key={login.id} className="px-2 py-2 font-medium">
                      <Link href={pageOf(login)} className="inline-block max-w-24 truncate hover:text-foreground" title={`${login.name}: change on their page`}>
                        {login.name.replace(/^dr\.?\s*/i, "").split(" ")[0]}
                      </Link>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {PERMISSIONS.map((key) => (
                  <tr key={key}>
                    <td className="sticky left-0 bg-card px-4 py-1.5 font-medium text-foreground/85">{PERMISSION_INFO[key].label}</td>
                    {logins.map((login) => (
                      <td key={login.id} className="px-2 py-1.5 text-center">
                        {login.permissions.includes(key) ? (
                          <Check className={cn("mx-auto size-3.5", login.defaults.includes(key) ? "text-success" : "text-primary")} aria-label="Can open" />
                        ) : (
                          <Minus className={cn("mx-auto size-3.5", login.defaults.includes(key) ? "text-warning" : "text-muted-foreground/40")} aria-label="Cannot open" />
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </div>
  );
}
