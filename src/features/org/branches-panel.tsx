"use client";

import { Input, labelClass } from "@/components/ui/field";
import { sessionQuery } from "@/api/auth/auth.api";
import { ApiError } from "@/api/client";
import { createOrgBranch, orgBranchesQuery, retireOrgBranch, switchOrgBranch } from "@/api/org/org.api";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toaster";
import { refreshAfterBranchChange } from "@/lib/branch-switch";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2 } from "lucide-react";
import { useState } from "react";

/** Settings: list org branches, add one (plan-capped), switch active. */
export function BranchesPanel() {
  const queryClient = useQueryClient();
  const session = useQuery(sessionQuery);
  const isOwner = session.data?.role === "owner";
  const branches = useQuery(orgBranchesQuery(Boolean(isOwner)));
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");

  const create = useMutation({
    mutationFn: () =>
      createOrgBranch({
        name: name.trim(),
        slug: slug.trim() || undefined,
        phone: phone.trim(),
        address: address.trim() || null,
      }),
    onSuccess: async () => {
      toast.success("Branch added. Finish address, hours and a doctor for this location (setup opens next).");
      setShowForm(false);
      setName("");
      setSlug("");
      setPhone("");
      setAddress("");
      await refreshAfterBranchChange(queryClient);
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : "Could not add branch"),
  });

  const switchMut = useMutation({
    mutationFn: (clinicId: string) => switchOrgBranch(clinicId),
    onSuccess: async () => {
      toast.success("Switched branch.");
      await refreshAfterBranchChange(queryClient);
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : "Could not switch branch"),
  });

  const retire = useMutation({
    mutationFn: (clinicId: string) => retireOrgBranch(clinicId),
    onSuccess: async () => {
      toast.success("Branch archived. Its slot is free for a new location.");
      await refreshAfterBranchChange(queryClient);
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : "Could not archive branch"),
  });

  if (!isOwner) return null;
  if (branches.isPending) {
    return <p className="text-sm text-muted-foreground">Loading branches…</p>;
  }
  if (branches.isError || !branches.data) {
    return (
      <p className="text-sm text-destructive">
        {branches.error instanceof ApiError ? branches.error.message : "Could not load branches."}
      </p>
    );
  }

  const data = branches.data;
  const max = data.maxBranches;

  return (
    <div className="flex flex-col gap-4">
      <div>
        <p className="text-sm text-muted-foreground">
          Same owner login across locations. Each branch has its own queue, patients, WhatsApp and payments.
          {max <= 1
            ? " Upgrade to Pro (2 branches) or Enterprise (5) to add another location."
            : ` This plan allows up to ${max} branch${max === 1 ? "" : "es"} (${data.branches.length} in use).`}
        </p>
      </div>

      <ul className="space-y-2">
        {data.branches.map((row) => (
          <li
            key={row.id}
            className={cn(
              "flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2.5",
              row.isActive ? "border-primary/40 bg-primary/5" : "border-border/80",
            )}
          >
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                <Building2 className="size-3.5 shrink-0 text-muted-foreground" />
                <span className="truncate">{row.name}</span>
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                {row.orgPrimary ? "Primary" : "Branch"}
                {row.orgFrozen ? " · frozen on this plan" : ""}
                {row.slug ? ` · /${row.slug}` : ""}
                {row.phone ? ` · ${row.phone}` : ""}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {row.isActive ? (
                <span className="text-[11px] font-semibold text-primary">Active</span>
              ) : (
                <Button
                  type="button"
                  size="xs"
                  variant="outline"
                  disabled={switchMut.isPending || row.orgFrozen}
                  onClick={() => switchMut.mutate(row.id)}
                >
                  {row.orgFrozen ? "Frozen" : "Switch"}
                </Button>
              )}
              {!row.orgPrimary ? (
                <Button
                  type="button"
                  size="xs"
                  variant="ghost"
                  disabled={retire.isPending}
                  onClick={() => {
                    if (
                      window.confirm(
                        `Archive “${row.name}”? Desk logins on this branch stop. You can add a new branch later if your plan allows.`,
                      )
                    ) {
                      retire.mutate(row.id);
                    }
                  }}
                >
                  Archive
                </Button>
              ) : null}
            </div>
          </li>
        ))}
      </ul>

      {data.canAdd ? (
        showForm ? (
          <div className="rounded-xl border border-border/80 bg-muted/20 p-3">
            <p className="text-xs font-semibold text-foreground">New branch</p>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              <label className={cn(labelClass, "text-xs")}>
                Name
                <Input  value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
              </label>
              <label className={cn(labelClass, "text-xs")}>
                Booking code (optional)
                <Input  value={slug} maxLength={64} onChange={(e) => setSlug(e.target.value)} />
              </label>
              <label className={cn(labelClass, "text-xs")}>
                Mobile
                <Input  value={phone} maxLength={20} onChange={(e) => setPhone(e.target.value)} />
              </label>
              <label className={cn(labelClass, "text-xs")}>
                Address (optional)
                <Input  value={address} maxLength={300} onChange={(e) => setAddress(e.target.value)} />
              </label>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                loading={create.isPending}
                disabled={name.trim().length < 2 || phone.trim().length < 8}
                onClick={() => create.mutate()}
              >
                Add branch
              </Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => setShowForm(false)}>
                Cancel
              </Button>
            </div>
          </div>
        ) : (
          <Button type="button" size="sm" variant="outline" onClick={() => setShowForm(true)}>
            Add branch
          </Button>
        )
      ) : max <= 1 ? (
        <p className="text-xs text-muted-foreground">Open the Plan tab to upgrade for multi-branch.</p>
      ) : (
        <p className="text-xs text-muted-foreground">Branch limit reached for this plan.</p>
      )}
    </div>
  );
}
