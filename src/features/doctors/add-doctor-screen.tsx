"use client";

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
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";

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

const consultTimes = [5, 8, 10, 12, 15, 20, 25, 30, 45];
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
  const [specialty, setSpecialty] = useState("General Physician / Internal Medicine");
  const [customSpecialty, setCustomSpecialty] = useState("");
  const [avgMinutes, setAvgMinutes] = useState(8);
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
    email: string;
    password: string;
    passwordSent: boolean;
    scheduleWarning?: string;
  } | null>(null);
  const [copiedField, setCopiedField] = useState<"email" | "password" | null>(null);
  const [selectedDays, setSelectedDays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("13:00");
  const [maxTokens, setMaxTokens] = useState(30);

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
      if (!name.trim()) throw new Error("Enter the doctor name.");
      if (!email.trim() || !email.includes("@")) throw new Error("Enter the doctor's own email.");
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
      const hhmm = (value: string) => {
        const match = value.trim().match(/^([01]?\d|2[0-3]):([0-5]\d)/);
        if (!match) return null;
        return `${match[1]!.padStart(2, "0")}:${match[2]}`;
      };

      const created = await createDoctor({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        specialty: (customSpecialty.trim() || specialty) || null,
        avgConsultMinutes: avgMinutes,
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
        const start = hhmm(startTime);
        const end = hhmm(endTime);
        if (!start || !end) {
          scheduleWarning = "Doctor saved, but weekly hours need a valid start/end time. Set them from Edit doctor.";
        } else {
          try {
            await saveSchedule(
              created.id,
              selectedDays.map((weekday) => ({
                weekday,
                startTime: start,
                endTime: end,
                maxTokens: Number(maxTokens) || 30,
              })),
            );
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
      await invalidateDoctorRosterQueries(queryClient);
      const created = result.created;
      setError("");
      setCreatedLogin({
        email: created.loginEmail,
        password: created.temporaryPassword,
        passwordSent: created.passwordSent,
        scheduleWarning: result.scheduleWarning || undefined,
      });
    },
    onError: (reason) =>
      setError(reason instanceof ApiError ? reason.message : reason instanceof Error ? reason.message : "Could not add the doctor."),
  });

  const saveDisabled = create.isPending || isLimitReached || !name.trim() || !email.includes("@") || Boolean(createdLogin);

  async function copyLogin(field: "email" | "password") {
    if (!createdLogin) return;
    const value = field === "email" ? createdLogin.email : createdLogin.password;
    await navigator.clipboard.writeText(value);
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 2000);
  }

  return (
    <Page className="gap-4">
      <PageHeader
        title="Add doctor"
        detail={`${roster.length} of ${maxDoctors} seats used · ${clinicPlan} plan`}
        action={
          createdLogin ? (
            <Button type="button" className="h-10 px-4" onClick={() => router.push("/app/doctors")}>
              Done — open roster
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
              <h2 className="text-base font-bold text-foreground">Doctor login created</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {createdLogin.passwordSent
                  ? "Password email was sent. Also copy these details and share with the doctor once."
                  : "Email could not be sent from this server. Copy and share this login with the doctor now."}
              </p>
              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                <div className="rounded-xl border border-border/70 bg-card px-3 py-2.5">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Email</p>
                  <div className="mt-1 flex items-center gap-2">
                    <p className="min-w-0 flex-1 truncate font-mono text-sm font-semibold text-foreground">{createdLogin.email}</p>
                    <button type="button" className="shrink-0 rounded-lg border border-border px-2 py-1 text-xs font-semibold hover:bg-muted" onClick={() => copyLogin("email")}>
                      {copiedField === "email" ? <Check className="size-3.5 text-success" /> : <Copy className="size-3.5" />}
                    </button>
                  </div>
                </div>
                <div className="rounded-xl border border-border/70 bg-card px-3 py-2.5">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Temporary password</p>
                  <div className="mt-1 flex items-center gap-2">
                    <p className="min-w-0 flex-1 truncate font-mono text-sm font-semibold text-foreground">{createdLogin.password}</p>
                    <button type="button" className="shrink-0 rounded-lg border border-border px-2 py-1 text-xs font-semibold hover:bg-muted" onClick={() => copyLogin("password")}>
                      {copiedField === "password" ? <Check className="size-3.5 text-success" /> : <Copy className="size-3.5" />}
                    </button>
                  </div>
                </div>
              </div>
              {createdLogin.scheduleWarning ? (
                <p className="mt-3 text-xs font-medium text-warning">{createdLogin.scheduleWarning}</p>
              ) : null}
              <div className="mt-4 flex flex-wrap gap-2">
                <Button type="button" className="h-9 px-3 text-xs font-semibold" onClick={() => router.push("/app/doctors")}>
                  Open doctors roster
                </Button>
                <a
                  href="/login"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-9 items-center rounded-xl border border-border bg-background px-3 text-xs font-semibold hover:bg-muted"
                >
                  Open login page
                </a>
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
        className="grid grid-cols-1 gap-4 lg:grid-cols-3"
      >
        <div className="space-y-4 lg:col-span-2">
          <Panel>
            <SectionTitle icon={<Stethoscope className="size-4 text-primary" />} title="Identity" detail="Name and credentials" />
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="label sm:col-span-2">
                Full name *
                <input
                  className="field"
                  placeholder="Dr. Rajesh Mehta"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  required
                />
              </label>
              <label className="label sm:col-span-2">
                Doctor email *
                <input
                  className="field"
                  type="email"
                  autoComplete="email"
                  placeholder="doctor@clinic.com"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                />
                <span className="mt-1 block text-xs font-normal text-muted-foreground">Their login password is emailed here. This is not the clinic email.</span>
              </label>
              <label className="label">
                Specialty
                <select
                  className="field bg-card"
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
                </select>
              </label>
              {specialty === "Other" ? (
                <label className="label">
                  Custom specialty
                  <input
                    className="field"
                    value={customSpecialty}
                    onChange={(event) => setCustomSpecialty(event.target.value)}
                    required
                  />
                </label>
              ) : null}
              <label className="label">
                Qualification
                <select
                  className="field bg-card"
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
                </select>
              </label>
              {qualification === "Other" ? (
                <label className="label">
                  Custom qualification
                  <input
                    className="field"
                    value={customQualification}
                    onChange={(event) => setCustomQualification(event.target.value)}
                  />
                </label>
              ) : null}
              <label className="label">
                Registration no.
                <input
                  className="field font-mono uppercase"
                  placeholder="MCI-2015-88492"
                  value={registrationNumber}
                  onChange={(event) => setRegistrationNumber(event.target.value)}
                />
              </label>
              <label className="label">
                Experience (years)
                <input
                  className="field"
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
            <SectionTitle icon={<Clock className="size-4 text-primary" />} title="OPD and fees" detail="Room, duration, and charges" />
            <div className="mt-4">
              <p className="text-xs font-medium text-muted-foreground">
                Consult time · <span className="text-foreground">{avgMinutes} min</span>
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {consultTimes.map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => setAvgMinutes(mins)}
                    className={cn(
                      "rounded-lg border px-2.5 py-1.5 text-xs font-medium",
                      avgMinutes === mins
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-muted text-foreground hover:bg-muted/80",
                    )}
                  >
                    {mins} min
                  </button>
                ))}
              </div>
            </div>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="label">
                Room
                <input className="field" placeholder="OPD-104" value={roomNumber} onChange={(event) => setRoomNumber(event.target.value)} />
              </label>
              <label className="label">
                Consult fee ({currencySymbol})
                <input
                  className="field font-mono"
                  type="number"
                  min={0}
                  value={consultationFee}
                  onChange={(event) => setConsultationFee(event.target.value)}
                />
              </label>
              <label className="label">
                Follow-up ({currencySymbol})
                <input
                  className="field font-mono"
                  type="number"
                  min={0}
                  value={followUpFee}
                  onChange={(event) => setFollowUpFee(event.target.value)}
                />
              </label>
            </div>
          </Panel>

          <Panel>
            <SectionTitle icon={<Calendar className="size-4 text-primary" />} title="Weekly hours" detail="Includes Sunday — tap a day to turn it off" />
            <div className="mt-4 flex flex-wrap gap-2">
              {weekdays.map(({ day, label }) => {
                const selected = selectedDays.includes(day);
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() =>
                      setSelectedDays(
                        selected ? selectedDays.filter((item) => item !== day) : [...selectedDays, day].sort((a, b) => a - b),
                      )
                    }
                    className={cn(
                      "grid size-10 place-items-center rounded-lg border text-xs font-semibold",
                      selected
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-muted text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="label">
                Start
                <input type="time" className="field" value={startTime} onChange={(event) => setStartTime(event.target.value)} />
              </label>
              <label className="label">
                End
                <input type="time" className="field" value={endTime} onChange={(event) => setEndTime(event.target.value)} />
              </label>
              <label className="label">
                Max tokens / day
                <input
                  type="number"
                  min={5}
                  max={200}
                  className="field font-mono"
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
                <label className="label mt-4">
                  Mobile
                  <input
                    className="field font-mono"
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
            <label className="label">
              Bio
              <textarea
                className="field min-h-24 resize-none"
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
          {!name.trim() && !isLimitReached ? (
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
