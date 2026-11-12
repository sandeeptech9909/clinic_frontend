"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { ApiError } from "@/api/client";
import { createReceptionist, receptionistsQuery } from "@/api/staff/staff.api";
import { ErrorText, Page, PageHeader, Panel } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Headset, UserPlus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

export function TeamScreen() {
  const session = useQuery(sessionQuery);
  const people = useQuery(receptionistsQuery);
  const queryClient = useQueryClient();
  const allowed = session.data?.clinic?.allowReceptionistLogins === true;
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [created, setCreated] = useState<{ name: string; email: string; password: string } | null>(null);
  const canSubmit = name.trim().length >= 2 && email.trim().length > 0 && password.trim().length >= 8;

  const create = useMutation({
    mutationFn: () => createReceptionist({ name: name.trim(), email: email.trim(), password }),
    onSuccess: async () => {
      setCreated({ name: name.trim(), email: email.trim(), password });
      setName("");
      setEmail("");
      setPassword("");
      setError("");
      await queryClient.invalidateQueries({ queryKey: receptionistsQuery.queryKey });
    },
    onError: (reason) => setError(reason instanceof ApiError ? reason.message : "Could not create the receptionist"),
  });

  return (
    <Page>
      <PageHeader
        title="Reception"
        detail="Starter keeps one doctor and no receptionist login. Pro and Enterprise owners add front-desk logins here. Extra doctors stay on the Doctors page."
      />

      {!allowed ? (
        <Panel>
          <div className="flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
              <Headset className="size-5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-[15px] font-bold tracking-[-0.02em]">Reception logins start on Pro</h2>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                This clinic is on Starter: one doctor, and the owner runs the front desk. Move to Pro when you want a separate receptionist login.
              </p>
              <Link href="/app/settings" className="mt-3 inline-flex text-sm font-semibold text-primary hover:underline">
                Open plan settings
              </Link>
            </div>
          </div>
        </Panel>
      ) : (
        <Panel>
          <h2 className="text-[15px] font-bold tracking-[-0.02em]">Add receptionist</h2>
          <p className="mt-1 text-sm text-muted-foreground">They sign in on the clinic app with this email and password.</p>
          <form
            className="mt-4 grid gap-3 sm:grid-cols-2"
            onSubmit={(event) => {
              event.preventDefault();
              if (!canSubmit || create.isPending) return;
              setCreated(null);
              create.mutate();
            }}
          >
            <label className="label">
              Name
              <input className="field" value={name} onChange={(event) => setName(event.target.value)} required minLength={2} />
            </label>
            <label className="label">
              Email
              <input className="field" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required autoComplete="off" />
            </label>
            <label className="label sm:col-span-2">
              Password
              <input
                className="field"
                type="text"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
                minLength={8}
                autoComplete="new-password"
              />
            </label>
            {error ? (
              <div className="sm:col-span-2">
                <ErrorText>{error}</ErrorText>
              </div>
            ) : null}
            <div className="sm:col-span-2">
              <Button type="submit" className="gap-2 shadow-brand font-semibold" disabled={!canSubmit || create.isPending}>
                <UserPlus className="size-4" />
                {create.isPending ? "Creating…" : "Create receptionist"}
              </Button>
            </div>
          </form>
          {created ? (
            <p className="mt-4 rounded-xl border border-primary/20 bg-primary/5 px-3 py-2 text-sm">
              {created.name} can sign in as <span className="font-semibold">{created.email}</span> with password{" "}
              <span className="font-mono font-semibold">{created.password}</span>. This password is not shown again.
            </p>
          ) : null}
        </Panel>
      )}

      <Panel>
        <h2 className="text-[15px] font-bold tracking-[-0.02em]">Reception logins</h2>
        {people.isLoading ? (
          <div className="mt-3 space-y-3">
            {[0, 1, 2].map((row) => (
              <div key={row} className="flex items-center justify-between border-b border-border py-3 last:border-0">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-4 w-44" />
              </div>
            ))}
          </div>
        ) : null}
        {people.isError ? (
          <div className="mt-3">
            <ErrorText>{people.error instanceof ApiError ? people.error.message : "Could not load reception logins"}</ErrorText>
          </div>
        ) : null}
        {people.data && people.data.staff.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">No receptionist yet. The owner covers the front desk.</p>
        ) : null}
        {people.data && people.data.staff.length > 0 ? (
          <ul className="mt-3 divide-y divide-border">
            {people.data.staff.map((person) => (
              <li key={person.id} className="flex flex-col gap-0.5 py-3 sm:flex-row sm:items-center sm:justify-between">
                <span className="text-sm font-semibold">{person.name}</span>
                <span className="text-sm text-muted-foreground">{person.email}</span>
              </li>
            ))}
          </ul>
        ) : null}
      </Panel>
    </Page>
  );
}
