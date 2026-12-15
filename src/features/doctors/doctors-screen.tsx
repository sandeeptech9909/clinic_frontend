"use client";

import { emptyClass } from "@/components/ui/panel-kit";
import { actionClass } from "@/components/ui/field";
import { sessionQuery } from "@/api/auth/auth.api";
import { ApiError } from "@/api/client";
import { invalidateDoctorRosterQueries } from "@/api/desk/invalidate";
import {
  deleteDoctor,
  deleteLeave,
  doctorsQuery,
  type Doctor,
} from "@/api/doctors/doctors.api";
import { getClinicToday } from "@/lib/dates";
import { ErrorText, Page, Panel } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toaster";
import { Modal } from "@/components/ui/modal";
import { Skeleton } from "@/components/ui/skeleton";
import { PanelHead, PersonRow, Segmented } from "@/components/ui/panel-kit";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Calendar,
  Check,
  Clock,
  Copy,
  Edit,
  ExternalLink,
  MessageCircle,
  Stethoscope,
  Trash2,
  UserPlus,
  X,
  Zap,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { DutySwitch } from "./duty-switch";
import { ResetLoginButton } from "@/features/team/reset-login-button";
import { DoctorLeavesEditor } from "./doctor-leaves-editor";
import { WeeklyScheduleEditor } from "./weekly-schedule-editor";
import { setupGaps } from "./doctor-setup-screen";

const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** "09:00" → "9 am", "13:30" → "1:30 pm". */
function clock12(hhmm: string) {
  const [h, m] = hhmm.split(":").map(Number) as [number, number];
  return `${((h + 11) % 12) + 1}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "am" : "pm"}`;
}

export function DoctorsScreen() {
  const session = useQuery(sessionQuery);
  const doctors = useQuery(doctorsQuery);
  const queryClient = useQueryClient();

  const clinic = session.data?.clinic;
  const clinicPlan = clinic?.plan || "starter";
  const currencySymbol = "₹";
  const allowDedicatedWhatsApp = clinic?.allowDedicatedWhatsApp === true;
  const isOwner = session.data?.role === "owner";

  // Modal states
  const [deleteDoctorTarget, setDeleteDoctorTarget] = useState<Doctor | null>(null);
  const [deleteError, setDeleteError] = useState("");

  // Feedback states
  const [copiedLinkDoctorId, setCopiedLinkDoctorId] = useState<string | null>(null);

  const refresh = async () => {
    await invalidateDoctorRosterQueries(queryClient);
  };
  const [hoursFor, setHoursFor] = useState<string | null>(null);
  const [leaveFor, setLeaveFor] = useState<string | null>(null);

  const roster = doctors.data ?? [];
  const [doctorView, setDoctorView] = useState<"all" | "duty" | "off">("all");
  const [pickedDoctorId, setPickedDoctorId] = useState<string | null>(null);
  // The picked doctor, or the first one: the right side always shows someone.
  const shownDoctorId = roster.some((doctor) => doctor.id === pickedDoctorId) ? pickedDoctorId : (roster[0]?.id ?? null);
  const activeCount = roster.filter((d) => d.isActive).length;
  const totalSlots = roster.reduce(
    (sum, d) => sum + d.schedules.reduce((sub, s) => sub + s.maxTokens, 0),
    0,
  );

  // Plan limits check
  const maxDoctors = clinic?.maxDoctors ?? (clinicPlan === "starter" ? 1 : clinicPlan === "pro" ? 5 : 20);
  const isLimitReached = roster.length >= maxDoctors;
  const isDowngradedExceeded = clinic?.isDowngradedExceeded ?? (activeCount > maxDoctors);

  const removeLeaveMutation = useMutation({
    mutationFn: ({ doctorId, leaveDate }: { doctorId: string; leaveDate: string }) =>
      deleteLeave(doctorId, leaveDate),
    onSuccess: refresh,
  });

  const removeDoctorMutation = useMutation({
    mutationFn: (doctorId: string) => deleteDoctor(doctorId),
    onSuccess: async () => {
      setDeleteDoctorTarget(null);
      setDeleteError("");
      toast.success("Doctor removed from the roster.");
      await refresh();
      await queryClient.invalidateQueries({ queryKey: ["dashboard-overview"] });
      await queryClient.invalidateQueries({ queryKey: ["queue"] });
    },
    onError: (reason) =>
      setDeleteError(reason instanceof ApiError ? reason.message : "Could not delete the doctor"),
  });

  function copyDoctorBookingLink(_doctor: Doctor) {
    // Shared (and dedicated) booking always uses clinic.bookingLink — never clinic.phone or doctor WA.
    const directLink = clinic?.bookingLink;
    if (!directLink) return;
    navigator.clipboard.writeText(directLink);
    setCopiedLinkDoctorId(_doctor.id);
    setTimeout(() => setCopiedLinkDoctorId(null), 2500);
  }

  return (
    <Page>
      {/* Plan Downgrade Doctor Limit Exceeded Banner */}
      {isDowngradedExceeded && (
        <div className="rounded-2xl border-2 border-warning/40 bg-warning/10 p-4 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-warning">
          <div className="flex items-center gap-3 min-w-0">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-warning/20 text-warning">
              <AlertTriangle className="size-5" />
            </span>
            <div className="min-w-0">
              <h3 className="font-bold text-sm leading-tight">
                Plan downgraded: choose who stays active ({activeCount} active / max {maxDoctors})
              </h3>
              <p className="text-xs text-warning/80 mt-1 leading-relaxed">
                Your <strong>{clinicPlan.toUpperCase()}</strong> plan allows <strong>{maxDoctors}</strong> active
                doctor seat{maxDoctors === 1 ? "" : "s"}. Use the popup to pick who stays on duty — the rest turn
                inactive and queue/WhatsApp only use active seats.
              </p>
            </div>
          </div>
          <span className="shrink-0 rounded-full border border-warning/40 bg-warning/20 text-warning px-3 py-1 text-xs font-bold shadow-2xs">
            Choose in popup
          </span>
        </div>
      )}

      {/* The roster in numbers, and the one action. */}
      <section className="grid shrink-0 grid-cols-2 gap-px overflow-hidden rounded-xl bg-border/60 ring-1 ring-border/60 lg:grid-cols-[minmax(0,1.4fr)_repeat(3,minmax(0,1fr))_auto] [&>*]:bg-card">
        <div className="col-span-2 min-w-0 px-4 py-3 lg:col-span-1">
          <p className="text-[11.5px] text-muted-foreground">{clinic?.kind === "lab" ? "Counters" : "Doctor seats"} · <span className="capitalize">{clinicPlan}</span> plan{clinic?.customSeats ? " (custom)" : ""}</p>
          <p className="text-[20px] leading-tight font-semibold tabular-nums">
            {activeCount}
            <span className="text-[14px] font-medium text-muted-foreground"> / {maxDoctors} in use</span>
          </p>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted">
            <div className={cn("h-full rounded-full", isLimitReached ? "bg-warning" : "bg-primary")} style={{ width: `${Math.min(100, Math.round((activeCount / Math.max(1, maxDoctors)) * 100))}%` }} />
          </div>
        </div>
        <div className="min-w-0 px-4 py-3">
          <p className="text-[11.5px] text-muted-foreground">On the roster</p>
          <p className="text-[20px] leading-tight font-semibold tabular-nums">{roster.length}</p>
          <p className="text-[11px] text-muted-foreground">{roster.length - activeCount ? `${roster.length - activeCount} inactive` : "All active"}</p>
        </div>
        <div className="min-w-0 px-4 py-3">
          <p className="text-[11.5px] text-muted-foreground">On duty now</p>
          <p className="text-[20px] leading-tight font-semibold tabular-nums text-success">{roster.filter((d) => d.isActive && d.onDuty).length}</p>
          <p className="text-[11px] text-muted-foreground">Taking bookings</p>
        </div>
        <div className="min-w-0 px-4 py-3">
          <p className="text-[11.5px] text-muted-foreground">Tokens per week</p>
          <p className="text-[20px] leading-tight font-semibold tabular-nums">{totalSlots}</p>
          <p className="text-[11px] text-muted-foreground">Bookings all doctors can take</p>
        </div>
        <div className="flex min-w-0 items-center justify-end gap-2 px-4 py-3">
          {clinic?.kind === "lab" ? (
            <p className="max-w-[12rem] text-[11.5px] text-muted-foreground">Counters come from the lab&apos;s hours.</p>
          ) : isLimitReached ? (
            <Link href="/app/settings#plan" className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl px-3.5 text-[13px] font-semibold ring-1 ring-warning/40 text-warning hover:bg-warning/8 lg:w-auto">
              <Zap className="size-4" />
              All seats used · More seats
            </Link>
          ) : (
            <Link href="/app/doctors/new" className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-primary px-4 text-[13px] font-semibold text-primary-foreground hover:bg-primary/90 lg:w-auto">
              <UserPlus className="size-4" />
              Add doctor
            </Link>
          )}
        </div>
      </section>


      <Modal
        open={Boolean(deleteDoctorTarget)}
        title="Delete doctor?"
        description="Past visits stay on record. This doctor and their login are removed from the active roster."
        onClose={() => {
          if (removeDoctorMutation.isPending) return;
          setDeleteDoctorTarget(null);
          setDeleteError("");
        }}
      >
        <div className="mt-2 flex flex-col gap-4">
          <div className="rounded-2xl border border-destructive/20 bg-destructive/10 p-3.5 text-xs text-destructive">
            <p className="font-semibold">
              Remove {deleteDoctorTarget?.name ?? "this doctor"} from the roster
            </p>
            <p className="mt-1 opacity-90">
              Finish or cancel their open visits first. Patients can no longer book this doctor.
            </p>
          </div>
          {deleteError ? <ErrorText>{deleteError}</ErrorText> : null}
          <div className="flex flex-col gap-2.5 border-t border-border/50 pt-3 sm:flex-row sm:justify-end">
            <Button
              className={cn(actionClass, "w-full sm:w-fit")}
              type="button"
              variant="ghost"
              disabled={removeDoctorMutation.isPending}
              onClick={() => {
                setDeleteDoctorTarget(null);
                setDeleteError("");
              }}
            >
              Keep doctor
            </Button>
            <Button
              className={cn(actionClass, "w-full bg-destructive font-semibold text-destructive-foreground shadow-sm hover:bg-destructive/90 sm:w-fit")}
              type="button"
              disabled={removeDoctorMutation.isPending || !deleteDoctorTarget}
              onClick={() => {
                if (!deleteDoctorTarget) return;
                removeDoctorMutation.mutate(deleteDoctorTarget.id);
              }}
            >
              {removeDoctorMutation.isPending ? "Removing…" : "Delete doctor"}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Doctors List */}
      {doctors.isPending ? (
        <div className="grid grid-cols-1 gap-5">
          {[0, 1].map((card) => (
            <div key={card} className="flex flex-col gap-5 rounded-3xl border border-border bg-card p-4 shadow-xs sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <Skeleton className="size-12 rounded-2xl" />
                  <div className="space-y-2">
                    <Skeleton className="h-5 w-40" />
                    <Skeleton className="h-3.5 w-28" />
                  </div>
                </div>
                <div className="flex gap-2">
                  <Skeleton className="h-9 w-20" />
                  <Skeleton className="h-9 w-20" />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <Skeleton className="h-20 rounded-2xl" />
                <Skeleton className="h-20 rounded-2xl" />
                <Skeleton className="h-20 rounded-2xl" />
              </div>
              <Skeleton className="h-16 w-full rounded-2xl" />
            </div>
          ))}
        </div>
      ) : roster.length === 0 ? (
        <div className={emptyClass}>No doctors registered yet. Add your first doctor above.</div>
      ) : (
        <div className="grid grid-cols-1 items-start gap-3 lg:grid-cols-[17rem_minmax(0,1fr)]">
          {/* Phone and tablet: doctors in one sideways row, so the chosen doctor is right below. */}
          <div className="flex min-w-0 gap-2 overflow-x-auto pb-1 [scrollbar-width:none] lg:hidden" role="tablist" aria-label="Doctors">
            {roster.map((doctor) => {
              const on = doctor.id === shownDoctorId;
              return (
                <button
                  key={doctor.id}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  onClick={() => setPickedDoctorId(doctor.id)}
                  className={cn("flex shrink-0 items-center gap-2 rounded-xl py-1.5 pr-3 pl-1.5 text-left ring-1 transition-colors", on ? "bg-primary/8 ring-primary/40" : "bg-card ring-border/70")}
                >
                  {doctor.photoUrl ? (
                    <img src={doctor.photoUrl} alt="" className="size-8 rounded-lg object-cover" />
                  ) : (
                    <span className={cn("grid size-8 place-items-center rounded-lg text-[12px] font-semibold", on ? "bg-primary text-primary-foreground" : "bg-muted text-foreground/70")}>
                      {doctor.name.replace(/^Dr\.?\s*/i, "").slice(0, 1).toUpperCase()}
                    </span>
                  )}
                  <span className="max-w-[9rem]">
                    <span className="block truncate text-[12.5px] font-semibold">{doctor.name}</span>
                    <span className="flex items-center gap-1 text-[10.5px] text-muted-foreground">
                      <span className={cn("size-1.5 rounded-full", doctor.isActive && doctor.onDuty ? "bg-success" : "bg-muted-foreground/50")} />
                      {doctor.isActive && doctor.onDuty ? "On duty" : "Off"}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
          <Panel className="hidden flex-col gap-4 lg:sticky lg:top-4 lg:flex">
            <PanelHead icon={Stethoscope} title="Roster" hint={`${roster.length} doctors`} />
            <Segmented
              value={doctorView}
              onChange={setDoctorView}
              label="Doctors"
              className="w-full [&>button]:flex-1 [&>button]:justify-center [&>button]:whitespace-nowrap [&>button]:px-2"
              options={[
                { value: "all", label: "All", count: roster.length },
                { value: "duty", label: "On duty" },
                { value: "off", label: "Off" },
              ]}
            />
            <div className="-mx-1 flex max-h-[60vh] flex-col gap-2.5 overflow-y-auto px-1 pb-1">
              {roster
                .filter((doctor) => (doctorView === "all" ? true : doctorView === "duty" ? doctor.isActive && doctor.onDuty : !doctor.isActive || !doctor.onDuty))
                .map((doctor) => (
                  <PersonRow
                    key={doctor.id}
                    selected={doctor.id === shownDoctorId}
                    onClick={() => setPickedDoctorId(doctor.id)}
                    avatar={
                      doctor.photoUrl ? (
                        <img src={doctor.photoUrl} alt="" className="size-11 shrink-0 rounded-full object-cover" />
                      ) : (
                        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-primary/10 text-sm font-semibold text-primary">
                          {doctor.name.replace(/^Dr\.?\s*/i, "").slice(0, 1).toUpperCase()}
                        </span>
                      )
                    }
                    title={doctor.name}
                    subtitle={doctor.specialty || "Doctor"}
                    trailing={
                      <span className={cn("mt-1 block size-2.5 rounded-full", doctor.isActive && doctor.onDuty ? "bg-success" : "bg-muted-foreground/40")} title={doctor.isActive && doctor.onDuty ? "On duty" : "Off duty"} />
                    }
                  />
                ))}
            </div>
          </Panel>
          <div className="min-w-0">
          {roster.filter((doctor) => doctor.id === shownDoctorId).map((doctor) => {
            const cleanPhone = (doctor.whatsappPhone || clinic?.phone || "").replace(/\D/g, "");
            const testUrl = cleanPhone
              ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(`Hello ${doctor.name}, testing your WhatsApp consultation line.`)}`
              : null;
            const hasDedicatedWhatsApp = !!doctor.whatsappPhone;
            const days = [1, 2, 3, 4, 5, 6, 0].map((weekday) => ({ weekday, rows: doctor.schedules.filter((row) => row.weekday === weekday).sort((x, y) => x.startTime.localeCompare(y.startTime)) }));
            const workingDays = days.filter((day) => day.rows.length > 0).length;
            const weeklyMinutes = doctor.schedules.reduce((sum, row) => {
              const [sh, sm] = row.startTime.split(":").map(Number) as [number, number];
              const [eh, em] = row.endTime.split(":").map(Number) as [number, number];
              return sum + Math.max(0, eh * 60 + em - (sh * 60 + sm));
            }, 0);
            const today = getClinicToday(clinic?.timezone || "Asia/Kolkata");
            const upcomingLeave = doctor.leaves.filter((leave) => leave.leaveDate.slice(0, 10) >= today).sort((x, y) => x.leaveDate.localeCompare(y.leaveDate));
            const rupee = (value: number | null | undefined) => (value != null ? `${currencySymbol}${value.toLocaleString("en-IN")}` : "Not set");
            const leaveLabel = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

            return (
              <div key={doctor.id} className="flex flex-col gap-3">
                {/* Who: photo, name, credentials, and what can be done */}
                <Panel className="flex flex-col gap-4 2xl:flex-row 2xl:items-center">
                  <div className="flex min-w-0 flex-1 items-center gap-4">
                    <div className="relative shrink-0">
                      {doctor.photoUrl ? (
                        <img src={doctor.photoUrl} alt={doctor.name} className="size-16 rounded-2xl object-cover ring-1 ring-border/70" />
                      ) : (
                        <span className="grid size-16 place-items-center rounded-2xl bg-primary/10 text-[22px] font-semibold text-primary">
                          {doctor.name.replace(/^Dr\.?\s*/i, "").slice(0, 1).toUpperCase()}
                        </span>
                      )}
                      <span className={cn("absolute -right-1 -bottom-1 size-4 rounded-full ring-[3px] ring-card", doctor.isActive && doctor.onDuty ? "bg-success" : "bg-muted-foreground/50")} title={doctor.isActive && doctor.onDuty ? "On duty" : "Off duty"} />
                    </div>
                    <div className="min-w-0">
                      <h2 className="line-clamp-2 text-[19px] leading-tight font-semibold tracking-[-0.02em]">{doctor.name}</h2>
                      <p className="mt-0.5 line-clamp-2 text-[12.5px] text-muted-foreground">{[doctor.specialty ?? "General OPD", doctor.qualification].filter(Boolean).join(" · ")}</p>
                      <div className="mt-2 flex flex-wrap gap-1.5 text-[11.5px]">
                        {doctor.roomNumber ? <span className="rounded-md bg-primary/8 px-2 py-0.5 font-medium text-primary">Room {doctor.roomNumber}</span> : null}
                        {doctor.experienceYears ? <span className="rounded-md bg-muted px-2 py-0.5 text-foreground/75">{doctor.experienceYears} yrs experience</span> : null}
                        {doctor.registrationNumber ? <span className="rounded-md bg-muted px-2 py-0.5 font-mono text-foreground/75">Reg {doctor.registrationNumber}</span> : null}
                        {!doctor.isActive ? <span className="rounded-md bg-warning/12 px-2 py-0.5 font-medium text-warning">Not on the roster</span> : null}
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 2xl:justify-end">
                    {doctor.isActive ? <DutySwitch doctorId={doctor.id} onDuty={doctor.onDuty} /> : null}
                    {isOwner && doctor.staffId ? <ResetLoginButton staffId={doctor.staffId} name={doctor.name} className="h-9 rounded-xl text-[12.5px]" /> : null}
                    <Link href={`/app/doctors/${doctor.id}/edit`} className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-primary px-3.5 text-[13px] font-semibold text-primary-foreground hover:bg-primary/90">
                      <Edit className="size-3.5" />
                      Edit profile
                    </Link>
                    {isOwner ? (
                      <button
                        type="button"
                        aria-label={`Delete ${doctor.name}`}
                        title="Delete doctor"
                        onClick={() => {
                          setDeleteError("");
                          setDeleteDoctorTarget(doctor);
                        }}
                        className="ml-auto grid size-9 place-items-center rounded-xl text-destructive ring-1 ring-border hover:bg-destructive/8 2xl:ml-0"
                      >
                        <Trash2 className="size-4" />
                      </button>
                    ) : null}
                  </div>
                </Panel>

                {isOwner && setupGaps(doctor).length > 0 ? (
                  <div className="flex flex-col gap-2 rounded-2xl bg-warning/8 px-4 py-3 ring-1 ring-warning/25 sm:flex-row sm:items-center">
                    <p className="min-w-0 flex-1 text-[12.5px] text-warning">
                      <span className="font-semibold">Not ready for bookings yet.</span> Still needed: {setupGaps(doctor).join(", ")}.
                    </p>
                    <Link href={`/app/doctors/${doctor.id}/setup`} className="inline-flex h-9 shrink-0 items-center justify-center rounded-xl bg-warning px-3.5 text-[12.5px] font-semibold text-white hover:bg-warning/90">
                      Finish setup
                    </Link>
                  </div>
                ) : null}

                {/* Visits and fees, one strip */}
                <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl bg-border/60 ring-1 ring-border/60 lg:grid-cols-4 [&>*]:bg-card">
                  {[
                    { label: "First visit fee", value: rupee(doctor.consultationFee), note: "Per consultation" },
                    { label: "Follow-up fee", value: rupee(doctor.followUpFee), note: "Return visits" },
                    { label: "Visit length", value: `${doctor.avgConsultMinutes} min`, note: "Sets booking times" },
                    { label: "Hours a week", value: `${Math.round((weeklyMinutes / 60) * 10) / 10} h`, note: `${workingDays} working ${workingDays === 1 ? "day" : "days"}` },
                  ].map((item) => (
                    <div key={item.label} className="min-w-0 px-4 py-3">
                      <p className="truncate text-[11.5px] text-muted-foreground">{item.label}</p>
                      <p className={cn("truncate text-[18px] leading-tight font-semibold tabular-nums", item.value === "Not set" && "text-[14px] font-medium text-muted-foreground")}>{item.value}</p>
                      <p className="truncate text-[11px] text-muted-foreground">{item.note}</p>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 items-stretch gap-3 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
                  {/* The week, Monday first; days off shown as Off */}
                  <Panel className="flex flex-col gap-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-[14.5px] font-semibold">Weekly hours</h3>
                        <p className="text-[12px] text-muted-foreground">When patients can book this doctor</p>
                      </div>
                      <Button type="button" variant="outline" size="sm" className="h-8 gap-1.5 rounded-lg text-[12px]" onClick={() => setHoursFor(doctor.id)}>
                        <Clock className="size-3.5" />
                        Edit
                      </Button>
                    </div>
                    <ul className="divide-y divide-border/50">
                      {days.map((day) => (
                        <li key={day.weekday} className="flex items-center gap-3 py-2 text-[12.5px]">
                          <span className={cn("w-10 font-semibold", day.rows.length ? "text-foreground" : "text-muted-foreground")}>{weekdays[day.weekday]}</span>
                          {day.rows.length ? (
                            <span className="flex flex-1 flex-wrap gap-1.5">
                              {day.rows.map((row) => (
                                <span key={row.id} className="rounded-md bg-primary/8 px-2 py-0.5 font-medium text-primary tabular-nums">
                                  {clock12(row.startTime)}–{clock12(row.endTime)}
                                </span>
                              ))}
                            </span>
                          ) : (
                            <span className="flex-1 text-muted-foreground">Off</span>
                          )}
                          {day.rows.length ? <span className="shrink-0 text-[11px] text-muted-foreground tabular-nums">up to {day.rows.reduce((sum, row) => sum + row.maxTokens, 0)} patients</span> : null}
                        </li>
                      ))}
                    </ul>
                  </Panel>

                  <div className="flex flex-col gap-3">
                    {/* Leave ahead */}
                    <Panel className="flex flex-col gap-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="text-[14.5px] font-semibold">Leave</h3>
                          <p className="text-[12px] text-muted-foreground">Clinic open, this doctor away</p>
                        </div>
                        <Button type="button" variant="outline" size="sm" className="h-8 gap-1.5 rounded-lg text-[12px]" onClick={() => setLeaveFor(doctor.id)}>
                          <Calendar className="size-3.5" />
                          Add leave
                        </Button>
                      </div>
                      {upcomingLeave.length === 0 ? (
                        <p className="rounded-xl bg-muted/40 px-3 py-3 text-center text-[12.5px] text-muted-foreground">No leave coming up.</p>
                      ) : (
                        <ul className="flex flex-col gap-1.5">
                          {upcomingLeave.slice(0, 5).map((leave) => {
                            const dateStr = leave.leaveDate.slice(0, 10);
                            return (
                              <li key={leave.id} className="flex items-center gap-2 rounded-lg bg-destructive/6 px-2.5 py-1.5 text-[12.5px]">
                                <Calendar className="size-3.5 shrink-0 text-destructive" />
                                <span className="font-medium">{leaveLabel(dateStr)}</span>
                                {leave.reason ? <span className="min-w-0 flex-1 truncate text-muted-foreground">{leave.reason}</span> : <span className="flex-1" />}
                                <button
                                  type="button"
                                  onClick={() => removeLeaveMutation.mutate({ doctorId: doctor.id, leaveDate: dateStr })}
                                  disabled={removeLeaveMutation.isPending}
                                  aria-label={`Cancel leave on ${dateStr}`}
                                  title="Cancel this leave"
                                  className="grid size-6 place-items-center rounded-md text-muted-foreground hover:bg-destructive/12 hover:text-destructive"
                                >
                                  <X className="size-3.5" />
                                </button>
                              </li>
                            );
                          })}
                          {upcomingLeave.length > 5 ? <li className="text-[11.5px] text-muted-foreground">+{upcomingLeave.length - 5} more</li> : null}
                        </ul>
                      )}
                    </Panel>

                    {/* Booking line */}
                    <Panel className="flex flex-col gap-3">
                      <div className="flex items-center gap-2.5">
                        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-success/12 text-success">
                          <MessageCircle className="size-4" />
                        </span>
                        <div className="min-w-0">
                          <h3 className="text-[14.5px] font-semibold">Booking on WhatsApp</h3>
                          <p className="truncate text-[12px] text-muted-foreground">
                            {hasDedicatedWhatsApp ? <span className="font-mono text-foreground/80">{doctor.whatsappPhone}</span> : `Clinic line ${clinic?.phone || "not set"}`}
                          </p>
                        </div>
                      </div>
                      <p className="text-[11.5px] text-muted-foreground">
                        {hasDedicatedWhatsApp
                          ? "Patients of this doctor reach this number."
                          : allowDedicatedWhatsApp
                            ? "No own number yet: add one in Edit profile."
                            : "Pro gives each doctor an own WhatsApp line."}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <Button type="button" variant="outline" size="sm" className="h-8 gap-1.5 rounded-lg text-[12px]" onClick={() => copyDoctorBookingLink(doctor)}>
                          {copiedLinkDoctorId === doctor.id ? <Check className="size-3.5 text-success" /> : <Copy className="size-3.5" />}
                          {copiedLinkDoctorId === doctor.id ? "Copied" : "Copy booking link"}
                        </Button>
                        {testUrl ? (
                          <a href={testUrl} target="_blank" rel="noreferrer" className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[12px] font-medium text-success ring-1 ring-success/30 hover:bg-success/8">
                            Test on WhatsApp
                            <ExternalLink className="size-3" />
                          </a>
                        ) : null}
                      </div>
                    </Panel>
                  </div>
                </div>
              </div>
            );
          })}
          </div>
        </div>
      )}
      {(() => {
        const doctor = roster.find((row) => row.id === hoursFor);
        return (
          <Modal
            open={Boolean(doctor)}
            title={doctor ? `Weekly hours · ${doctor.name}` : "Weekly hours"}
            description="Half day, full day, or Off — even when the clinic is open that weekday."
            size="lg"
            onClose={() => setHoursFor(null)}
          >
            {doctor ? (
              <WeeklyScheduleEditor
                key={doctor.id}
                doctorId={doctor.id}
                schedules={doctor.schedules}
                clinicOpenTime={clinic?.clinicOpenTime || "09:00"}
                clinicCloseTime={clinic?.clinicCloseTime || "21:00"}
                clinicWeeklyHours={clinic?.clinicWeeklyHours}
                onSaved={async () => {
                  await refresh();
                  setHoursFor(null);
                }}
                onCancel={() => setHoursFor(null)}
              />
            ) : null}
          </Modal>
        );
      })()}
      {(() => {
        const doctor = roster.find((row) => row.id === leaveFor);
        return (
          <Modal
            open={Boolean(doctor)}
            title={doctor ? `Leave · ${doctor.name}` : "Leave"}
            description="Mark one-off leave when the clinic is open but this doctor is away. Booked patients get WhatsApp notice."
            size="lg"
            onClose={() => setLeaveFor(null)}
          >
            {doctor ? (
              <DoctorLeavesEditor
                key={`${doctor.id}-leave-modal`}
                doctorId={doctor.id}
                doctorName={doctor.name}
                leaves={doctor.leaves}
                todayIso={getClinicToday(clinic?.timezone || "Asia/Kolkata")}
                clinicOpenTime={clinic?.clinicOpenTime || "09:00"}
                clinicCloseTime={clinic?.clinicCloseTime || "21:00"}
                clinicWeeklyHours={clinic?.clinicWeeklyHours}
                clinicHolidays={clinic?.clinicHolidays}
                onChanged={refresh}
                onNotified={(message) => toast.success(message)}
              />
            ) : null}
          </Modal>
        );
      })()}
    </Page>
  );
}
