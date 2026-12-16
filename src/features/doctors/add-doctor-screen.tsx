"use client";

import { Input, labelClass, textareaClass } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { DoctorNameFields, doctorFirstName } from "./doctor-name-fields";
import { sessionQuery } from "@/api/auth/auth.api";
import { ApiError } from "@/api/client";
import { invalidateDoctorRosterQueries } from "@/api/desk/invalidate";
import {
  createDoctor,
  doctorsQuery,
  saveSchedule,
  uploadDoctorPhoto,
} from "@/api/doctors/doctors.api";
import { Page, PageHeader, Panel } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  Calendar,
  Camera,
  Check,
  Clock,
  Copy,
  KeyRound,
  Loader2,
  MessageCircle,
  Stethoscope,
  Upload,
} from "lucide-react";
import {
  clinicDayHours,
  clinicHoursWindow,
  dayShifts,
  normalizeClinicWeeklyHours,
} from "@/lib/clinic-hours";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";

const specialties = [
  "General Physician / Internal Medicine",
  "Cardiologist (Heart Specialist)",
  "Dermatologist & Cosmetologist (Skin & Hair)",
  "Pediatrician & Child Specialist",
  "Orthopedic Surgeon (Bones & Joints)",
  "Gynecologist & Obstetrician (OB-GYN)",
  "ENT Specialist (Ear, Nose & Throat)",
  "Ophthalmologist (Eye Surgeon)",
  "Dentist / Dental Surgeon",
  "Neurologist / Neurosurgeon",
  "Psychiatrist & Mental Health",
  "Pulmonologist / Chest Specialist",
  "Gastroenterologist (Liver & Digestion)",
  "Endocrinologist / Diabetologist",
  "Nephrologist & Urologist (Kidney)",
  "Oncologist (Cancer Specialist)",
  "General & Laparoscopic Surgeon",
  "Ayurvedic Physician (BAMS)",
  "Homeopathic Physician (BHMS)",
  "Physiotherapist & Rehab",
  "Clinical Nutritionist & Dietitian",
];

const qualifications = [
  "MBBS",
  "MBBS, MD (General Medicine)",
  "MBBS, MS (General Surgery)",
  "MBBS, MS (Orthopedics)",
  "MBBS, MD (Pediatrics)",
  "MBBS, MS (OB-GYN) / DGO",
  "MBBS, MD, DM (Cardiology)",
  "MBBS, MD, DM (Neurology)",
  "MBBS, MD (Dermatology)",
  "MBBS, MS (Ophthalmology)",
  "MBBS, MS (ENT)",
  "BDS / MDS (Dental Surgery)",
  "BAMS / MD (Ayurveda)",
  "BHMS (Homeopathy)",
  "BPT / MPT (Physiotherapy)",
];

const weekdays = [
  { day: 1, label: "Mon" },
  { day: 2, label: "Tue" },
  { day: 3, label: "Wed" },
  { day: 4, label: "Thu" },
  { day: 5, label: "Fri" },
  { day: 6, label: "Sat" },
  { day: 0, label: "Sun" },
];

export function AddDoctorScreen() {
  const router = useRouter();
  const session = useQuery(sessionQuery);
  const doctors = useQuery(doctorsQuery);
  const queryClient = useQueryClient();

  const clinic = session.data?.clinic;
  const clinicPlan = clinic?.plan || "starter";
  const clinicSlug = clinic?.slug || "clinic";
  const currencySymbol = "₹";
  const allowDedicatedWhatsApp = clinic?.allowDedicatedWhatsApp === true;

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  // The owner can be this doctor (no second login) while they are not on the roster yet.
  const canBeSelf = session.data?.role === "owner" && !session.data?.doctorId;
  const [isSelf, setIsSelf] = useState(false);
  const self = canBeSelf && isSelf;
  const [specialty, setSpecialty] = useState("General Physician / Internal Medicine");
  const [customSpecialty, setCustomSpecialty] = useState("");
  const [whatsappPhone, setWhatsappPhone] = useState("");
  const [qualification, setQualification] = useState("MBBS");
  const [customQualification, setCustomQualification] = useState("");
  const [experienceYears, setExperienceYears] = useState("");
  const [registrationNumber, setRegistrationNumber] = useState("");
  const [consultationFee, setConsultationFee] = useState("");
  const [followUpFee, setFollowUpFee] = useState("");
  const [roomNumber, setRoomNumber] = useState("");
  const [bio, setBio] = useState("");
  const [photoUrl, setPhotoUrl] = useState("");
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [error, setError] = useState("");
  const [createdLogin, setCreatedLogin] = useState<{
    id?: string;
    email: string;
    /** Null when the owner added themself: their own login is the doctor's. */
    password: string | null;
    passwordSent: boolean;
    scheduleWarning?: string;
  } | null>(null);
  const [copiedField, setCopiedField] = useState<"email" | "password" | null>(null);
  const [selectedDays, setSelectedDays] = useState<number[]>([]);
  const [maxTokens, setMaxTokens] = useState(40);
  const [slotMinutes, setSlotMinutes] = useState(15);
  const [daysFromClinic, setDaysFromClinic] = useState(false);

  const clinicWeek = useMemo(
    () =>
      normalizeClinicWeeklyHours(
        clinic?.clinicWeeklyHours,
        clinic?.clinicOpenTime || "09:00",
        clinic?.clinicCloseTime || "21:00",
      ),
    [clinic?.clinicWeeklyHours, clinic?.clinicOpenTime, clinic?.clinicCloseTime],
  );
  const { openTime: clinicOpenTime, closeTime: clinicCloseTime } = useMemo(
    () => clinicHoursWindow(clinicWeek),
    [clinicWeek],
  );
  const openClinicDays = useMemo(
    () => clinicWeek.filter((day) => !day.closed).map((day) => day.weekday),
    [clinicWeek],
  );

  useEffect(() => {
    if (!clinic || daysFromClinic) return;
    setSelectedDays(openClinicDays.length > 0 ? openClinicDays : [1, 2, 3, 4, 5, 6]);
    setDaysFromClinic(true);
  }, [clinic, daysFromClinic, openClinicDays]);

  const roster = doctors.data ?? [];
  const maxDoctors = clinic?.maxDoctors ?? (clinicPlan === "starter" ? 1 : clinicPlan === "pro" ? 5 : 50);
  const isLimitReached = roster.length >= maxDoctors;

  const handlePhotoUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    setError("");
    const reader = new FileReader();
    reader.onload = (ev) => {
      setPhotoUrl(ev.target?.result as string);
      setUploadingPhoto(false);
    };
    reader.onerror = () => {
      setError("Could not read that photo.");
      setUploadingPhoto(false);
    };
    reader.readAsDataURL(file);
  };

  const create = useMutation({
    mutationFn: async () => {
      if (!doctorFirstName(name)) throw new Error("Enter the doctor's first name.");
      if (!self && (!email.trim() || !email.includes("@"))) throw new Error("Enter the doctor's own email.");
      if (isLimitReached) {
        throw new Error(`This ${clinicPlan} plan allows ${maxDoctors} doctor seat${maxDoctors === 1 ? "" : "s"}.`);
      }
      const toFee = (raw: string) => {
        const n = Number(raw);
        return raw.trim() && Number.isFinite(n) && n >= 0 ? n : null;
      };
      const toYears = (raw: string) => {
        const n = Number(raw);
        return raw.trim() && Number.isFinite(n) && n >= 0 ? n : null;
      };
      if (selectedDays.length > 0) {
        for (const weekday of selectedDays) {
          const day = clinicDayHours(clinicWeek, weekday);
          if (!day || day.closed) {
            throw new Error(
              "One of the selected days is closed at the clinic. Turn that day off, or open it in Settings → Clinic hours.",
            );
          }
        }
      }

      const created = await createDoctor({
        name: name.trim(),
        ...(self ? { self: true } : { email: email.trim().toLowerCase() }),
        specialty: (customSpecialty.trim() || specialty) || null,
        avgConsultMinutes: Math.max(3, Math.min(60, Number(slotMinutes) || 15)),
        whatsappPhone: allowDedicatedWhatsApp ? whatsappPhone.trim() || null : null,
        qualification: (customQualification.trim() || qualification).trim() || null,
        experienceYears: toYears(experienceYears),
        registrationNumber: registrationNumber.trim() || null,
        consultationFee: toFee(consultationFee),
        followUpFee: toFee(followUpFee),
        roomNumber: roomNumber.trim() || null,
        bio: bio.trim() || null,
        photoUrl: photoUrl.startsWith("data:") ? null : photoUrl.trim() || null,
      });

      if (created?.id && photoUrl.startsWith("data:")) {
        try {
          await uploadDoctorPhoto(created.id, photoUrl);
        } catch {
          // Photo can be added later from edit.
        }
      }

      let scheduleWarning = "";
      if (created?.id && selectedDays.length > 0) {
        const rows: Array<{ weekday: number; startTime: string; endTime: string; maxTokens: number }> = [];
        for (const weekday of selectedDays) {
          const day = clinicDayHours(clinicWeek, weekday);
          if (!day || day.closed) continue;
          const windows = day.open24Hours
            ? [{ openTime: "00:00", closeTime: "23:59" }]
            : dayShifts(day);
          for (const [index, window] of windows.entries()) {
            rows.push({
              weekday,
              startTime: window.openTime,
              endTime: window.closeTime,
              maxTokens: Math.max(1, (Number(maxTokens) || 40) - (index > 0 ? 10 : 0)),
            });
          }
        }
        if (rows.length === 0) {
          scheduleWarning =
            "Doctor saved, but no open clinic days were selected. Set weekly hours from Edit doctor.";
        } else {
          try {
            await saveSchedule(created.id, rows);
          } catch (reason) {
            scheduleWarning =
              reason instanceof ApiError
                ? `Doctor saved, but weekly hours failed: ${reason.message}`
                : "Doctor saved, but weekly hours could not be saved. Set them from Edit doctor.";
          }
        }
      }

      return { created, scheduleWarning };
    },
    onSuccess: async (result) => {
      void invalidateDoctorRosterQueries(queryClient);
      // The owner's own login now opens this doctor's screen.
      if (self) await queryClient.invalidateQueries({ queryKey: sessionQuery.queryKey });
      const created = result.created;
      setError("");
      setCreatedLogin({
        id: created.id,
        email: created.loginEmail,
        password: created.temporaryPassword,
        passwordSent: created.passwordSent,
        scheduleWarning: result.scheduleWarning || undefined,
      });
    },
    onError: (reason) =>
      setError(reason instanceof ApiError ? reason.message : reason instanceof Error ? reason.message : "Could not add the doctor."),
  });

  const saveDisabled = create.isPending || isLimitReached || !doctorFirstName(name) || (!self && !email.includes("@")) || Boolean(createdLogin);

  async function copyLogin(field: "email" | "password") {
    if (!createdLogin) return;
    const value = field === "email" ? createdLogin.email : createdLogin.password;
    if (!value) return;
    await navigator.clipboard.writeText(value);
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 2000);
  }

  return (
    <Page>
      <PageHeader
        title="Add doctor"
        detail={`${roster.length} of ${maxDoctors} seats used · ${clinicPlan.charAt(0).toUpperCase() + clinicPlan.slice(1)} plan`}
        action={
          createdLogin ? (
            <Button type="button" className="h-10 px-4" onClick={() => router.push(createdLogin.id ? `/app/doctors/${createdLogin.id}/setup` : "/app/doctors")}>
              {createdLogin.id ? "Next: quick setup" : "Done — open roster"}
            </Button>
          ) : (
            <>
              <Link href="/app/doctors" className="inline-flex">
                <Button type="button" variant="outline" className="h-10 px-4">
                  Cancel
                </Button>
              </Link>
              <Button type="button" className="h-10 px-4" disabled={saveDisabled} onClick={() => create.mutate()}>
                {create.isPending ? (
                  <>
                    <Loader2 className="size-3.5 animate-spin" />
                    Saving…
                  </>
                ) : (
                  "Save doctor"
                )}
              </Button>
            </>
          )
        }
      />

      {createdLogin ? (
        <div className="rounded-2xl border border-success/30 bg-success/10 p-4 sm:p-5">
          <div className="flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-success/15 text-success">
              <KeyRound className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-bold text-foreground">{createdLogin.password ? "Doctor login created" : "You are on the roster"}</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {!createdLogin.password
                  ? "No new login: your own login now opens your patients, prescriptions and fees."
                  : createdLogin.passwordSent
                  ? "Password email was sent. Also copy these details and share with the doctor once."
                  : "Email could not be sent from this server. Copy and share this login with the doctor now."}
              </p>
              {createdLogin.password ? (
              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                <div className="rounded-xl border border-border/70 bg-card px-3 py-2.5">
                  <p className="text-[11.5px] font-medium text-muted-foreground">Email</p>
                  <div className="mt-1 flex items-center gap-2">
                    <p className="min-w-0 flex-1 truncate font-mono text-sm font-semibold text-foreground">{createdLogin.email}</p>
                    <button type="button" className="shrink-0 rounded-lg border border-border px-2 py-1 text-xs font-semibold hover:bg-muted" onClick={() => copyLogin("email")}>
                      {copiedField === "email" ? <Check className="size-3.5 text-success" /> : <Copy className="size-3.5" />}
                    </button>
                  </div>
                </div>
                <div className="rounded-xl border border-border/70 bg-card px-3 py-2.5">
                  <p className="text-[11.5px] font-medium text-muted-foreground">Temporary password</p>
                  <div className="mt-1 flex items-center gap-2">
                    <p className="min-w-0 flex-1 truncate font-mono text-sm font-semibold text-foreground">{createdLogin.password}</p>
                    <button type="button" className="shrink-0 rounded-lg border border-border px-2 py-1 text-xs font-semibold hover:bg-muted" onClick={() => copyLogin("password")}>
                      {copiedField === "password" ? <Check className="size-3.5 text-success" /> : <Copy className="size-3.5" />}
                    </button>
                  </div>
                </div>
              </div>
              ) : null}
              {createdLogin.scheduleWarning ? (
                <p className="mt-3 text-xs font-medium text-warning">{createdLogin.scheduleWarning}</p>
              ) : null}
              <div className="mt-4 flex flex-wrap gap-2">
                {createdLogin.id ? (
                  <Button type="button" className="h-9 px-3 text-xs font-semibold" onClick={() => router.push(`/app/doctors/${createdLogin.id}/setup`)}>
                    Next: quick setup (3 steps)
                  </Button>
                ) : null}
                <Button type="button" variant="outline" className="h-9 px-3 text-xs font-semibold" onClick={() => router.push("/app/doctors")}>
                  Open doctors roster
                </Button>
                {createdLogin.password ? (
                <a
                  href="/login"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-9 items-center rounded-xl border border-border bg-background px-3 text-xs font-semibold hover:bg-muted"
                >
                  Open login page
                </a>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {isLimitReached ? (
        <div className="flex flex-col gap-2 rounded-xl border border-warning/30 bg-warning/10 px-3.5 py-3 text-sm text-warning sm:flex-row sm:items-center sm:justify-between">
          <p>
            {clinicPlan} allows {maxDoctors} doctor{maxDoctors === 1 ? "" : "s"}. Ask admin to move this clinic to Pro to add more.
          </p>
          <Link href="/app/settings" className="shrink-0 font-medium text-primary underline-offset-4 hover:underline">
            Request upgrade
          </Link>
        </div>
      ) : null}

      {error ? (
        <div className="flex items-center gap-2 rounded-xl border border-destructive/20 bg-destructive/8 px-3.5 py-2.5 text-sm text-destructive">
          <AlertCircle className="size-4 shrink-0" />
          <span>{error}</span>
        </div>
      ) : null}

      {!createdLogin ? (
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!saveDisabled) create.mutate();
        }}
        className="grid grid-cols-1 gap-2.5 lg:grid-cols-3"
      >
        <div className="space-y-4 lg:col-span-2">
          <Panel>
            <SectionTitle icon={<Stethoscope className="size-4 text-primary" />} title="Identity" detail="Name and credentials" />
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {canBeSelf ? (
                <label className="flex items-start gap-2.5 rounded-xl border border-border px-3 py-2.5 text-sm sm:col-span-2">
                  <input type="checkbox" className="mt-0.5 size-4 accent-primary" checked={isSelf} onChange={(event) => setIsSelf(event.target.checked)} />
                  <span>
                    <span className="block font-semibold">This doctor is me</span>
                    <span className="block text-xs text-muted-foreground">No second login or email: your own login opens your patients, prescriptions and fees.</span>
                  </span>
                </label>
              ) : null}
              <DoctorNameFields value={name} onChange={setName} />
              {self ? null : (
              <label className={cn(labelClass, "sm:col-span-2")}>
                Doctor email *
                <Input
                  
                  type="email"
                  autoComplete="email"
                  placeholder="doctor@clinic.com"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                />
                <span className="mt-1 block text-xs font-normal text-muted-foreground">Their login password is emailed here. This is not the clinic email.</span>
              </label>
              )}
              <label className={labelClass}>
                Specialty
                <Select
                  className="bg-card"
                  value={specialty}
                  onChange={(event) => {
                    setSpecialty(event.target.value);
                    if (event.target.value !== "Other") setCustomSpecialty("");
                  }}
                >
                  {specialties.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                  <option value="Other">Other</option>
                </Select>
              </label>
              {specialty === "Other" ? (
                <label className={labelClass}>
                  Custom specialty
                  <Input
                    
                    value={customSpecialty}
                    onChange={(event) => setCustomSpecialty(event.target.value)}
                    required
                  />
                </label>
              ) : null}
              <label className={labelClass}>
                Qualification
                <Select
                  className="bg-card"
                  value={qualification}
                  onChange={(event) => {
                    setQualification(event.target.value);
                    if (event.target.value !== "Other") setCustomQualification("");
                  }}
                >
                  {qualifications.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                  <option value="Other">Other</option>
                </Select>
              </label>
              {qualification === "Other" ? (
                <label className={labelClass}>
                  Custom qualification
                  <Input
                    
                    value={customQualification}
                    onChange={(event) => setCustomQualification(event.target.value)}
                  />
                </label>
              ) : null}
              <label className={labelClass}>
                Registration no.
                <Input
                  className="font-mono uppercase"
                  placeholder="MCI-2015-88492"
                  value={registrationNumber}
                  onChange={(event) => setRegistrationNumber(event.target.value)}
                />
                <span className="text-[12px] font-normal text-muted-foreground">Optional. Printed on prescriptions and receipts.</span>
              </label>
              <label className={labelClass}>
                Experience (years)
                <Input
                  
                  type="number"
                  min={0}
                  max={60}
                  placeholder="12"
                  value={experienceYears}
                  onChange={(event) => setExperienceYears(event.target.value)}
                />
              </label>
            </div>
          </Panel>

          <Panel>
            <SectionTitle icon={<Clock className="size-4 text-primary" />} title="Room and fees" detail="Chamber and consultation charges" />
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className={labelClass}>
                Room
                <Input  placeholder="OPD-104" value={roomNumber} onChange={(event) => setRoomNumber(event.target.value)} />
              </label>
              <label className={labelClass}>
                Consult fee ({currencySymbol})
                <Input
                  className="font-mono"
                  type="number"
                  min={0}
                  value={consultationFee}
                  onChange={(event) => setConsultationFee(event.target.value)}
                />
              </label>
              <label className={labelClass}>
                Follow-up ({currencySymbol})
                <Input
                  className="font-mono"
                  type="number"
                  min={0}
                  value={followUpFee}
                  onChange={(event) => setFollowUpFee(event.target.value)}
                />
              </label>
            </div>
          </Panel>

          <Panel>
            <SectionTitle
              icon={<Calendar className="size-4 text-primary" />}
              title="Weekly hours"
              detail="Matches clinic open windows for each day. Fine-tune later from Edit doctor."
            />
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/70 bg-muted/20 px-3 py-2">
              <p className="text-[11px] text-muted-foreground">
                Clinic {clinicOpenTime}–{clinicCloseTime}. Change windows in{" "}
                <Link href="/app/settings#hours" className="font-semibold text-primary underline-offset-2 hover:underline">
                  Settings → Clinic hours
                </Link>
                .
              </p>
              <button
                type="button"
                className="text-[11px] font-semibold text-primary underline-offset-2 hover:underline"
                onClick={() => setSelectedDays(openClinicDays)}
              >
                Select clinic open days
              </button>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {weekdays.map(({ day, label }) => {
                const selected = selectedDays.includes(day);
                const clinicDay = clinicDayHours(clinicWeek, day);
                const clinicClosed = Boolean(clinicDay?.closed);
                return (
                  <button
                    key={day}
                    type="button"
                    disabled={clinicClosed}
                    title={
                      clinicClosed
                        ? "Clinic closed this day"
                        : clinicDay
                          ? dayShifts(clinicDay)
                              .map((shift) => `${shift.openTime}–${shift.closeTime}`)
                              .join(", ")
                          : undefined
                    }
                    onClick={() =>
                      setSelectedDays(
                        selected
                          ? selectedDays.filter((item) => item !== day)
                          : [...selectedDays, day].sort((a, b) => a - b),
                      )
                    }
                    className={cn(
                      "grid size-10 place-items-center rounded-lg border text-xs font-semibold",
                      clinicClosed && "cursor-not-allowed border-border/50 bg-muted/40 text-muted-foreground/40",
                      !clinicClosed && selected && "border-primary bg-primary text-primary-foreground",
                      !clinicClosed &&
                        !selected &&
                        "border-border bg-muted text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className={labelClass}>
                Appointment slot (minutes)
                <Input
                  type="number"
                  min={3}
                  max={60}
                  className="font-mono"
                  value={slotMinutes}
                  onChange={(event) => setSlotMinutes(Number(event.target.value))}
                />
              </label>
              <label className={labelClass}>
                Max patients / shift
                <Input
                  type="number"
                  min={5}
                  max={200}
                  className="font-mono"
                  value={maxTokens}
                  onChange={(event) => setMaxTokens(Number(event.target.value))}
                />
              </label>
            </div>
          </Panel>
        </div>

        <div className="space-y-4">
          <Panel>
            <SectionTitle icon={<Camera className="size-4 text-primary" />} title="Photo" detail="Optional" />
            <div className="mt-4 flex flex-col items-center gap-3">
              <div className="grid size-24 place-items-center overflow-hidden rounded-xl border border-border bg-muted">
                {photoUrl ? (
                  <img src={photoUrl} alt="" className="size-full object-cover" />
                ) : (
                  <Camera className="size-6 text-muted-foreground" />
                )}
              </div>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-medium hover:bg-muted">
                <Upload className="size-3.5" />
                {photoUrl ? "Change" : "Upload"}
                <input type="file" accept="image/*" className="hidden" onChange={handlePhotoUpload} disabled={uploadingPhoto} />
              </label>
            </div>
          </Panel>

          <Panel>
            <SectionTitle
              icon={<MessageCircle className="size-4 text-primary" />}
              title="WhatsApp"
              detail={allowDedicatedWhatsApp ? "Optional doctor line" : "Pro / Enterprise"}
            />
            {allowDedicatedWhatsApp ? (
              <>
                <label className={cn(labelClass, "mt-4")}>
                  Mobile
                  <Input
                    className="font-mono"
                    placeholder="+91 98000 00010"
                    value={whatsappPhone}
                    onChange={(event) => setWhatsappPhone(event.target.value)}
                  />
                </label>
                <p className="mt-2 rounded-lg bg-muted px-3 py-2 font-mono text-[11px]">
                  BOOK {clinicSlug} {name.trim() || "doctor"}
                </p>
              </>
            ) : (
              <p className="mt-4 text-xs text-muted-foreground">
                Starter routes doctors through the shared platform WhatsApp number. Per-doctor lines unlock on Pro and
                Enterprise.
              </p>
            )}
          </Panel>

          <Panel>
            <label className={labelClass}>
              Bio
              <textarea
                className={cn(textareaClass, "min-h-24 resize-none")}
                placeholder="Short clinical summary"
                value={bio}
                maxLength={800}
                onChange={(event) => setBio(event.target.value)}
              />
            </label>
            <p className="mt-1 text-right text-[11px] text-muted-foreground">{bio.length}/800</p>
          </Panel>

          <Button type="submit" className="h-10 w-full shadow-brand font-semibold" disabled={saveDisabled}>
            {create.isPending ? "Saving…" : "Save doctor"}
          </Button>
          {!doctorFirstName(name) && !isLimitReached ? (
            <p className="text-center text-xs text-muted-foreground">Enter the doctor name to save.</p>
          ) : null}
        </div>
      </form>
      ) : null}
    </Page>
  );
}

function SectionTitle({ icon, title, detail }: { icon: ReactNode; title: string; detail: string }) {
  return (
    <div className="flex items-start gap-2 border-b border-border pb-3">
      {icon}
      <div>
        <h2 className="text-[15px] font-bold tracking-[-0.02em]">{title}</h2>
        <p className="text-xs text-muted-foreground">{detail}</p>
      </div>
    </div>
  );
}
