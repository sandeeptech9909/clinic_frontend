"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { ApiError } from "@/api/client";
import { createReceptionist, receptionistsQuery } from "@/api/staff/staff.api";
import { ErrorText, Page, Panel } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Eye, EyeOff, Headset, UserPlus, Users, Wand2 } from "lucide-react";
import { PasswordRules, passwordIssue } from "@/components/ui/password-rules";
import { ResetLoginButton } from "./reset-login-button";
import Link from "next/link";
import { useState } from "react";

export function TeamScreen() {
  const session = useQuery(sessionQuery);
  const people = useQuery(receptionistsQuery);
  const queryClient = useQueryClient();
  const allowed = session.data?.clinic?.allowReceptionistLogins === true;
  // A lab on Pro can also add collectors: a login that only sees the home visits it is sent on.
  const canCollect = session.data?.clinic?.kind === "lab" && session.data.clinic.allowHomeCollection === true;
  const [role, setRole] = useState<"receptionist" | "collector">("receptionist");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [created, setCreated] = useState<{ name: string; email: string; password: string } | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const maxReception = session.data?.clinic?.maxReceptionists ?? 1;
  const receptionCount = (people.data?.staff ?? []).filter((person) => person.role === "receptionist").length;
  // The plan's reception seats: Starter 1, Pro 5, Enterprise 20. Collectors are counted on their own.
  const receptionFull = receptionCount >= maxReception;
  const addingReception = !canCollect || role === "receptionist";
  const canSubmit =
    name.trim().length >= 2 && email.trim().length > 0 && !passwordIssue(password) && !(addingReception && receptionFull);

  const create = useMutation({
    mutationFn: () => createReceptionist({ name: name.trim(), email: email.trim(), password, role: canCollect ? role : "receptionist" }),
    onSuccess: async () => {
      setCreated({ name: name.trim(), email: email.trim(), password });
      setName("");
      setEmail("");
      setPassword("");
      setShowPassword(false);
      setError("");
      await queryClient.invalidateQueries({ queryKey: receptionistsQuery.queryKey });
    },
    onError: (reason) => setError(reason instanceof ApiError ? reason.message : "Could not create the receptionist"),
  });

  return (
    <Page>
      {!allowed ? (
        <Panel>
          <div className="flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
              <Headset className="size-5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-[15px] font-bold tracking-[-0.02em]">Reception logins are not on this plan</h2>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                The doctor can run the desk alone: walk-ins, fees and receipts all work from the doctor login.
              </p>
              <Link href="/app/settings" className="mt-3 inline-flex text-sm font-semibold text-primary hover:underline">
                Open plan settings
              </Link>
            </div>
          </div>
        </Panel>
      ) : null}

      <div className="grid grid-cols-1 items-start gap-4 [&>*]:min-w-0 lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)]">
        <Panel className="p-0">
          <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
            <div>
              <h2 className="text-[15px] font-bold tracking-[-0.02em]">{canCollect ? "Reception and collectors" : "Reception team"}</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {canCollect
                  ? "Reception runs the lab desk. Collectors see only the home visits you send them on, on their phone. Nobody resets their own password — use Reset login."
                  : "They run the queue, bookings, and patient chats. They cannot reset their own password — use Reset login when they forget it."}
              </p>
            </div>
            {people.data ? (
              <span className="shrink-0 rounded-full bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary tabular-nums">
                {people.data.staff.length} {people.data.staff.length === 1 ? "login" : "logins"}
              </span>
            ) : null}
          </div>
          {people.isLoading ? (
            <div className="space-y-1 p-3">
              {[0, 1, 2].map((row) => (
                <div key={row} className="flex items-center gap-3 px-2 py-2.5">
                  <Skeleton className="size-10 rounded-full" />
                  <div className="flex-1 space-y-1.5">
                    <Skeleton className="h-3.5 w-32" />
                    <Skeleton className="h-3 w-48" />
                  </div>
                </div>
              ))}
            </div>
          ) : null}
          {people.isError ? (
            <div className="p-5">
              <ErrorText>{people.error instanceof ApiError ? people.error.message : "Could not load reception logins"}</ErrorText>
            </div>
          ) : null}
          {people.data && people.data.staff.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
              <span className="grid size-12 place-items-center rounded-2xl bg-muted text-muted-foreground">
                <Users className="size-5" />
              </span>
              <p className="text-sm font-medium">No receptionist yet</p>
              <p className="max-w-xs text-xs text-muted-foreground">The owner covers the front desk until you add someone.</p>
            </div>
          ) : null}
          {people.data && people.data.staff.length > 0 ? (
            <ul className="divide-y divide-border">
              {people.data.staff.map((person) => (
                <li key={person.id} className="flex items-center gap-3 px-5 py-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-linear-to-br from-primary/25 to-primary/10 text-sm font-semibold text-primary">
                    {initials(person.name)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{person.name}</span>
                    <span className="block truncate text-xs text-muted-foreground">{person.email}</span>
                  </span>
                  <span className={person.role === "collector" ? "shrink-0 rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary" : "shrink-0 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground"}>
                    {person.role === "collector" ? "Collector" : "Reception"}
                  </span>
                  <ResetLoginButton staffId={person.id} name={person.name} className="shrink-0 rounded-lg text-xs" />
                </li>
              ))}
            </ul>
          ) : null}
        </Panel>

        {allowed ? (
          <Panel>
            <div className="flex items-center gap-2.5">
              <span className="grid size-9 place-items-center rounded-xl bg-primary/10 text-primary">
                <UserPlus className="size-4" />
              </span>
              <div>
                <h2 className="text-[15px] font-bold tracking-[-0.02em]">{canCollect ? "Add a team login" : "Add a receptionist"}</h2>
                <p className="text-xs text-muted-foreground">They sign in on the {canCollect ? "lab" : "clinic"} app with this email and password.</p>
              </div>
            </div>
            <form
              className="mt-4 flex flex-col gap-3"
              onSubmit={(event) => {
                event.preventDefault();
                if (!canSubmit || create.isPending) return;
                setCreated(null);
                create.mutate();
              }}
            >
              {canCollect ? (
                <fieldset className="grid grid-cols-2 gap-2">
                  <legend className="mb-1.5 text-sm font-medium">Their job</legend>
                  {(
                    [
                      ["receptionist", "Reception", "Runs the lab desk"],
                      ["collector", "Collector", "Home visits on the phone"],
                    ] as const
                  ).map(([value, label, hint]) => (
                    <label key={value} className={role === value ? "cursor-pointer rounded-xl border border-primary bg-primary/5 px-3 py-2" : "cursor-pointer rounded-xl border border-border px-3 py-2"}>
                      <input type="radio" name="team-role" className="sr-only" checked={role === value} onChange={() => setRole(value)} />
                      <span className="block text-sm font-semibold">{label}</span>
                      <span className="block text-[11px] text-muted-foreground">{hint}</span>
                    </label>
                  ))}
                </fieldset>
              ) : null}
              <label className="label">
                Full name
                <input className="field" value={name} onChange={(event) => setName(event.target.value)} required minLength={2} placeholder="e.g. Priya Shah" autoComplete="off" />
              </label>
              <label className="label">
                Work email
                <input className="field" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required autoComplete="off" placeholder="priya@clinic.com" />
              </label>
              <div className="label">
                <span className="flex items-center justify-between">
                  <label htmlFor="team-password">Password</label>
                  <button
                    type="button"
                    onClick={() => {
                      setPassword(generatePassword());
                      setShowPassword(true);
                    }}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                  >
                    <Wand2 className="size-3.5" />
                    Generate
                  </button>
                </span>
                <div className="relative">
                  <input
                    id="team-password"
                    className="field pr-10 font-mono"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    required
                    autoComplete="new-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((value) => !value)}
                    className="absolute top-1/2 right-2 grid size-7 -translate-y-1/2 place-items-center rounded-md text-muted-foreground hover:bg-muted"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
                {password ? <PasswordRules password={password} className="mt-1 grid grid-cols-1 gap-x-3 sm:grid-cols-2" /> : null}
              </div>
              {error ? <ErrorText>{error}</ErrorText> : null}
              <p className={addingReception && receptionFull ? "text-xs font-semibold text-warning" : "text-xs text-muted-foreground"}>
                Reception logins: {receptionCount} of {maxReception} {session.data?.clinic?.customSeats ? "agreed for your clinic" : "on your plan"}
                {addingReception && receptionFull
                  ? maxReception >= 20
                    ? " · remove one to add another."
                    : ` · move to ${maxReception >= 5 ? "Enterprise for 20" : "Pro for 5"} to add more.`
                  : "."}
              </p>
              <Button type="submit" className="gap-2 shadow-brand font-semibold" disabled={!canSubmit || create.isPending}>
                <UserPlus className="size-4" />
                {create.isPending ? "Creating…" : "Create login"}
              </Button>
            </form>
            {created ? (
              <div className="mt-4 rounded-xl border border-primary/20 bg-primary/5 px-3 py-2.5 text-sm">
                <p className="font-semibold">{created.name} can sign in now</p>
                <p className="mt-1 text-muted-foreground">
                  Email <span className="font-medium text-foreground">{created.email}</span> · Password{" "}
                  <span className="font-mono font-semibold text-foreground">{created.password}</span>
                </p>
                <p className="mt-1 text-xs text-muted-foreground">Share it with them now. This password is not shown again.</p>
              </div>
            ) : null}
          </Panel>
        ) : null}
      </div>
    </Page>
  );
}

function initials(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return ((words[0]?.[0] ?? "") + (words.length > 1 ? (words[words.length - 1]?.[0] ?? "") : "")).toUpperCase() || "#";
}

/** A strong password the owner can read out: words are hard to share, so letters, digits, and a symbol. */
function generatePassword() {
  const pick = (set: string) => set[crypto.getRandomValues(new Uint32Array(1))[0]! % set.length]!;
  const lower = "abcdefghjkmnpqrstuvwxyz";
  const upper = "ABCDEFGHJKMNPQRSTUVWXYZ";
  const digits = "23456789";
  const chars = [pick(upper), ...Array.from({ length: 6 }, () => pick(lower)), pick(digits), pick(digits), pick("!@#$%")];
  return chars.join("");
}
