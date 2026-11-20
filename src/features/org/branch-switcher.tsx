"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { ApiError } from "@/api/client";
import { orgBranchesQuery, switchOrgBranch } from "@/api/org/org.api";
import { toast } from "@/components/ui/toaster";
import { refreshAfterBranchChange } from "@/lib/branch-switch";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, Check, ChevronDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";

/** Owner-only: switch the active clinic when the org has more than one branch. */
export function BranchSwitcher() {
  const queryClient = useQueryClient();
  const session = useQuery(sessionQuery);
  const isOwner = session.data?.role === "owner";
  const branches = useQuery(orgBranchesQuery(Boolean(isOwner)));
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (event: MouseEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  const switchMut = useMutation({
    mutationFn: (clinicId: string) => switchOrgBranch(clinicId),
    onSuccess: async () => {
      setOpen(false);
      toast.success("Switched branch.");
      await refreshAfterBranchChange(queryClient);
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : "Could not switch branch"),
  });

  if (!isOwner) return null;
  if (!branches.data || branches.data.branches.length < 2) return null;

  const active = branches.data.branches.find((row) => row.isActive) ?? branches.data.branches[0];

  return (
    <div ref={root} className="relative hidden sm:block">
      <button
        type="button"
        className="flex max-w-[11rem] items-center gap-1.5 rounded-full border border-border/80 bg-muted/50 px-2.5 py-1.5 text-left text-xs hover:bg-muted"
        aria-expanded={open}
        aria-haspopup="listbox"
        onClick={() => setOpen((value) => !value)}
      >
        <Building2 className="size-3.5 shrink-0 text-muted-foreground" />
        <span className="min-w-0 truncate font-semibold text-foreground">{active?.name ?? "Branch"}</span>
        <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" />
      </button>
      {open ? (
        <ul
          role="listbox"
          className="absolute right-0 z-50 mt-1.5 min-w-[14rem] overflow-hidden rounded-xl border border-border bg-card py-1 shadow-lg"
        >
          {branches.data.branches.map((row) => (
            <li key={row.id}>
              <button
                type="button"
                role="option"
                aria-selected={row.isActive}
                disabled={switchMut.isPending || row.orgFrozen || row.isActive}
                className={cn(
                  "flex w-full items-start gap-2 px-3 py-2 text-left text-xs hover:bg-muted/80 disabled:opacity-60",
                  row.isActive && "bg-muted/40",
                )}
                onClick={() => {
                  if (!row.isActive && !row.orgFrozen) switchMut.mutate(row.id);
                }}
              >
                <Check className={cn("mt-0.5 size-3.5 shrink-0", row.isActive ? "opacity-100" : "opacity-0")} />
                <span className="min-w-0">
                  <span className="block truncate font-semibold text-foreground">{row.name}</span>
                  <span className="block text-[10px] text-muted-foreground">
                    {row.orgPrimary ? "Primary" : "Branch"}
                    {row.orgFrozen ? " · frozen" : ""}
                    {row.slug ? ` · /${row.slug}` : ""}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
