"use client";

import { Input, labelClass, textareaClass } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { sessionQuery } from "@/api/auth/auth.api";
import { ApiError } from "@/api/client";
import { invalidateDoctorRosterQueries } from "@/api/desk/invalidate";
import {
  deleteDoctor,
  doctorsQuery,
  updateDoctor,
  uploadDoctorPhoto,
} from "@/api/doctors/doctors.api";
import { getClinicToday } from "@/lib/dates";
import { Page, Panel } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  Camera,
  CheckCircle2,
  Clock,
  Image as ImageIcon,
  KeyRound,
  Loader2,
  MessageCircle,
  Save,
  Sparkles,
  Stethoscope,
  Trash2,
  Upload,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { PasswordAccountForm } from "@/features/auth/password-account-form";
import { DoctorNameFields, doctorFirstName } from "./doctor-name-fields";
import { DoctorLeavesEditor } from "./doctor-leaves-editor";
import { WeeklyScheduleEditor } from "./weekly-schedule-editor";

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

export function EditDoctorScreen({ doctorId }: { doctorId: string }) {
  const router = useRouter();
  const session = useQuery(sessionQuery);
  const doctors = useQuery(doctorsQuery);
  const queryClient = useQueryClient();

  const clinic = session.data?.clinic;
  const clinicSlug = clinic?.slug || "clinic";
  const currencySymbol = "₹";
  const allowDedicatedWhatsApp = clinic?.allowDedicatedWhatsApp === true;
  const allowReportsCsv = clinic?.allowReportsCsv === true;
  const isOwner = session.data?.role === "owner";
  const isOwnDoctorProfile =
    session.data?.role === "doctor" && session.data.doctorId === doctorId;
  const backHref = isOwner ? "/app/doctors" : "/app/doctor";

  const doctor = (doctors.data ?? []).find((d) => d.id === doctorId);

  useEffect(() => {
    if (!session.data) return;
    if (session.data.role === "doctor" && session.data.doctorId !== doctorId) {
      router.replace(session.data.doctorId ? `/app/doctors/${session.data.doctorId}/edit` : "/app/doctor");
    }
  }, [session.data, doctorId, router]);

  // Form Fields
  const [name, setName] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [specialty, setSpecialty] = useState("General Physician / Internal Medicine");
  const [customSpecialty, setCustomSpecialty] = useState("");
  const [avgMinutes, setAvgMinutes] = useState(8);
  const [isActive, setIsActive] = useState(true);
  const [whatsappPhone, setWhatsappPhone] = useState("");
  const [qualification, setQualification] = useState("MBBS");
  const [customQualification, setCustomQualification] = useState("");
  const [experienceYears, setExperienceYears] = useState("");
  const [registrationNumber, setRegistrationNumber] = useState("");
  const [consultationFee, setConsultationFee] = useState("");
  const [followUpFee, setFollowUpFee] = useState("");
  const [payoutSharePercent, setPayoutSharePercent] = useState("");
  const [roomNumber, setRoomNumber] = useState("");
  const [bio, setBio] = useState("");
  const [photoUrl, setPhotoUrl] = useState("");
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [error, setError] = useState("");
  const [leaveNotice, setLeaveNotice] = useState("");
  const [savedToast, setSavedToast] = useState(false);

  // Populate state once doctor is loaded
  useEffect(() => {
    if (!doctor) return;
    setName(doctor.name);
    if (specialties.includes(doctor.specialty ?? "")) {
      setSpecialty(doctor.specialty ?? "General Physician / Internal Medicine");
      setCustomSpecialty("");
    } else if (doctor.specialty) {
      setSpecialty("Other");
      setCustomSpecialty(doctor.specialty);
    }
    if (qualifications.includes(doctor.qualification ?? "")) {
      setQualification(doctor.qualification ?? "MBBS");
      setCustomQualification("");
    } else if (doctor.qualification) {
      setQualification("Other");
      setCustomQualification(doctor.qualification);
    }
    setAvgMinutes(doctor.avgConsultMinutes);
    setIsActive(doctor.isActive);
    setWhatsappPhone(doctor.whatsappPhone ?? "");
    setExperienceYears(
      doctor.experienceYears !== undefined && doctor.experienceYears !== null ? String(doctor.experienceYears) : ""
    );
    setRegistrationNumber(doctor.registrationNumber ?? "");
    setConsultationFee(
      doctor.consultationFee !== undefined && doctor.consultationFee !== null ? String(doctor.consultationFee) : ""
    );
    setFollowUpFee(
      doctor.followUpFee !== undefined && doctor.followUpFee !== null ? String(doctor.followUpFee) : ""
    );
    setPayoutSharePercent(
      doctor.payoutSharePercent !== undefined && doctor.payoutSharePercent !== null
        ? String(doctor.payoutSharePercent)
        : "",
    );
    setRoomNumber(doctor.roomNumber ?? "");
    setBio(doctor.bio ?? "");
    setPhotoUrl(doctor.photoUrl ?? "");
  }, [doctor]);

  const handlePhotoUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    setError("");
    const reader = new FileReader();
    reader.onload = async (ev) => {
      const data = ev.target?.result as string;
      try {
        const result = await uploadDoctorPhoto(doctorId, data, file.type);
        setPhotoUrl(result.url);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not upload the photo");
      } finally {
        setUploadingPhoto(false);
      }
    };
    reader.onerror = () => {
      setError("Failed to process photo");
      setUploadingPhoto(false);
    };
    reader.readAsDataURL(file);
  };

  const update = useMutation({
    mutationFn: () => {
      if (!doctorFirstName(name)) throw new Error("Enter the doctor's first name.");
      const effectiveSpecialty = customSpecialty.trim() || specialty;
      const effectiveQual = customQualification.trim() || qualification;

      return updateDoctor(doctorId, {
        name: name.trim(),
        specialty: effectiveSpecialty || null,
        avgConsultMinutes: avgMinutes,
        isActive,
        whatsappPhone: allowDedicatedWhatsApp ? whatsappPhone.trim() || null : null,
        qualification: effectiveQual.trim() || null,
        experienceYears: experienceYears ? Number(experienceYears) : null,
        registrationNumber: registrationNumber.trim() || null,
        consultationFee: consultationFee ? Number(consultationFee) : null,
        followUpFee: followUpFee ? Number(followUpFee) : null,
        payoutSharePercent:
          allowReportsCsv && isOwner
            ? payoutSharePercent.trim() === ""
              ? null
              : Math.min(100, Math.max(0, Number(payoutSharePercent)))
            : undefined,
        roomNumber: roomNumber.trim() || null,
        bio: bio.trim() || null,
        photoUrl: photoUrl.trim() || null,
      });
    },
    onSuccess: async () => {
      setError("");
      setSavedToast(true);
      setTimeout(() => setSavedToast(false), 3000);
      await invalidateDoctorRosterQueries(queryClient);
    },
    onError: (reason) => setError(reason instanceof ApiError ? reason.message : "Could not update the doctor profile"),
  });

  const removeDoctorMutation = useMutation({
    mutationFn: () => deleteDoctor(doctorId),
    onSuccess: async () => {
      await invalidateDoctorRosterQueries(queryClient);
      router.push("/app/doctors");
    },
    onError: (err) => setDeleteError(err instanceof ApiError ? err.message : "Could not delete the doctor"),
  });

  if (doctors.isPending) {
    return (
      <Page>
        <div className="flex flex-col gap-3 pb-1 pt-0.5 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-2">
            <Skeleton className="h-7 w-44" />
            <Skeleton className="h-3.5 w-64 max-w-full" />
          </div>
          <div className="flex gap-2">
            <Skeleton className="h-10 w-28" />
            <Skeleton className="h-10 w-24" />
          </div>
        </div>
        <div className="mt-2 grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="space-y-4 lg:col-span-2">
            <div className="space-y-3 rounded-2xl border border-border bg-card p-4 sm:p-5">
              <Skeleton className="h-5 w-36" />
              <Skeleton className="h-11 w-full" />
              <Skeleton className="h-11 w-full" />
              <Skeleton className="h-24 w-full rounded-2xl" />
            </div>
            <div className="space-y-3 rounded-2xl border border-border bg-card p-4 sm:p-5">
              <Skeleton className="h-5 w-40" />
              <Skeleton className="h-40 w-full rounded-2xl" />
            </div>
          </div>
          <div className="space-y-3 rounded-2xl border border-border bg-card p-4 sm:p-5">
            <Skeleton className="h-5 w-28" />
            <Skeleton className="h-32 w-full rounded-2xl" />
            <Skeleton className="h-24 w-full rounded-2xl" />
          </div>
        </div>
      </Page>
    );
  }

  if (!doctor) {
    return (
      <Page>
        <div className="flex flex-col items-center justify-center p-12 text-center rounded-3xl border border-dashed border-border/80 bg-muted/20">
          <Stethoscope className="size-10 text-muted-foreground mb-3" />
          <h2 className="font-display text-lg font-bold text-foreground">Practitioner Not Found</h2>
          <p className="text-xs text-muted-foreground mt-1 max-w-sm">
            This practitioner profile does not exist or has been removed from this clinic roster.
          </p>
          <Link href={backHref} className="mt-4">
            <Button size="sm" className="rounded-xl text-xs font-semibold">
              {isOwner ? "Return to Doctor Roster" : "Back to doctor desk"}
            </Button>
          </Link>
        </div>
      </Page>
    );
  }

  return (
    <Page>
      {/* Top Navigation Bar with Back Button */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 pb-3">
        <div className="flex items-center gap-3">
          <Link href={backHref}>
            <Button
              variant="outline"
              size="sm"
              className="h-8 gap-1.5 rounded-xl px-2.5 text-xs font-semibold cursor-pointer"
            >
              <ArrowLeft className="size-3.5" />
              <span>{isOwner ? "Back to Roster" : "Back to desk"}</span>
            </Button>
          </Link>
          <div className="h-4 w-px bg-border/80" />
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-muted-foreground">{isOwner ? "Doctor Roster" : "My profile"}</span>
            <span className="text-muted-foreground/60">/</span>
            <span className="font-semibold text-xs text-foreground">Edit {doctor.name}</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {savedToast && (
            <span className="inline-flex items-center gap-1 text-xs font-bold text-success bg-success/10 border border-success/20 px-2.5 py-1 rounded-xl">
              <CheckCircle2 className="size-3.5" />
              <span>Changes Saved!</span>
            </span>
          )}
          {isOwner ? (
            <Button
              variant="outline"
              size="sm"
              type="button"
              className="h-8 gap-1.5 rounded-xl border-destructive/30 px-2.5 text-xs font-semibold text-destructive hover:bg-destructive/10"
              onClick={() => {
                setDeleteError("");
                setConfirmDelete(true);
              }}
            >
              <Trash2 className="size-3.5" />
              Delete
            </Button>
          ) : null}
          <Link href={backHref}>
            <Button variant="ghost" size="sm" className="h-8 text-xs font-semibold">
              Done
            </Button>
          </Link>
          <Button
            size="sm"
            onClick={() => update.mutate()}
            disabled={update.isPending}
            className="h-8 gap-1.5 rounded-xl px-4 text-xs font-semibold bg-primary text-primary-foreground hover:bg-primary/90 shadow-brand cursor-pointer"
          >
            {update.isPending ? (
              <>
                <Loader2 className="size-3.5 animate-spin" />
                <span>Saving Profile…</span>
              </>
            ) : (
              <>
                <Save className="size-3.5" />
                <span>Save Changes</span>
              </>
            )}
          </Button>
        </div>
      </div>

      {/* Error alert banner */}
      {error && (
        <div className="rounded-2xl border border-destructive/30 bg-destructive/10 p-3.5 text-destructive flex items-center gap-2 text-xs">
          <AlertCircle className="size-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {leaveNotice ? (
        <div className="rounded-2xl border border-warning/30 bg-warning/10 p-3.5 text-warning flex items-center gap-2 text-xs">
          <MessageCircle className="size-4 shrink-0 text-warning" />
          <span className="font-medium">{leaveNotice}</span>
        </div>
      ) : null}

      {/* Main 2-Column Responsive Layout. Not a <form>: the login password card below is its own form,
          and forms cannot nest. Save lives in the header. */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Left Column (2 Cols): Credentials, Specialty, Tariff & Schedule */}
        <div className="space-y-6 lg:col-span-2">
          {/* Section 1: Professional Identity */}
          <Panel className="p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-border/60 pb-3">
              <div className="flex items-center gap-2">
                <Stethoscope className="size-4 text-primary" />
                <div>
                  <h2 className="font-display text-sm font-bold text-foreground">Practitioner Identity & Credentials</h2>
                  <p className="text-[11px] text-muted-foreground">Official medical degree, registration, and department</p>
                </div>
              </div>

              {/* Roster Active Status Toggle */}
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <span className="text-xs font-semibold text-foreground">Roster Active:</span>
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="size-4 rounded accent-primary cursor-pointer"
                />
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-[11px] font-bold border",
                    isActive
                      ? "bg-success/10 text-success border-success/20"
                      : "bg-muted text-muted-foreground border-border",
                  )}
                >
                  {isActive ? "On Duty" : "Inactive"}
                </span>
              </label>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <DoctorNameFields value={name} onChange={setName} />

              <div>
                <label className={labelClass}>
                  Specialty / Department *
                  <Select
                    className="text-xs bg-card"
                    value={specialty}
                    onChange={(e) => {
                      setSpecialty(e.target.value);
                      if (e.target.value !== "Other") setCustomSpecialty("");
                    }}
                  >
                    {specialties.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                    <option value="Other">Other / Custom Specialty</option>
                  </Select>
                </label>
                {specialty === "Other" && (
                  <Input
                    className="mt-2 text-xs"
                    placeholder="Type custom specialty name"
                    value={customSpecialty}
                    onChange={(e) => setCustomSpecialty(e.target.value)}
                    required
                  />
                )}
              </div>

              <div>
                <label className={labelClass}>
                  Medical Qualifications
                  <Select
                    className="text-xs bg-card"
                    value={qualification}
                    onChange={(e) => {
                      setQualification(e.target.value);
                      if (e.target.value !== "Other") setCustomQualification("");
                    }}
                  >
                    {qualifications.map((q) => (
                      <option key={q} value={q}>
                        {q}
                      </option>
                    ))}
                    <option value="Other">Other Qualifications</option>
                  </Select>
                </label>
                {qualification === "Other" && (
                  <Input
                    className="mt-2 text-xs"
                    placeholder="e.g. MBBS, DCH (London)"
                    value={customQualification}
                    onChange={(e) => setCustomQualification(e.target.value)}
                  />
                )}
              </div>

              <div>
                <label className={labelClass}>
                  Registration Number (MCI / State Council)
                  <Input
                    className="text-xs font-mono uppercase"
                    placeholder="e.g. MCI-2015-88492"
                    value={registrationNumber}
                    onChange={(e) => setRegistrationNumber(e.target.value)}
                  />
                </label>
              </div>

              <div>
                <label className={labelClass}>
                  Years of Clinical Experience
                  <Input
                    className="text-xs"
                    type="number"
                    min={0}
                    max={60}
                    placeholder="e.g. 12"
                    value={experienceYears}
                    onChange={(e) => setExperienceYears(e.target.value)}
                  />
                </label>
              </div>
            </div>
          </Panel>

          {/* Section 2: Clinical Consultation Desk & Fees */}
          <Panel className="p-5 space-y-4">
            <div className="flex items-center gap-2 border-b border-border/60 pb-3">
              <Clock className="size-4 text-primary" />
              <div>
                <h2 className="font-display text-sm font-bold text-foreground">Appointment slot & fees</h2>
                <p className="text-[11px] text-muted-foreground">
                  Slot length drives booking times and queue wait estimates
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-border/70 bg-muted/15 p-3.5">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-semibold text-foreground">
                  Appointment slot duration:{" "}
                  <span className="font-bold text-primary">{avgMinutes} minutes</span>
                </label>
                <span className="text-[11px] text-muted-foreground">One visit = one slot</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {consultTimes.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setAvgMinutes(t)}
                    className={cn(
                      "rounded-lg border px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer",
                      avgMinutes === t
                        ? "border-primary bg-primary text-primary-foreground shadow-2xs"
                        : "border-border/80 bg-background text-foreground hover:bg-muted",
                    )}
                  >
                    {t} min
                  </button>
                ))}
              </div>
              <p className="mt-2 text-[11px] text-muted-foreground">
                Book Appointment only offers start times that fit this length inside the doctor&apos;s weekly hours.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 pt-2">
              <div>
                <label className={labelClass}>
                  Cabin / Room Number
                  <Input
                    className="text-xs font-medium"
                    placeholder="e.g. OPD-104 / Cabin 2"
                    value={roomNumber}
                    onChange={(e) => setRoomNumber(e.target.value)}
                  />
                </label>
              </div>

              <div>
                <label className={labelClass}>
                  First Consultation Fee ({currencySymbol})
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-muted-foreground">{currencySymbol}</span>
                    <Input
                      className="pl-8 text-xs font-mono font-medium"
                      type="number"
                      min={0}
                      step={50}
                      placeholder={"e.g. 500"}
                      value={consultationFee}
                      onChange={(e) => setConsultationFee(e.target.value)}
                    />
                  </div>
                </label>
              </div>

              <div>
                <label className={labelClass}>
                  Follow-up Visit Fee ({currencySymbol})
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-muted-foreground">{currencySymbol}</span>
                    <Input
                      className="pl-8 text-xs font-mono font-medium"
                      type="number"
                      min={0}
                      step={50}
                      placeholder={"e.g. 300"}
                      value={followUpFee}
                      onChange={(e) => setFollowUpFee(e.target.value)}
                    />
                  </div>
                </label>
              </div>

              {allowReportsCsv && isOwner ? (
                <div className="sm:col-span-2">
                  <label className={labelClass}>
                    Payout share (%)
                    <Input
                      className="text-xs font-mono font-medium"
                      type="number"
                      min={0}
                      max={100}
                      step={1}
                      placeholder="e.g. 60"
                      value={payoutSharePercent}
                      onChange={(e) => setPayoutSharePercent(e.target.value.replace(/[^\d.]/g, "").slice(0, 5))}
                    />
                  </label>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    {doctor?.labCounter
                      ? "Enterprise: this counter’s share of collected lab fees for the payout ledger on Reports. Only the owner can change this."
                      : "Enterprise: doctor’s share of collected fees for the payout ledger on Reports. Only the owner can change this."}
                  </p>
                </div>
              ) : null}
            </div>
          </Panel>

          {/* Section 3: Weekly OPD hours */}
          <Panel className="space-y-4 p-5">
            <div className="flex items-center gap-2 border-b border-border/60 pb-3">
              <Clock className="size-4 text-primary" />
              <div>
                <h2 className="font-display text-sm font-bold text-foreground">Weekly OPD hours</h2>
                <p className="text-[11px] text-muted-foreground">
                  Recurring week: half-day, full day, or Off even if the clinic is open
                </p>
              </div>
            </div>
            <WeeklyScheduleEditor
              key={`${doctor.id}-hours`}
              doctorId={doctor.id}
              schedules={doctor.schedules}
              clinicOpenTime={session.data?.clinic?.clinicOpenTime || "09:00"}
              clinicCloseTime={session.data?.clinic?.clinicCloseTime || "21:00"}
              clinicWeeklyHours={session.data?.clinic?.clinicWeeklyHours}
              onSaved={async () => {
                await invalidateDoctorRosterQueries(queryClient);
              }}
            />
          </Panel>

          {/* Section 4: One-off leave (owner + this doctor) */}
          <Panel className="space-y-4 p-5">
            <div className="flex items-center gap-2 border-b border-border/60 pb-3">
              <Calendar className="size-4 text-destructive" />
              <div>
                <h2 className="font-display text-sm font-bold text-foreground">Leave dates</h2>
                <p className="text-[11px] text-muted-foreground">
                  {isOwnDoctorProfile
                    ? "Mark your leave when the clinic is open but you are away"
                    : "One-off leave when the clinic is open but this doctor is away"}
                </p>
              </div>
            </div>
            <DoctorLeavesEditor
              key={`${doctor.id}-leaves`}
              doctorId={doctor.id}
              leaves={doctor.leaves}
              todayIso={getClinicToday(session.data?.clinic?.timezone || "Asia/Kolkata")}
              clinicOpenTime={session.data?.clinic?.clinicOpenTime || "09:00"}
              clinicCloseTime={session.data?.clinic?.clinicCloseTime || "21:00"}
              clinicWeeklyHours={session.data?.clinic?.clinicWeeklyHours}
              clinicHolidays={session.data?.clinic?.clinicHolidays}
              onChanged={async () => {
                setError("");
                await invalidateDoctorRosterQueries(queryClient);
              }}
              onNotified={(message) => {
                setError("");
                setLeaveNotice(message);
              }}
            />
          </Panel>
        </div>

        {/* Right Column (1 Col): Photo Upload, WhatsApp, Bio */}
        <div className="space-y-6">
          {/* Photo Upload Panel */}
          <Panel className="p-5 space-y-4">
            <div className="flex items-center gap-2 border-b border-border/60 pb-3">
              <Camera className="size-4 text-primary" />
              <div>
                <h3 className="font-display text-sm font-bold text-foreground">Practitioner Portrait</h3>
                <p className="text-[11px] text-muted-foreground">Displayed on digital TV display & patient ticket</p>
              </div>
            </div>

            <div className="flex flex-col items-center gap-4">
              <div className="relative group size-32 rounded-2xl overflow-hidden border-2 border-border/80 bg-muted/30 shadow-xs flex items-center justify-center">
                {photoUrl ? (
                  <img src={photoUrl} alt={name || "Practitioner Portrait"} className="size-full object-cover" />
                ) : (
                  <div className="flex flex-col items-center justify-center text-muted-foreground">
                    <ImageIcon className="size-9 stroke-[1.5]" />
                    <span className="text-[10px] mt-1 font-medium">No photo</span>
                  </div>
                )}
                {uploadingPhoto && (
                  <div className="absolute inset-0 bg-background/80 backdrop-blur-xs flex items-center justify-center">
                    <Loader2 className="size-6 animate-spin text-primary" />
                  </div>
                )}
              </div>

              <div className="w-full text-center">
                <label className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-muted transition-colors cursor-pointer shadow-xs">
                  <Upload className="size-3.5" />
                  <span>{photoUrl ? "Change Photo" : "Upload Photo"}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handlePhotoUpload}
                    disabled={uploadingPhoto}
                  />
                </label>
                <p className="text-[10px] text-muted-foreground mt-1.5">PNG, JPG or WebP up to 5MB</p>
              </div>
            </div>
          </Panel>

          {/* WhatsApp Direct Routing Panel */}
          <Panel className="p-5 space-y-4">
            <div className="flex items-center gap-2 border-b border-border/60 pb-3">
              <MessageCircle className="size-4 text-success" />
              <div>
                <h3 className="font-display text-sm font-bold text-foreground">WhatsApp Routing</h3>
                <p className="text-[11px] text-muted-foreground">
                  {allowDedicatedWhatsApp
                    ? "Direct booking link & consultation alerts"
                    : "Shared platform line on Starter · dedicated on Pro+"}
                </p>
              </div>
            </div>

            {allowDedicatedWhatsApp ? (
              <div>
                <label className={labelClass}>
                  Doctor WhatsApp Mobile Number
                  <Input
                    className="font-mono text-xs"
                    placeholder="e.g. +91 98000 00010"
                    value={whatsappPhone}
                    onChange={(e) => setWhatsappPhone(e.target.value)}
                  />
                </label>
                <p className="text-[11px] text-muted-foreground mt-1">
                  If left blank, messages route via primary clinic WhatsApp number ({clinic?.phone || "Clinic WhatsApp"}
                  ).
                </p>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                Starter routes this doctor through the shared platform WhatsApp number. Per-doctor lines unlock on Pro
                and Enterprise.
              </p>
            )}

            {/* Direct Booking Link Preview */}
            <div className="rounded-xl border border-success/20 bg-success/5 p-3 text-xs space-y-1">
              <div className="flex items-center gap-1 font-semibold text-success text-[11px]">
                <Sparkles className="size-3 text-success" />
                <span>Direct WhatsApp Booking Command</span>
              </div>
              <p className="font-mono text-[11px] text-foreground bg-background/80 p-1.5 rounded border border-border/60 break-all select-all">
                BOOK {clinicSlug} {name || "doctor"}
              </p>
            </div>
          </Panel>

          {/* Doctor Bio / Clinical Summary */}
          <Panel className="p-5 space-y-3">
            <label className={labelClass}>
              Professional Biography & Clinical Summary
              <textarea
                className={cn(textareaClass, "text-xs min-h-[100px] leading-relaxed resize-none")}
                placeholder="Brief summary of doctor's medical expertise, special procedures, previous hospital affiliations, and consultation approach."
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                maxLength={800}
              />
            </label>
            <div className="flex justify-between text-[10px] text-muted-foreground">
              <span>Max 800 characters</span>
              <span>{bio.length}/800</span>
            </div>
          </Panel>

          {isOwnDoctorProfile && session.data?.email ? (
            <Panel className="p-5 space-y-3">
              <div className="flex items-center gap-2 border-b border-border/60 pb-3">
                <KeyRound className="size-4 text-primary" />
                <div>
                  <h2 className="font-display text-sm font-bold text-foreground">Login password</h2>
                  <p className="text-[11px] text-muted-foreground">
                    Updating password signs out other devices. You can also email yourself a reset link.
                  </p>
                </div>
              </div>
              <PasswordAccountForm email={session.data.email} compact />
            </Panel>
          ) : null}
        </div>
      </div>

      <Modal
        open={confirmDelete}
        title="Delete doctor?"
        description="Past visits stay on record. This doctor and their login are removed from the active roster."
        onClose={() => {
          if (removeDoctorMutation.isPending) return;
          setConfirmDelete(false);
          setDeleteError("");
        }}
      >
        <div className="mt-2 flex flex-col gap-4">
          <div className="rounded-2xl border border-destructive/20 bg-destructive/10 p-3.5 text-xs text-destructive">
            <p className="font-semibold">Remove {doctor.name} from roster</p>
            <p className="mt-1 opacity-90">Finish or cancel any open visits for this doctor first.</p>
          </div>
          {deleteError ? <p className="text-xs text-destructive">{deleteError}</p> : null}
          <div className="flex flex-col gap-2.5 border-t border-border/50 pt-3 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="ghost"
              disabled={removeDoctorMutation.isPending}
              onClick={() => {
                setConfirmDelete(false);
                setDeleteError("");
              }}
            >
              Keep doctor
            </Button>
            <Button
              type="button"
              className="bg-destructive font-semibold text-destructive-foreground hover:bg-destructive/90"
              disabled={removeDoctorMutation.isPending}
              onClick={() => removeDoctorMutation.mutate()}
            >
              {removeDoctorMutation.isPending ? "Removing…" : "Delete doctor"}
            </Button>
          </div>
        </div>
      </Modal>
    </Page>
  );
}
