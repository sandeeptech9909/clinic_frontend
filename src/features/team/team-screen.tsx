"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { ApiError } from "@/api/client";
import { ID_PROOF_LABEL, receptionistsQuery, removeReceptionist, type Receptionist } from "@/api/staff/staff.api";
import { ErrorText, Page } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toaster";
import { Card } from "@/features/dashboard/clinic-overview";
import { useClinicToday } from "@/lib/clinic-clock";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, Clock3, Copy, Headset, IdCard, MapPin, Pencil, Phone, Trash2, UserPlus, Users } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { AccessButton } from "./access-editor";
import { ReceptionForm } from "./reception-form";
import { ResetLoginButton } from "./reset-login-button";

const shortDate = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const prettyMobile = (value: string) => {
  const digits = value.replace(/\D/g, "").slice(-10);
  return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
};

function initials(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return ((words[0]?.[0] ?? "") + (words.length > 1 ? (words[words.length - 1]?.[0] ?? "") : "")).toUpperCase() || "#";
}

/** How long they have worked here: "2 yrs 3 mo", "5 months", "Joins on 1 Dec". */
function tenure(joinedOn: string, today: string) {
  if (joinedOn > today) return `Joins ${shortDate(joinedOn)}`;
  const [y1, m1] = joinedOn.split("-").map(Number) as [number, number];
  const [y2, m2] = today.split("-").map(Number) as [number, number];
  const months = (y2 - y1) * 12 + (m2 - m1);
  if (months < 1) return "Joined this month";
  if (months < 12) return `${months} ${months === 1 ? "month" : "months"} here`;
  const years = Math.floor(months / 12);
  return `${years} ${years === 1 ? "yr" : "yrs"}${months % 12 ? ` ${months % 12} mo` : ""} here`;
}

function PersonCard({ person, today, onEdit, onDelete }: { person: Receptionist; today: string; onEdit: () => void; onDelete: () => void }) {
  const profile = person.profile ?? null;
  return (
    <li className="flex flex-col gap-3 rounded-2xl p-4 ring-1 ring-border/70">
      <div className="flex items-start gap-3">
        <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-xl bg-primary/10 text-[14px] font-semibold text-primary">
          {profile?.photoUrl ? <img src={profile.photoUrl} alt="" className="size-full object-cover" /> : initials(person.name)}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className="truncate text-[14px] font-semibold">{person.name}</span>
            <span className={cn("shrink-0 rounded-md px-1.5 py-0.5 text-[10.5px] font-semibold", person.role === "collector" ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground")}>
              {person.role === "collector" ? "Collector" : "Reception"}
            </span>
          </span>
          <span className="block truncate text-[12px] text-muted-foreground">{person.email}</span>
        </span>
        <span className="flex shrink-0 gap-1">
          <button type="button" onClick={onEdit} aria-label={`Edit ${person.name}`} title="Edit details" className="grid size-8 place-items-center rounded-lg text-muted-foreground ring-1 ring-border hover:bg-muted hover:text-foreground">
            <Pencil className="size-3.5" />
          </button>
          <button type="button" onClick={onDelete} aria-label={`Remove ${person.name}`} title="Remove login" className="grid size-8 place-items-center rounded-lg text-destructive/80 ring-1 ring-border hover:bg-destructive/8 hover:text-destructive">
            <Trash2 className="size-3.5" />
          </button>
        </span>
      </div>

      {profile ? (
        <dl className="grid grid-cols-1 gap-x-4 gap-y-1.5 rounded-xl bg-muted/40 px-3 py-2.5 text-[12.5px] sm:grid-cols-2">
          <div className="flex min-w-0 items-center gap-1.5">
            <Phone className="size-3.5 shrink-0 text-muted-foreground" />
            <dt className="sr-only">Mobile</dt>
            <dd className="truncate">
              <a href={`tel:${profile.mobile}`} className="font-medium hover:text-primary">
                {prettyMobile(profile.mobile)}
              </a>
            </dd>
          </div>
          <div className="flex min-w-0 items-center gap-1.5">
            <CalendarDays className="size-3.5 shrink-0 text-muted-foreground" />
            <dt className="sr-only">Joined</dt>
            <dd className="truncate" title={`Joined ${shortDate(profile.joinedOn)}`}>
              {tenure(profile.joinedOn, today)}
            </dd>
          </div>
          {profile.shift ? (
            <div className="flex min-w-0 items-center gap-1.5 sm:col-span-2">
              <Clock3 className="size-3.5 shrink-0 text-muted-foreground" />
              <dt className="sr-only">Shift</dt>
              <dd className="truncate">{profile.shift}</dd>
            </div>
          ) : null}
          {profile.location ? (
            <div className="flex min-w-0 items-center gap-1.5 sm:col-span-2">
              <MapPin className="size-3.5 shrink-0 text-muted-foreground" />
              <dt className="sr-only">Address</dt>
              <dd className="truncate text-muted-foreground">{profile.location.address}</dd>
            </div>
          ) : null}
          {profile.idProofType ? (
            <div className="flex min-w-0 items-center gap-1.5">
              <IdCard className="size-3.5 shrink-0 text-muted-foreground" />
              <dt className="sr-only">ID proof</dt>
              <dd className="truncate text-muted-foreground">
                {ID_PROOF_LABEL[profile.idProofType]} · <span className="font-mono">{profile.idProofNumber}</span>
              </dd>
            </div>
          ) : null}
          {profile.altContactPhone ? (
            <div className="flex min-w-0 items-center gap-1.5">
              <Phone className="size-3.5 shrink-0 text-destructive/70" />
              <dt className="sr-only">Emergency contact</dt>
              <dd className="truncate text-muted-foreground">
                SOS: {profile.altContactName} · {prettyMobile(profile.altContactPhone)}
              </dd>
            </div>
          ) : null}
        </dl>
      ) : (
        <button type="button" onClick={onEdit} className="rounded-xl bg-warning/8 px-3 py-2 text-left text-[12.5px] font-medium text-warning hover:bg-warning/12">
          Details missing: add their mobile, joining date and address.
        </button>
      )}

      <div className={cn("grid gap-2", person.role === "receptionist" ? "grid-cols-2" : "grid-cols-1")}>
        {person.role === "receptionist" ? <AccessButton staffId={person.id} name={person.name} className="h-9 w-full rounded-xl text-[13px]" /> : null}
        <ResetLoginButton staffId={person.id} name={person.name} className="h-9 w-full rounded-xl text-[13px]" />
      </div>
    </li>
  );
}

/** Reception (and, for labs, collector) logins: full details, access, password reset, edit and remove. */
export function TeamScreen() {
  const session = useQuery(sessionQuery);
  const people = useQuery(receptionistsQuery);
  const queryClient = useQueryClient();
  const today = useClinicToday(session.data?.clinic?.timezone || "Asia/Kolkata");
  const allowed = session.data?.clinic?.allowReceptionistLogins === true;
  // A lab on Pro can also add collectors: a login that only sees the home visits it is sent on.
  const canCollect = session.data?.clinic?.kind === "lab" && session.data.clinic.allowHomeCollection === true;
  const [adding, setAdding] = useState<"receptionist" | "collector" | null>(null);
  const [editing, setEditing] = useState<Receptionist | null>(null);
  const [removing, setRemoving] = useState<Receptionist | null>(null);
  const [created, setCreated] = useState<{ name: string; email: string; password: string } | null>(null);
  const maxReception = session.data?.clinic?.maxReceptionists ?? 1;
  const staff = people.data?.staff ?? [];
  const receptionCount = staff.filter((person) => person.role === "receptionist").length;
  // The plan's reception seats: Starter 1, Pro 5, Enterprise 20. Collectors are counted on their own.
  const receptionFull = receptionCount >= maxReception;
  const plan = session.data?.clinic?.plan ?? "starter";
  const upgradeHint =
    maxReception >= 20 ? "Remove a login to add another." : plan === "enterprise" ? "Contact ClinicTurn to add more." : `Move to ${plan === "pro" ? "Enterprise" : "Pro"} for more desk logins.`;

  const remove = useMutation({
    mutationFn: (person: Receptionist) => removeReceptionist(person.id),
    onSuccess: async (_result, person) => {
      setRemoving(null);
      toast.success(`${person.name} is removed. Their login stopped working.`);
      await queryClient.invalidateQueries({ queryKey: receptionistsQuery.queryKey });
      await queryClient.invalidateQueries({ queryKey: ["staff-access"] });
    },
    onError: (reason) => toast.error(reason instanceof ApiError ? reason.message : "Could not remove the login"),
  });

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
            {receptionFull ? <p className="mt-1.5 text-[12px] text-warning">All desk logins are in use. {upgradeHint}</p> : null}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" className="h-10 gap-1.5 rounded-xl font-semibold" disabled={receptionFull} onClick={() => setAdding("receptionist")}>
              <UserPlus className="size-4" />
              Add receptionist
            </Button>
            {canCollect ? (
              <Button type="button" variant="outline" className="h-10 gap-1.5 rounded-xl" onClick={() => setAdding("collector")}>
                <UserPlus className="size-4" />
                Add collector
              </Button>
            ) : null}
          </div>
        </Card>
      )}

      {created ? (
        <Card className="flex flex-col gap-2 bg-success/6 p-4 sm:flex-row sm:items-center sm:p-4">
          <div className="min-w-0 flex-1 text-[13.5px]">
            <p className="font-semibold">{created.password ? `${created.name} can sign in now` : `${created.name}'s sign-in email changed`}</p>
            <p className="mt-0.5 text-muted-foreground">
              {created.email}
              {created.password ? (
                <>
                  {" "}
                  · <span className="font-mono font-semibold text-foreground">{created.password}</span>
                </>
              ) : (
                " · they were signed out and use the new email from now on."
              )}
            </p>
            {created.password ? <p className="text-[12px] text-muted-foreground">Share it with them now. The password is not shown again.</p> : null}
          </div>
          {created.password ? (
            <Button
              type="button"
              variant="outline"
              className="h-9 gap-1.5 rounded-xl"
              onClick={() => navigator.clipboard.writeText(`Email: ${created.email}\nPassword: ${created.password}`).then(() => toast.success("Copied."))}
            >
              <Copy className="size-3.5" />
              Copy email and password
            </Button>
          ) : null}
        </Card>
      ) : null}

      <Card>
        <h2 className="text-[16px] font-semibold tracking-[-0.02em]">{canCollect ? "Logins" : "Desk logins"}</h2>
        <p className="mt-0.5 text-[12.5px] text-muted-foreground">
          {canCollect ? "Reception runs the lab desk; collectors only see the home visits you send them on." : "Reception runs the queue, bookings and patient chats."} Nobody resets their own password: use Reset login.
        </p>
        {people.isError ? (
          <div className="mt-4">
            <ErrorText>{people.error instanceof ApiError ? people.error.message : "Could not load desk logins"}</ErrorText>
          </div>
        ) : null}
        <ul className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-2 2xl:grid-cols-3">
          {people.isLoading
            ? [0, 1].map((row) => (
                <li key={row} className="flex items-center gap-3 rounded-2xl p-4 ring-1 ring-border/70">
                  <Skeleton className="size-12 rounded-xl" />
                  <div className="flex-1 space-y-1.5">
                    <Skeleton className="h-4 w-28" />
                    <Skeleton className="h-3 w-40" />
                  </div>
                </li>
              ))
            : null}
          {staff.map((person) => (
            <PersonCard key={person.id} person={person} today={today} onEdit={() => setEditing(person)} onDelete={() => setRemoving(person)} />
          ))}
        </ul>
        {people.data && staff.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
            <span className="grid size-12 place-items-center rounded-2xl bg-muted text-muted-foreground">
              <Users className="size-5" />
            </span>
            <p className="text-sm font-medium">No desk login yet</p>
            <p className="max-w-xs text-[12.5px] text-muted-foreground">The owner covers the front desk until you add someone.</p>
          </div>
        ) : null}
      </Card>

      {adding ? (
        <ReceptionForm
          key={`add-${adding}`}
          open
          role={adding}
          today={today}
          onClose={() => setAdding(null)}
          onCreated={(made) => {
            setCreated(made);
            toast.success(`${made.name} is added.`);
          }}
        />
      ) : null}
      {editing ? (
        <ReceptionForm
          key={`edit-${editing.id}`}
          open
          person={editing}
          role={editing.role}
          today={today}
          onClose={() => setEditing(null)}
          onCreated={(changed) => setCreated(changed)}
        />
      ) : null}

      <Modal
        open={Boolean(removing)}
        title={`Remove ${removing?.name ?? "this login"}?`}
        description={`${removing?.name ?? "They"} can no longer sign in, on any device, from now. Visits and payments they handled stay on record with their name.`}
        onClose={() => setRemoving(null)}
      >
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" className="h-10 rounded-xl" onClick={() => setRemoving(null)} disabled={remove.isPending}>
            Keep login
          </Button>
          <Button type="button" className="h-10 gap-1.5 rounded-xl bg-destructive font-semibold text-white hover:bg-destructive/90" loading={remove.isPending} onClick={() => removing && remove.mutate(removing)}>
            <Trash2 className="size-4" />
            Remove {removing?.name}
          </Button>
        </div>
      </Modal>
    </Page>
  );
}
