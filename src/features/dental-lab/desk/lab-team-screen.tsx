"use client";

import Link from "next/link";
import { ApiError } from "@/api/client";
import { createReceptionist, receptionistsQuery, removeReceptionist, type Receptionist } from "@/api/staff/staff.api";
import { Page, Panel } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { EmptyNote } from "@/components/ui/panel-kit";
import { Skeleton } from "@/components/ui/skeleton";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Search, Trash2, Users } from "lucide-react";
import { useMemo, useState } from "react";
import { formatDay } from "../case-parts";

const errorText = (error: unknown, fallback: string) => (error instanceof ApiError ? error.message : fallback);

/** Lab staff logins: they work orders; bills, prices and settings stay with the owner. */
export function LabTeamScreen() {
  const queryClient = useQueryClient();
  const people = useQuery(receptionistsQuery);
  const [search, setSearch] = useState("");
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<Receptionist | null>(null);
  const remove = useMutation({
    mutationFn: (person: Receptionist) => removeReceptionist(person.id),
    onSuccess: async () => {
      setRemoving(null);
      await queryClient.invalidateQueries({ queryKey: receptionistsQuery.queryKey });
    },
  });
  const staff = useMemo(() => (people.data?.staff ?? []).filter((person) => person.role === "receptionist"), [people.data?.staff]);
  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return staff.filter(
      (person) => !q || [person.name, person.email, person.profile?.mobile ?? ""].some((value) => value.toLowerCase().includes(q)),
    );
  }, [staff, search]);

  return (
    <Page className="min-h-0 gap-0 p-0">
      <h1 className="sr-only">Team</h1><Link className="shrink-0 rounded-lg border bg-card px-3 py-2 text-sm font-semibold text-primary" href="/dental-lab/work?view=Roles">Manage staff roles →</Link>

      <Panel className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden bg-card">
        <div className="flex min-w-0 shrink-0 items-center gap-1.5 sm:gap-2">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="h-9 rounded-lg pl-9 sm:h-9"
              placeholder="Search name, email, mobile…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              aria-label="Search team"
            />
          </div>
          <Button type="button" className="size-9 shrink-0 justify-center rounded-lg px-0 sm:h-9 sm:w-auto sm:gap-1.5 sm:px-3" onClick={() => setAdding(true)} aria-label="Add staff">
            <Plus className="size-4" />
            <span className="hidden sm:inline">Add staff</span>
          </Button>
        </div>

        {people.isPending ? (
          <Skeleton className="min-h-0 flex-1 rounded-lg" />
        ) : rows.length === 0 ? (
          <div className="flex min-h-0 flex-1 items-center justify-center rounded-lg border border-border">
            <EmptyNote
              icon={Users}
              title={staff.length === 0 ? "No staff yet" : "Nothing here"}
              hint={staff.length === 0 ? "Add a technician so they can update orders." : "Try another spelling."}
            />
          </div>
        ) : (
          <div className="min-h-0 flex-1 overflow-auto rounded-lg border border-border [-webkit-overflow-scrolling:touch]">
            <table className="w-full min-w-[420px] border-separate border-spacing-0 text-sm md:min-w-[640px]">
              <thead className="sticky top-0 z-10 bg-muted text-left text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                <tr>
                  <th className="w-10 border-b border-border px-2 py-2 sm:w-12 sm:px-3">No.</th>
                  <th className="border-b border-border px-2 py-2 sm:px-3">Name</th>
                  <th className="border-b border-border px-2 py-2 sm:px-3">Email</th>
                  <th className="hidden border-b border-border px-3 py-2 sm:table-cell">Mobile</th>
                  <th className="hidden border-b border-border px-3 py-2 md:table-cell">Joined</th>
                  <th className="sticky right-0 z-20 border-b border-border bg-muted px-2 py-2 text-right sm:px-3">Action</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((person, index) => (
                  <tr key={person.id} className="group hover:bg-muted/50">
                    <td className="border-b border-border px-2 py-2 tabular-nums text-muted-foreground sm:px-3">{index + 1}</td>
                    <td className="border-b border-border px-2 py-2 font-semibold sm:px-3">
                      {person.name}
                      <span className="mt-0.5 block text-xs font-normal text-muted-foreground sm:hidden">{person.profile?.mobile || "—"}</span>
                    </td>
                    <td className="border-b border-border px-2 py-2 text-muted-foreground sm:px-3">
                      <span className="block max-w-[160px] truncate sm:max-w-[240px]">{person.email}</span>
                    </td>
                    <td className="hidden border-b border-border px-3 py-2 tabular-nums text-muted-foreground sm:table-cell">{person.profile?.mobile || "—"}</td>
                    <td className="hidden border-b border-border px-3 py-2 text-xs tabular-nums text-muted-foreground md:table-cell">
                      {formatDay(person.profile?.joinedOn ?? person.createdAt ?? null)}
                    </td>
                    <td className="sticky right-0 border-b border-border bg-card px-2 py-2 text-right group-hover:bg-muted/50 sm:px-3">
                      <Button type="button" size="sm" variant="outline" className="h-8 gap-1 rounded-lg px-2 sm:gap-1.5 sm:px-3" onClick={() => setRemoving(person)}>
                        <Trash2 className="size-3.5 text-destructive" />
                        <span className="sr-only sm:not-sr-only">Remove</span>
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {adding ? <AddStaffModal onClose={() => setAdding(false)} /> : null}
      <Modal open={Boolean(removing)} onClose={() => setRemoving(null)} title={`Remove ${removing?.name ?? ""}?`}>
        <p className="text-sm text-muted-foreground">Their login stops working at once. Orders they worked on stay.</p>
        {remove.isError ? <p className="mt-2 text-sm text-destructive">{errorText(remove.error, "Could not remove.")}</p> : null}
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="outline" className="rounded-lg" onClick={() => setRemoving(null)}>
            Keep
          </Button>
          <Button variant="destructive" className="rounded-lg" disabled={remove.isPending} onClick={() => removing && remove.mutate(removing)}>
            Remove
          </Button>
        </div>
      </Modal>
    </Page>
  );
}

function AddStaffModal({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [mobile, setMobile] = useState("");
  const [password, setPassword] = useState("");
  const add = useMutation({
    mutationFn: () =>
      createReceptionist({
        name: name.trim(),
        email: email.trim(),
        password,
        role: "receptionist",
        profile: { mobile: mobile.trim(), joinedOn: new Date().toISOString().slice(0, 10) },
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: receptionistsQuery.queryKey });
      onClose();
    },
  });
  return (
    <Modal open onClose={onClose} title="Add lab staff">
      <div className="grid gap-3">
        <Field label="Name">
          <Input className="h-10 rounded-lg" value={name} onChange={(event) => setName(event.target.value)} maxLength={120} />
        </Field>
        <Field label="Email (their login)">
          <Input className="h-10 rounded-lg" type="email" value={email} onChange={(event) => setEmail(event.target.value)} />
        </Field>
        <Field label="Mobile">
          <Input className="h-10 rounded-lg" inputMode="tel" value={mobile} onChange={(event) => setMobile(event.target.value)} maxLength={20} />
        </Field>
        <Field label="Password" hint="At least 8 characters. Share it with them; they can change it later.">
          <Input className="h-10 rounded-lg" type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} />
        </Field>
      </div>
      {add.isError ? <p className="mt-2 text-sm text-destructive">{errorText(add.error, "Could not add.")}</p> : null}
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="outline" className="rounded-lg" onClick={onClose}>
          Cancel
        </Button>
        <Button
          className="rounded-lg"
          disabled={add.isPending || name.trim().length < 2 || !email.includes("@") || mobile.replace(/\D/g, "").length < 10 || password.length < 8}
          onClick={() => add.mutate()}
        >
          Add
        </Button>
      </div>
    </Modal>
  );
}
