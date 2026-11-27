"use client";

import { Input, labelClass } from "@/components/ui/field";
import { sessionQuery } from "@/api/auth/auth.api";
import { ApiError } from "@/api/client";
import { createReceptionist, receptionistsQuery } from "@/api/staff/staff.api";
import { ErrorText, Page } from "@/components/shell/page";
import { Card } from "@/features/dashboard/clinic-overview";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Eye, EyeOff, Headset, UserPlus, Users, Wand2 } from "lucide-react";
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

  const plan = session.data?.clinic?.plan ?? "starter";
  const upgradeHint =
    maxReception >= 20 ? "Remove a login to add another." : plan === "enterprise" ? "Contact ClinicTurn to add more." : `Move to ${plan === "pro" ? "Enterprise" : "Pro"} for more desk logins.`;

  return (
    <Page>
      {!allowed ? (
        <Card className="flex items-start gap-3">
          <Headset className="mt-0.5 size-5 shrink-0 text-primary" />
          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold">Desk logins are not on this plan</h2>
            <p className="mt-1 text-[13.5px] leading-relaxed text-muted-foreground">The doctor can run the desk alone: walk-ins, fees and receipts all work from the doctor login.</p>
            <Link href="/app/settings#plan" className="mt-3 inline-flex text-[13.5px] font-semibold text-primary hover:underline">
              See plans
            </Link>
          </div>
        </Card>
      ) : (
        <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:p-5">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline gap-x-2">
              <p className="text-[22px] font-semibold tracking-[-0.03em] tabular-nums">
                {receptionCount}
                <span className="text-muted-foreground"> / {maxReception}</span>
              </p>
              <p className="text-[13px] text-muted-foreground">
                desk logins in use · <span className="capitalize">{plan}</span> plan{session.data?.clinic?.customSeats ? " (custom)" : ""}
              </p>
            </div>
            <div className="mt-2.5 h-2 max-w-md overflow-hidden rounded-full bg-muted">
              <div className={cn("h-full rounded-full", receptionFull ? "bg-warning" : "bg-primary")} style={{ width: `${Math.min(100, Math.round((receptionCount / Math.max(1, maxReception)) * 100))}%` }} />
            </div>
          </div>
          <p className="max-w-sm text-[12.5px] text-muted-foreground">
            {canCollect ? "Reception runs the lab desk; collectors only see the home visits you send them on." : "Reception runs the queue, bookings and patient chats."} Nobody resets their own password: use Reset login.
          </p>
        </Card>
      )}

      <div className="grid grid-cols-1 items-start gap-4 sm:gap-5 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <Card>
          <h2 className="text-[17px] font-semibold tracking-[-0.02em]">{canCollect ? "Logins" : "Desk logins"}</h2>
          <p className="mt-0.5 text-[13px] text-muted-foreground">{people.data ? `${people.data.staff.length} ${people.data.staff.length === 1 ? "person" : "people"}` : "Loading…"}</p>
          {people.isError ? (
            <div className="mt-4">
              <ErrorText>{people.error instanceof ApiError ? people.error.message : "Could not load desk logins"}</ErrorText>
            </div>
          ) : null}
          <ul className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
            {people.isLoading
              ? [0, 1].map((row) => (
                  <li key={row} className="flex items-center gap-3 rounded-2xl p-3 ring-1 ring-border/70">
                    <Skeleton className="size-11 rounded-full" />
                    <div className="flex-1 space-y-1.5">
                      <Skeleton className="h-4 w-28" />
                      <Skeleton className="h-3 w-40" />
                    </div>
                  </li>
                ))
              : null}
            {(people.data?.staff ?? []).map((person) => (
              <li key={person.id} className="flex flex-col gap-3 rounded-2xl p-4 ring-1 ring-border/70">
                <div className="flex items-center gap-3">
                  <span className="grid size-11 shrink-0 place-items-center rounded-full bg-primary/10 text-[14px] font-semibold text-primary">{initials(person.name)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-semibold">{person.name}</span>
                    <span className="block truncate text-[12.5px] text-muted-foreground">{person.email}</span>
                  </span>
                  <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium", person.role === "collector" ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground")}>
                    {person.role === "collector" ? "Collector" : "Reception"}
                  </span>
                </div>
                <ResetLoginButton staffId={person.id} name={person.name} className="w-full rounded-xl text-[13px]" />
              </li>
            ))}
          </ul>
          {people.data && people.data.staff.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
              <span className="grid size-12 place-items-center rounded-2xl bg-muted text-muted-foreground">
                <Users className="size-5" />
              </span>
              <p className="text-sm font-medium">No desk login yet</p>
              <p className="max-w-xs text-[12.5px] text-muted-foreground">The owner covers the front desk until you add someone.</p>
            </div>
          ) : null}
        </Card>

        {allowed ? (
          <Card>
            <h2 className="text-[17px] font-semibold tracking-[-0.02em]">{canCollect ? "Add a login" : "Add a receptionist"}</h2>
            <p className="mt-0.5 text-[13px] text-muted-foreground">They sign in on the {canCollect ? "lab" : "clinic"} app with this email and password.</p>
            {addingReception && receptionFull && !canCollect ? (
              <div className="mt-5 rounded-2xl bg-warning/8 p-4 text-[13.5px]">
                <p className="font-semibold text-foreground">All {maxReception} desk logins are in use</p>
                <p className="mt-1 text-muted-foreground">{upgradeHint}</p>
                {maxReception < 20 && plan !== "enterprise" ? (
                  <Link href="/app/settings#plan" className="mt-3 inline-flex text-[13.5px] font-semibold text-primary hover:underline">
                    See plans
                  </Link>
                ) : null}
              </div>
            ) : (
              <form
                className="mt-5 flex flex-col gap-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (!canSubmit || create.isPending) return;
                  setCreated(null);
                  create.mutate();
                }}
              >
                {canCollect ? (
                  <fieldset className="grid grid-cols-2 gap-2">
                    <legend className="mb-2 text-[13px] font-medium text-foreground/80">Their job</legend>
                    {(
                      [
                        ["receptionist", "Reception", "Runs the lab desk"],
                        ["collector", "Collector", "Home visits on the phone"],
                      ] as const
                    ).map(([value, label, hint]) => (
                      <label key={value} className={cn("cursor-pointer rounded-xl px-3 py-2.5 ring-1", role === value ? "bg-primary/5 ring-primary" : "ring-border hover:bg-muted/50")}>
                        <input type="radio" name="team-role" className="sr-only" checked={role === value} onChange={() => setRole(value)} />
                        <span className="block text-[13.5px] font-semibold">{label}</span>
                        <span className="block text-[11.5px] text-muted-foreground">{hint}</span>
                      </label>
                    ))}
                  </fieldset>
                ) : null}
                <label className={labelClass}>
                  Full name
                  <Input value={name} onChange={(event) => setName(event.target.value)} required minLength={2} placeholder="Priya Shah" autoComplete="off" />
                </label>
                <label className={labelClass}>
                  Work email
                  <Input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required autoComplete="off" placeholder="priya@clinic.com" />
                </label>
                <div className={labelClass}>
                  <span className="flex items-center justify-between">
                    <label htmlFor="team-password">Password</label>
                    <button
                      type="button"
                      onClick={() => {
                        setPassword(generatePassword());
                        setShowPassword(true);
                      }}
                      className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-primary hover:underline"
                    >
                      <Wand2 className="size-3.5" />
                      Make one for me
                    </button>
                  </span>
                  <div className="relative">
                    <Input id="team-password" className="pr-10 font-mono" type={showPassword ? "text" : "password"} value={password} onChange={(event) => setPassword(event.target.value)} required autoComplete="new-password" />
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
                {addingReception && receptionFull ? <p className="text-[12.5px] font-medium text-warning">All desk logins are in use. {upgradeHint}</p> : null}
                <Button type="submit" className="h-11 gap-2 rounded-xl font-semibold shadow-brand" disabled={!canSubmit || create.isPending}>
                  <UserPlus className="size-4" />
                  {create.isPending ? "Creating…" : "Create login"}
                </Button>
              </form>
            )}
            {created ? (
              <div className="mt-4 rounded-2xl bg-success/8 p-4 text-[13.5px]">
                <p className="font-semibold">{created.name} can sign in now</p>
                <p className="mt-1 text-muted-foreground">
                  {created.email} · <span className="font-mono font-semibold text-foreground">{created.password}</span>
                </p>
                <button
                  type="button"
                  onClick={() => navigator.clipboard.writeText(`Email: ${created.email}\nPassword: ${created.password}`).then(() => toast.success("Copied."))}
                  className="mt-2 inline-flex items-center gap-1 text-[12.5px] font-semibold text-primary hover:underline"
                >
                  <Copy className="size-3.5" />
                  Copy email and password
                </button>
                <p className="mt-1 text-[12px] text-muted-foreground">Share it with them now. The password is not shown again.</p>
              </div>
            ) : null}
          </Card>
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
