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
import { Page } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Loader2,
  MessageCircle,
  Save,
  Sparkles,
  Stethoscope,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { PasswordAccountForm } from "@/features/auth/password-account-form";
import { Card } from "@/features/dashboard/clinic-overview";
import type { ReactNode } from "react";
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

  const sections = [
    { id: "profile", label: "Profile" },
    { id: "fees", label: "Visits & fees" },
    { id: "hours", label: "Weekly hours" },
    { id: "leave", label: "Leave" },
    { id: "whatsapp", label: "WhatsApp" },
    { id: "about", label: "About" },
    ...(isOwnDoctorProfile && session.data?.email ? [{ id: "password", label: "Password" }] : []),
  ];
  const saveButton = (
    <Button type="button" onClick={() => update.mutate()} disabled={update.isPending} className="h-10 gap-1.5 rounded-xl px-4 text-[13px] font-semibold shadow-brand">
      {update.isPending ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
      {update.isPending ? "Saving…" : "Save changes"}
    </Button>
  );

  return (
    <Page className="pb-24 sm:pb-2">
      {/* Who this is, at a glance, with the actions */}
      <Card className="flex flex-col gap-5 lg:flex-row lg:items-center">
        <div className="flex min-w-0 flex-1 items-center gap-4">
          <label className="group relative size-20 shrink-0 cursor-pointer overflow-hidden rounded-2xl bg-muted ring-1 ring-border sm:size-24" title={photoUrl ? "Change photo" : "Add photo"}>
            {photoUrl ? (
              <img src={photoUrl} alt={name || "Doctor"} className="size-full object-cover" />
            ) : (
              <span className="grid size-full place-items-center text-2xl font-semibold text-foreground/60">{(name || "D").replace(/^dr\.?\s*/i, "").slice(0, 1).toUpperCase()}</span>
            )}
            <span className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1 bg-foreground/60 py-1 text-[11px] font-medium text-background opacity-0 transition-opacity group-hover:opacity-100">
              <Camera className="size-3" />
              {photoUrl ? "Change" : "Add"}
            </span>
            {uploadingPhoto ? (
              <span className="absolute inset-0 grid place-items-center bg-background/70">
                <Loader2 className="size-5 animate-spin text-primary" />
              </span>
            ) : null}
            <input type="file" accept="image/*" className="hidden" onChange={handlePhotoUpload} disabled={uploadingPhoto} />
          </label>
          <div className="min-w-0">
            <p className="truncate text-[22px] font-semibold tracking-[-0.03em]">{name || doctor.name}</p>
            <p className="truncate text-[13.5px] text-muted-foreground">
              {[specialty === "Other" ? customSpecialty : specialty, qualification === "Other" ? customQualification : qualification, registrationNumber ? `Reg. ${registrationNumber}` : null].filter(Boolean).join(" · ")}
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5 text-[12px]">
              {roomNumber ? <span className="rounded-full bg-muted px-2.5 py-0.5">Room {roomNumber}</span> : null}
              {consultationFee ? <span className="rounded-full bg-muted px-2.5 py-0.5">Fee {currencySymbol}{consultationFee}</span> : null}
              {followUpFee ? <span className="rounded-full bg-muted px-2.5 py-0.5">Follow-up {currencySymbol}{followUpFee}</span> : null}
              <span className="rounded-full bg-muted px-2.5 py-0.5">{avgMinutes} min a visit</span>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            role="switch"
            aria-checked={isActive}
            onClick={() => setIsActive(!isActive)}
            className={cn("inline-flex h-10 items-center gap-2 rounded-xl px-3 text-[13px] font-medium ring-1", isActive ? "bg-success/8 text-success ring-success/30" : "text-muted-foreground ring-border")}
          >
            <span className={cn("relative h-5 w-9 rounded-full transition-colors", isActive ? "bg-success" : "bg-muted-foreground/30")}>
              <span className={cn("absolute top-0.5 size-4 rounded-full bg-white shadow transition-[left]", isActive ? "left-[18px]" : "left-0.5")} />
            </span>
            {isActive ? "Active on roster" : "Inactive"}
          </button>
          {isOwner ? (
            <Button
              variant="ghost"
              type="button"
              className="h-10 gap-1.5 rounded-xl px-3 text-[13px] text-destructive hover:bg-destructive/10"
              onClick={() => {
                setDeleteError("");
                setConfirmDelete(true);
              }}
            >
              <Trash2 className="size-4" />
              Delete
            </Button>
          ) : null}
          <span className="hidden sm:inline-flex">{saveButton}</span>
        </div>
      </Card>

      {savedToast ? (
        <p className="flex items-center gap-1.5 rounded-xl bg-success/10 px-3 py-2 text-[13px] font-medium text-success">
          <CheckCircle2 className="size-4" />
          Changes saved.
        </p>
      ) : null}
      {error ? (
        <p className="flex items-center gap-2 rounded-xl bg-destructive/10 px-3 py-2 text-[13px] text-destructive">
          <AlertCircle className="size-4 shrink-0" />
          {error}
        </p>
      ) : null}
      {leaveNotice ? (
        <p className="flex items-center gap-2 rounded-xl bg-warning/10 px-3 py-2 text-[13px] font-medium text-warning">
          <MessageCircle className="size-4 shrink-0" />
          {leaveNotice}
        </p>
      ) : null}

      {/* Jump to a part of the profile */}
      <nav aria-label="Profile sections" className="sticky top-0 z-10 -mx-2 flex gap-1 overflow-x-auto bg-background/90 px-2 py-1.5 backdrop-blur [scrollbar-width:none]">
        {sections.map((section) => (
          <a key={section.id} href={`#doc-${section.id}`} className="shrink-0 rounded-lg px-3 py-1.5 text-[13px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground">
            {section.label}
          </a>
        ))}
      </nav>

      <div className="grid grid-cols-1 items-start gap-4 sm:gap-5 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="flex min-w-0 flex-col gap-4 sm:gap-5">
          <Section id="profile" title="Profile" hint="Name, speciality and registration, as printed on the prescription">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <DoctorNameFields value={name} onChange={setName} />
              <div>
                <label className={labelClass}>
                  Speciality
                  <Select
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
                    <option value="Other">Other</option>
                  </Select>
                </label>
                {specialty === "Other" ? <Input className="mt-2" placeholder="Type the speciality" value={customSpecialty} onChange={(e) => setCustomSpecialty(e.target.value)} required /> : null}
              </div>
              <div>
                <label className={labelClass}>
                  Qualification
                  <Select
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
                    <option value="Other">Other</option>
                  </Select>
                </label>
                {qualification === "Other" ? <Input className="mt-2" placeholder="e.g. MBBS, DCH" value={customQualification} onChange={(e) => setCustomQualification(e.target.value)} /> : null}
              </div>
              <label className={labelClass}>
                Registration number
                <Input className="uppercase" placeholder="e.g. G-45213" value={registrationNumber} onChange={(e) => setRegistrationNumber(e.target.value)} />
              </label>
              <label className={labelClass}>
                Years of experience
                <Input type="number" min={0} max={60} placeholder="e.g. 12" value={experienceYears} onChange={(e) => setExperienceYears(e.target.value)} />
              </label>
            </div>
          </Section>

          <Section id="fees" title="Visits and fees" hint="The visit length sets booking times and the wait shown to patients">
            <p className="text-[13px] font-medium text-foreground/80">Time for one visit</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {consultTimes.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setAvgMinutes(t)}
                  aria-pressed={avgMinutes === t}
                  className={cn("rounded-xl px-3.5 py-2 text-[13px] font-medium ring-1 transition-colors", avgMinutes === t ? "bg-primary text-primary-foreground ring-primary" : "ring-border hover:bg-muted")}
                >
                  {t} min
                </button>
              ))}
            </div>
            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
              <label className={labelClass}>
                Room or cabin
                <Input placeholder="e.g. Cabin 2" value={roomNumber} onChange={(e) => setRoomNumber(e.target.value)} />
              </label>
              <label className={labelClass}>
                First visit fee ({currencySymbol})
                <Input type="number" min={0} step={50} placeholder="500" value={consultationFee} onChange={(e) => setConsultationFee(e.target.value)} />
              </label>
              <label className={labelClass}>
                Follow-up fee ({currencySymbol})
                <Input type="number" min={0} step={50} placeholder="300" value={followUpFee} onChange={(e) => setFollowUpFee(e.target.value)} />
              </label>
              {allowReportsCsv && isOwner ? (
                <label className={cn(labelClass, "sm:col-span-3")}>
                  Doctor&apos;s share of fees (%)
                  <Input
                    className="sm:max-w-48"
                    type="number"
                    min={0}
                    max={100}
                    step={1}
                    placeholder="e.g. 60"
                    value={payoutSharePercent}
                    onChange={(e) => setPayoutSharePercent(e.target.value.replace(/[^\d.]/g, "").slice(0, 5))}
                  />
                  <span className="text-[12px] font-normal text-muted-foreground">Used in Billing to show what the doctor gets and what the clinic keeps. Only the owner can change it.</span>
                </label>
              ) : null}
            </div>
          </Section>

          <Section id="hours" title="Weekly hours" hint="When this doctor sees patients each week, inside the clinic's hours">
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
          </Section>

          <Section id="leave" title="Leave" hint={isOwnDoctorProfile ? "Days you are away while the clinic is open" : "Days this doctor is away while the clinic is open"}>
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
          </Section>
        </div>

        <div className="flex min-w-0 flex-col gap-4 sm:gap-5">
          <Section id="whatsapp" title="WhatsApp" hint={allowDedicatedWhatsApp ? "Where this doctor's booking messages come from" : "Shared ClinicTurn line on Starter"}>
            {allowDedicatedWhatsApp ? (
              <label className={labelClass}>
                Doctor&apos;s WhatsApp number
                <Input placeholder="+91 98000 00010" value={whatsappPhone} onChange={(e) => setWhatsappPhone(e.target.value)} />
                <span className="text-[12px] font-normal text-muted-foreground">Leave empty to use the clinic number ({clinic?.phone || "clinic WhatsApp"}).</span>
              </label>
            ) : (
              <p className="text-[13px] text-muted-foreground">Starter uses the shared ClinicTurn WhatsApp number. A number per doctor is on Pro and Enterprise.</p>
            )}
            <div className="mt-4 rounded-xl bg-muted/60 p-3">
              <p className="flex items-center gap-1 text-[12px] font-medium text-muted-foreground">
                <Sparkles className="size-3.5 text-primary" />
                Patients book this doctor by sending
              </p>
              <p className="mt-1 font-mono text-[13px] break-all select-all">
                BOOK {clinicSlug} {name || "doctor"}
              </p>
            </div>
          </Section>

          <Section id="about" title="About" hint="A short note patients may see">
            <textarea
              className={cn(textareaClass, "min-h-[120px] resize-none leading-relaxed")}
              placeholder="Experience, special procedures, earlier hospitals, how they consult."
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              maxLength={800}
            />
            <p className="mt-1 text-right text-[11px] text-muted-foreground tabular-nums">{bio.length}/800</p>
          </Section>

          {isOwnDoctorProfile && session.data?.email ? (
            <Section id="password" title="Password" hint="Changing it signs out your other devices">
              <PasswordAccountForm email={session.data.email} compact />
            </Section>
          ) : null}
        </div>
      </div>

      {/* Phone: Save always in reach */}
      <div className="fixed inset-x-0 bottom-[calc(64px+env(safe-area-inset-bottom))] z-20 border-t border-border/70 bg-card/95 px-3 py-2.5 backdrop-blur sm:hidden">
        <div className="[&>button]:w-full">{saveButton}</div>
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

function Section({ id, title, hint, children }: { id: string; title: string; hint?: string; children: ReactNode }) {
  return (
    <section id={`doc-${id}`} className="scroll-mt-16 rounded-[20px] bg-card p-5 ring-1 ring-border/60 sm:p-6">
      <h2 className="text-[17px] font-semibold tracking-[-0.02em]">{title}</h2>
      {hint ? <p className="mt-0.5 text-[13px] text-muted-foreground">{hint}</p> : null}
      <div className="mt-5">{children}</div>
    </section>
  );
}
