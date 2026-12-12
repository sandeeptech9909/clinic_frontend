"use client";

import { ApiError } from "@/api/client";
import { createReceptionist, receptionistsQuery, removeReceptionist, type Receptionist } from "@/api/staff/staff.api";
import { Page, PageHeader, Panel } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { EmptyNote, PanelHead } from "@/components/ui/panel-kit";
import { Skeleton } from "@/components/ui/skeleton";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2, UserPlus, Users } from "lucide-react";
import { useState } from "react";

const errorText = (error: unknown, fallback: string) => (error instanceof ApiError ? error.message : fallback);

/** Lab staff logins: they work cases; bills, prices and settings stay with the owner. */
export function LabTeamScreen() {
  const queryClient = useQueryClient();
  const people = useQuery(receptionistsQuery);
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<Receptionist | null>(null);
  const remove = useMutation({
    mutationFn: (person: Receptionist) => removeReceptionist(person.id),
    onSuccess: async () => {
      setRemoving(null);
      await queryClient.invalidateQueries({ queryKey: receptionistsQuery.queryKey });
    },
  });
  const staff = (people.data?.staff ?? []).filter((person) => person.role === "receptionist");
  return (
    <Page>
      <PageHeader
        title="Team"
        action={
          <Button onClick={() => setAdding(true)}>
            <UserPlus className="size-4" /> Add staff
          </Button>
        }
      />
      <Panel>
        <PanelHead icon={Users} title="Staff logins" hint={`${staff.length} login${staff.length === 1 ? "" : "s"}`} />
        <div className="mt-3 divide-y divide-border">
          {people.isLoading ? <Skeleton className="h-12" /> : null}
          {!people.isLoading && !staff.length ? <EmptyNote icon={Users} title="No staff yet" hint="Add a technician so they can update orders." /> : null}
          {staff.map((person) => (
            <div key={person.id} className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{person.name}</p>
                <p className="truncate text-xs text-muted-foreground">{person.email}</p>
              </div>
              <Button size="xs" variant="ghost" aria-label={`Remove ${person.name}`} onClick={() => setRemoving(person)}>
                <Trash2 className="size-4" />
              </Button>
            </div>
          ))}
        </div>
      </Panel>
      {adding ? <AddStaffModal onClose={() => setAdding(false)} /> : null}
      <Modal open={Boolean(removing)} onClose={() => setRemoving(null)} title={`Remove ${removing?.name ?? ""}?`}>
        <p className="text-sm text-muted-foreground">Their login stops working at once. Orders they worked on stay.</p>
        {remove.isError ? <p className="mt-2 text-sm text-destructive">{errorText(remove.error, "Could not remove.")}</p> : null}
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setRemoving(null)}>
            Keep
          </Button>
          <Button variant="destructive" disabled={remove.isPending} onClick={() => removing && remove.mutate(removing)}>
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
          <Input value={name} onChange={(event) => setName(event.target.value)} maxLength={120} />
        </Field>
        <Field label="Email (their login)">
          <Input type="email" value={email} onChange={(event) => setEmail(event.target.value)} />
        </Field>
        <Field label="Mobile">
          <Input inputMode="tel" value={mobile} onChange={(event) => setMobile(event.target.value)} maxLength={20} />
        </Field>
        <Field label="Password" hint="At least 8 characters. Share it with them; they can change it later.">
          <Input type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} />
        </Field>
      </div>
      {add.isError ? <p className="mt-2 text-sm text-destructive">{errorText(add.error, "Could not add.")}</p> : null}
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button disabled={add.isPending || name.trim().length < 2 || !email.includes("@") || mobile.replace(/\D/g, "").length < 10 || password.length < 8} onClick={() => add.mutate()}>
          Add
        </Button>
      </div>
    </Modal>
  );
}
