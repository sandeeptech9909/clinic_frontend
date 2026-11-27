"use client";

import { emptyClass } from "@/components/ui/panel-kit";
import { Input, actionClass, labelClass } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { sessionQuery } from "@/api/auth/auth.api";
import { ApiError } from "@/api/client";
import { invalidateDoctorRosterQueries } from "@/api/desk/invalidate";
import {
  createDoctor,
  deleteDoctor,
  deleteLeave,
  doctorsQuery,
  updateDoctor,
  uploadDoctorPhoto,
  type Doctor,
} from "@/api/doctors/doctors.api";
import { getClinicToday } from "@/lib/dates";
import { ErrorText, Page, Panel } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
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
  Crown,
  Edit,
  ExternalLink,
  HelpCircle,
  Loader2,
  MessageCircle,
  Shield,
  Stethoscope,
  Trash2,
  Upload,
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

const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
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
  const [openAdd, setOpenAdd] = useState(false);
  const [editingDoctor, setEditingDoctor] = useState<Doctor | null>(null);
  const [deleteDoctorTarget, setDeleteDoctorTarget] = useState<Doctor | null>(null);
  const [deleteError, setDeleteError] = useState("");

  // Add doctor form state
  const [name, setName] = useState("");
  const [doctorEmail, setDoctorEmail] = useState("");
  const [specialty, setSpecialty] = useState("General Physician / Internal Medicine");
  const [avgMinutes, setAvgMinutes] = useState(8);
  const [whatsappPhone, setWhatsappPhone] = useState("");
  const [qualification, setQualification] = useState("");
  const [experienceYears, setExperienceYears] = useState("");
  const [registrationNumber, setRegistrationNumber] = useState("");
  const [consultationFee, setConsultationFee] = useState("");
  const [followUpFee, setFollowUpFee] = useState("");
  const [roomNumber, setRoomNumber] = useState("");
  const [bio, setBio] = useState("");
  const [photoUrl, setPhotoUrl] = useState("");
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [error, setError] = useState("");
  const [loginNote, setLoginNote] = useState("");

  // Edit doctor form state
  const [editName, setEditName] = useState("");
  const [editSpecialty, setEditSpecialty] = useState("");
  const [editAvgMinutes, setEditAvgMinutes] = useState(8);
  const [editWhatsapp, setEditWhatsapp] = useState("");
  const [editQualification, setEditQualification] = useState("");
  const [editExperienceYears, setEditExperienceYears] = useState("");
  const [editRegistrationNumber, setEditRegistrationNumber] = useState("");
  const [editConsultationFee, setEditConsultationFee] = useState("");
  const [editFollowUpFee, setEditFollowUpFee] = useState("");
  const [editRoomNumber, setEditRoomNumber] = useState("");
  const [editBio, setEditBio] = useState("");
  const [editPhotoUrl, setEditPhotoUrl] = useState("");
  const [editIsActive, setEditIsActive] = useState(true);
  const [editError, setEditError] = useState("");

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
  // Seats on each plan, as set in Admin → Pricing.
  const seats = clinic?.planSeats;
  const proSeats = seats?.pro ?? { doctors: 5, reception: 5 };
  const entSeats = seats?.enterprise ?? { doctors: 20, reception: 20 };
  const mySeats = seats?.[clinicPlan as "starter" | "pro" | "enterprise"] ?? { reception: clinic?.maxReceptionists ?? 1 };
  const isLimitReached = roster.length >= maxDoctors;
  const isDowngradedExceeded = clinic?.isDowngradedExceeded ?? (activeCount > maxDoctors);

  const create = useMutation({
    mutationFn: async () => {
      if (!doctorEmail.trim().includes("@")) throw new Error("Enter the doctor's own email.");
      const created = await createDoctor({
        name,
        email: doctorEmail.trim().toLowerCase(),
        specialty: specialty || null,
        avgConsultMinutes: avgMinutes,
        whatsappPhone: allowDedicatedWhatsApp ? whatsappPhone.trim() || null : null,
        qualification: qualification.trim() || null,
        experienceYears: experienceYears ? Number(experienceYears) : null,
        registrationNumber: registrationNumber.trim() || null,
        consultationFee: consultationFee ? Number(consultationFee) : null,
        followUpFee: followUpFee ? Number(followUpFee) : null,
        roomNumber: roomNumber.trim() || null,
        bio: bio.trim() || null,
        // A freshly chosen photo is a data URL. It is uploaded after the doctor exists.
        photoUrl: photoUrl.startsWith("data:") ? null : photoUrl.trim() || null,
      });
      if (created?.id && photoUrl.startsWith("data:")) {
        try {
          await uploadDoctorPhoto(created.id, photoUrl);
        } catch {
          // The doctor is saved; the photo can be added again from the edit screen.
        }
      }
      return created;
    },
    onSuccess: async (created) => {
      setName("");
      setDoctorEmail("");
      setSpecialty("General Physician");
      setAvgMinutes(8);
      setWhatsappPhone("");
      setQualification("");
      setExperienceYears("");
      setRegistrationNumber("");
      setConsultationFee("");
      setFollowUpFee("");
      setRoomNumber("");
      setBio("");
      setPhotoUrl("");
      setError("");
      setOpenAdd(false);
      setLoginNote(
        created?.passwordSent
          ? `Doctor login created. Password emailed to ${created.loginEmail}. Also save: ${created.temporaryPassword}`
          : `Doctor login created. Share now — ${created.loginEmail} / ${created.temporaryPassword}`,
      );
      await refresh();
    },
    onError: (reason) => setError(reason instanceof ApiError ? reason.message : "Could not add the doctor"),
  });

  const update = useMutation({
    mutationFn: () => {
      if (!editingDoctor) throw new Error("No doctor selected");
      return updateDoctor(editingDoctor.id, {
        name: editName,
        specialty: editSpecialty || null,
        avgConsultMinutes: editAvgMinutes,
        isActive: editIsActive,
        whatsappPhone: allowDedicatedWhatsApp ? editWhatsapp.trim() || null : null,
        qualification: editQualification.trim() || null,
        experienceYears: editExperienceYears ? Number(editExperienceYears) : null,
        registrationNumber: editRegistrationNumber.trim() || null,
        consultationFee: editConsultationFee ? Number(editConsultationFee) : null,
        followUpFee: editFollowUpFee ? Number(editFollowUpFee) : null,
        roomNumber: editRoomNumber.trim() || null,
        bio: editBio.trim() || null,
        photoUrl: editPhotoUrl.startsWith("data:") ? undefined : editPhotoUrl.trim() || null,
      });
    },
    onSuccess: async () => {
      setEditingDoctor(null);
      setEditError("");
      await refresh();
    },
    onError: (reason) => setEditError(reason instanceof ApiError ? reason.message : "Could not update the doctor"),
  });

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
      setLoginNote("Doctor removed from roster.");
      await refresh();
      await queryClient.invalidateQueries({ queryKey: ["dashboard-overview"] });
      await queryClient.invalidateQueries({ queryKey: ["queue"] });
    },
    onError: (reason) =>
      setDeleteError(reason instanceof ApiError ? reason.message : "Could not delete the doctor"),
  });

  function _startEditing(doctor: Doctor) {
    setEditingDoctor(doctor);
    setEditName(doctor.name);
    setEditSpecialty(doctor.specialty ?? "");
    setEditAvgMinutes(doctor.avgConsultMinutes);
    setEditWhatsapp(doctor.whatsappPhone ?? "");
    setEditQualification(doctor.qualification ?? "");
    setEditExperienceYears(
      doctor.experienceYears !== undefined && doctor.experienceYears !== null ? String(doctor.experienceYears) : ""
    );
    setEditRegistrationNumber(doctor.registrationNumber ?? "");
    setEditConsultationFee(
      doctor.consultationFee !== undefined && doctor.consultationFee !== null ? String(doctor.consultationFee) : ""
    );
    setEditFollowUpFee(
      doctor.followUpFee !== undefined && doctor.followUpFee !== null ? String(doctor.followUpFee) : ""
    );
    setEditRoomNumber(doctor.roomNumber ?? "");
    setEditBio(doctor.bio ?? "");
    setEditPhotoUrl(doctor.photoUrl ?? "");
    setEditIsActive(doctor.isActive);
    setEditError("");
  }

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

      {/* The header already says "Doctors": only the action here. A lab's counters come from its hours. */}
      <div className="flex justify-end">
        {clinic?.kind === "lab" ? (
          <p className="text-xs text-muted-foreground">
            Counters are made from the lab&apos;s hours. Add reception or collectors in{" "}
            <Link href="/app/team" className="font-semibold text-primary hover:underline">
              Team
            </Link>
            .
          </p>
        ) : isLimitReached ? (
            <Button size="sm" disabled title="Roster limit reached for this plan">
              <UserPlus className="size-3.5" />
              Add doctor
            </Button>
          ) : (
            <Link href="/app/doctors/new">
              <Button size="sm" className="shadow-brand font-semibold">
                <UserPlus className="size-3.5" />
                Add doctor
              </Button>
            </Link>
          )}
      </div>

      <div className="rounded-xl border border-border bg-card p-3 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
              {clinicPlan === "enterprise" ? (
                <Crown className="size-5 text-purple-600 dark:text-purple-400" />
              ) : clinicPlan === "pro" ? (
                <Zap className="size-5 text-primary" />
              ) : (
                <Shield className="size-5 text-muted-foreground" />
              )}
            </span>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold capitalize text-foreground">
                  {clinicPlan} plan
                </span>
                <span
                  className={cn(
                    "rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider",
                    clinicPlan === "enterprise"
                      ? "border-purple-500/30 bg-purple-500/10 text-purple-700 dark:text-purple-300"
                      : clinicPlan === "pro"
                      ? "border-primary/30 bg-primary/10 text-primary"
                      : "border-border bg-muted text-muted-foreground"
                  )}
                >
                  {maxDoctors === 1 ? "1 Doctor Limit" : `Up to ${maxDoctors} Doctors`}
                  {clinic?.customSeats ? " · custom" : ""}
                </span>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                {clinicPlan === "starter"
                  ? `Starter includes ${maxDoctors} doctor seat${maxDoctors === 1 ? "" : "s"} and ${mySeats.reception} reception login${mySeats.reception === 1 ? "" : "s"}; a doctor working alone can run the desk. Patients book on the ClinicTurn WhatsApp line with the booking QR. Pro adds up to ${proSeats.doctors} doctors and ${proSeats.reception} reception logins.`
                  : clinicPlan === "pro"
                    ? `Pro includes up to ${maxDoctors} doctors and ${mySeats.reception} reception logins, the clinic's own WhatsApp number, doctors' own WhatsApp numbers, message log, TV, and staff inbox. Enterprise adds up to ${entSeats.doctors} doctors, ${entSeats.reception} reception logins and reports.`
                    : `Enterprise includes up to ${maxDoctors} doctors and ${mySeats.reception} reception logins, every Pro feature, visit reports, and priority support.`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-foreground">
              Active seats: <strong className="text-primary">{activeCount}</strong> / {maxDoctors} Seats
            </span>
          </div>
        </div>

        {isLimitReached && (
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-warning/20 bg-warning/10 px-3 py-2 text-xs text-warning">
            <HelpCircle className="size-4 shrink-0" />
            <span>
              Doctor roster limit reached for your <strong>{clinicPlan}</strong> plan ({roster.length}/{maxDoctors} doctors). Delete a doctor or upgrade the plan to add another seat. Active now: {activeCount}.
            </span>
          </div>
        )}
      </div>

      {loginNote ? <p className="rounded-xl border border-primary/20 bg-primary/5 px-3 py-2 text-sm">{loginNote}</p> : null}

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <div className="rounded-xl border border-border bg-card p-3">
          <p className="text-[11px] font-medium text-muted-foreground">Roster</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">{roster.length}</p>
        </div>
        <div className="rounded-xl border border-border bg-card p-3">
          <p className="text-[11px] font-medium text-muted-foreground">Active</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">{activeCount}</p>
        </div>

        <div className="col-span-2 rounded-xl border border-border bg-card p-3 sm:col-span-1">
          <p className="text-[11px] font-medium text-muted-foreground">Daily slots</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">{totalSlots}</p>
        </div>
      </div>

      {/* Add Doctor Modal */}
      <Modal
        open={openAdd}
        title="Add New Doctor"
        description="The doctor gets their own login. The password is emailed to them."
        onClose={() => setOpenAdd(false)}
      >
      <form
          className="flex flex-col gap-4 mt-2"
        onSubmit={(event) => {
          event.preventDefault();
          create.mutate();
        }}
      >
          {/* Doctor Photo Upload Section */}
          <div className="flex items-center gap-4 rounded-2xl border border-primary/20 bg-primary/5 p-3.5">
            <div className="relative shrink-0">
              {photoUrl ? (
                <img
                  src={photoUrl}
                  alt={name || "Doctor"}
                  className="size-16 rounded-2xl object-cover ring-2 ring-primary/30 shadow-md"
                />
              ) : (
                <div className="grid size-16 place-items-center rounded-2xl border-2 border-dashed border-primary/30 bg-background/80 text-muted-foreground">
                  <Stethoscope className="size-7 text-primary/60" />
                </div>
              )}
              {uploadingPhoto && (
                <div className="absolute inset-0 flex items-center justify-center rounded-2xl bg-black/50 text-white backdrop-blur-2xs">
                  <Loader2 className="size-5 animate-spin" />
                </div>
              )}
            </div>
            <div className="flex-1 space-y-1">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-bold text-foreground">Doctor Photo / Avatar</span>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Shown on the Smart TV screen, live queue pass, and patient cards.
              </p>
              <div className="flex items-center gap-2 pt-0.5">
                <label className="inline-flex items-center gap-1.5 cursor-pointer rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold px-2.5 py-1 shadow-xs transition-colors">
                  <Upload className="size-3" />
                  <span>{photoUrl ? "Change Photo" : "Upload Photo"}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    disabled={uploadingPhoto}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      setUploadingPhoto(true);
                      const reader = new FileReader();
                      reader.onload = (ev) => {
                        const data = ev.target?.result as string;
                        setPhotoUrl(data);
                        setUploadingPhoto(false);
                      };
                      reader.readAsDataURL(file);
                    }}
                  />
                </label>
                {photoUrl && (
                  <button
                    type="button"
                    onClick={() => setPhotoUrl("")}
                    className="text-[11px] text-destructive hover:underline cursor-pointer"
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>
          </div>

          <label className={labelClass}>
            Doctor Full Name *
            <Input
              
              placeholder="e.g. Dr. Priya Sharma"
              value={name}
              onChange={(event) => setName(event.target.value)}
              aria-label="Doctor name"
              required
            />
          </label>

          <label className={labelClass}>
            Doctor email *
            <Input
              
              type="email"
              placeholder="doctor@clinic.com"
              value={doctorEmail}
              onChange={(event) => setDoctorEmail(event.target.value)}
              aria-label="Doctor email"
              required
            />
          </label>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className={labelClass}>
              Medical Specialty
              <Select
                value={specialty}
                onChange={(event) => setSpecialty(event.target.value)}
              >
                {specialties.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </Select>
            </label>

            <label className={labelClass}>
              Appointment slot (minutes)
              <Input
                
                type="number"
                min={3}
                max={60}
                value={avgMinutes}
                onChange={(event) => setAvgMinutes(Number(event.target.value))}
                required
              />
            </label>
          </div>

          {/* Doctor Clinical & Fee Profile */}
          <div className="rounded-2xl border border-primary/20 bg-primary/5 p-3.5 space-y-3">
            <div className="flex items-center gap-1.5 text-xs font-bold text-primary">
              <Stethoscope className="size-4" />
              <span>Doctor Clinical Profile & Fee Structure (Powers 24/7 AI Bot)</span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className={labelClass}>
                Qualifications / Degrees
                <Input
                  
                  list="clinicQualList"
                  placeholder="e.g. MBBS, MD, DNB"
                  value={qualification}
                  onChange={(e) => setQualification(e.target.value)}
                />
                <datalist id="clinicQualList">
                  {qualifications.map((q) => (
                    <option key={q} value={q} />
                  ))}
                </datalist>
              </label>

              <label className={labelClass}>
                Experience (Years)
                <Input
                  
                  type="number"
                  min={0}
                  placeholder="e.g. 10"
                  value={experienceYears}
                  onChange={(e) => setExperienceYears(e.target.value)}
                />
              </label>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className={labelClass}>
                Consultation Fee ({currencySymbol})
                <Input
                  className="font-semibold text-success"
                  type="number"
                  min={0}
                  placeholder={"e.g. 500"}
                  value={consultationFee}
                  onChange={(e) => setConsultationFee(e.target.value)}
                />
              </label>

              <label className={labelClass}>
                Follow-up Fee ({currencySymbol})
                <Input
                  
                  type="number"
                  min={0}
                  placeholder={"e.g. 300"}
                  value={followUpFee}
                  onChange={(e) => setFollowUpFee(e.target.value)}
                />
              </label>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className={labelClass}>
                OPD Room / Chamber No.
                <Input
                  
                  placeholder="e.g. Room 102, 1st Floor"
                  value={roomNumber}
                  onChange={(e) => setRoomNumber(e.target.value)}
                />
              </label>

              <label className={labelClass}>
                Medical Council Reg No.
                <Input
                  className="font-mono text-xs"
                  placeholder="e.g. MCI/12345"
                  value={registrationNumber}
                  onChange={(e) => setRegistrationNumber(e.target.value)}
                />
              </label>
            </div>

            <label className={labelClass}>
              Short Bio / Clinical Focus
              <Input
                className="text-xs"
                placeholder="Specialist in preventive health, diabetes, and hypertension."
                value={bio}
                onChange={(e) => setBio(e.target.value)}
              />
            </label>
          </div>

          {/* Doctor WhatsApp — Pro / Enterprise */}
          {allowDedicatedWhatsApp ? (
            <div className="rounded-2xl border border-success/20 bg-success/5 p-3.5 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-success">
                <MessageCircle className="size-4 text-success" />
                <span>Doctor WhatsApp Number (Clinic-Wise Routing)</span>
              </div>

              <p className="text-[11px] text-muted-foreground leading-relaxed">
                Enter the doctor’s direct WhatsApp phone with country code (e.g.{" "}
                <strong className="text-foreground">+91 98765 43210</strong>). Leave blank to route via the clinic line.
              </p>

              <label className={cn(labelClass, "mt-1")}>
                WhatsApp Phone Number (E.164 format)
                <Input
                  className="font-mono"
                  placeholder="+91 98765 43210"
                  value={whatsappPhone}
                  onChange={(event) => setWhatsappPhone(event.target.value)}
                />
              </label>
            </div>
          ) : (
            <div className="rounded-2xl border border-border/80 bg-muted/20 p-3.5 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                  <MessageCircle className="size-4 text-muted-foreground" />
                  <span>Doctor WhatsApp line</span>
                </div>
                <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-bold text-muted-foreground">
                  Pro / Enterprise
                </span>
              </div>
              <p className="text-[11px] text-muted-foreground leading-relaxed">
                Starter routes all doctors through the shared platform WhatsApp number. Upgrade to set a per-doctor line.
              </p>
            </div>
          )}

          {error ? <ErrorText>{error}</ErrorText> : null}

          <div className="flex flex-col gap-2.5 sm:flex-row sm:justify-end border-t border-border/50 pt-3">
            <Button className={cn(actionClass, "w-full sm:w-fit")} type="button" variant="ghost" onClick={() => setOpenAdd(false)}>
              Cancel
            </Button>
            <Button
              className={cn(actionClass, "w-full sm:w-fit font-semibold bg-primary hover:bg-primary/90 text-primary-foreground shadow-sm")}
              type="submit"
              disabled={create.isPending || !name.trim()}
            >
              {create.isPending ? "Creating…" : "Save Doctor & Line"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit Doctor Modal */}
      {editingDoctor && (
        <Modal
          open={!!editingDoctor}
          title={`Edit ${editingDoctor.name}`}
          description="Update doctor qualifications, fees, room number, and WhatsApp consultation line."
          onClose={() => setEditingDoctor(null)}
        >
          <form
            className="flex flex-col gap-4 mt-2"
            onSubmit={(event) => {
              event.preventDefault();
              update.mutate();
            }}
          >
            {/* Doctor Photo Edit Upload Section */}
            <div className="flex items-center gap-4 rounded-2xl border border-primary/20 bg-primary/5 p-3.5">
              <div className="relative shrink-0">
                {editPhotoUrl ? (
                  <img
                    src={editPhotoUrl}
                    alt={editName || "Doctor"}
                    className="size-16 rounded-2xl object-cover ring-2 ring-primary/30 shadow-md"
                  />
                ) : (
                  <div className="grid size-16 place-items-center rounded-2xl border-2 border-dashed border-primary/30 bg-background/80 text-muted-foreground">
                    <Stethoscope className="size-7 text-primary/60" />
                  </div>
                )}
                {uploadingPhoto && (
                  <div className="absolute inset-0 flex items-center justify-center rounded-2xl bg-black/50 text-white backdrop-blur-2xs">
                    <Loader2 className="size-5 animate-spin" />
                  </div>
                )}
              </div>
              <div className="flex-1 space-y-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold text-foreground">Doctor Photo / Avatar</span>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Shown on the waiting-room TV and patient queue pass.
                </p>
                <div className="flex items-center gap-2 pt-0.5">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold px-2.5 py-1 shadow-xs transition-colors">
                    <Upload className="size-3" />
                    <span>{editPhotoUrl ? "Change Photo" : "Upload Photo"}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      disabled={uploadingPhoto}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        setUploadingPhoto(true);
                        const reader = new FileReader();
                        reader.onload = async (ev) => {
                          const data = ev.target?.result as string;
                          try {
                            if (editingDoctor) {
                              const res = await uploadDoctorPhoto(editingDoctor.id, data, file.type);
                              setEditPhotoUrl(res.url);
                              await refresh();
                            } else {
                              setEditPhotoUrl(data);
                            }
                          } catch (_err) {
                            setEditError("Could not upload the photo. Please try again.");
                          } finally {
                            setUploadingPhoto(false);
                          }
                        };
                        reader.readAsDataURL(file);
                      }}
                    />
                  </label>
                  {editPhotoUrl && (
                    <button
                      type="button"
                      onClick={() => setEditPhotoUrl("")}
                      className="text-[11px] text-destructive hover:underline cursor-pointer"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
            </div>

            <label className={labelClass}>
              Full Name *
              <Input
                
                value={editName}
                onChange={(event) => setEditName(event.target.value)}
                required
              />
            </label>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className={labelClass}>
                Medical Specialty
                <Input
                  
                  placeholder="e.g. Cardiologist"
                  value={editSpecialty}
                  onChange={(event) => setEditSpecialty(event.target.value)}
                />
              </label>

              <label className={labelClass}>
                Avg Consult Time (Minutes)
                <Input
                  
                  type="number"
                  min={3}
                  max={60}
                  value={editAvgMinutes}
                  onChange={(event) => setEditAvgMinutes(Number(event.target.value))}
                  required
                />
              </label>
            </div>

            {/* Doctor Clinical & Fee Profile */}
            <div className="rounded-2xl border border-primary/20 bg-primary/5 p-3.5 space-y-3">
              <div className="flex items-center gap-1.5 text-xs font-bold text-primary">
                <Stethoscope className="size-4" />
                <span>Doctor Clinical Profile & Fee Structure (Powers 24/7 AI Bot)</span>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className={labelClass}>
                  Qualifications / Degrees
                  <Input
                    
                    list="clinicQualList"
                    placeholder="e.g. MBBS, MD, DNB"
                    value={editQualification}
                    onChange={(e) => setEditQualification(e.target.value)}
                  />
                </label>

                <label className={labelClass}>
                  Experience (Years)
                  <Input
                    
                    type="number"
                    min={0}
                    placeholder="e.g. 10"
                    value={editExperienceYears}
                    onChange={(e) => setEditExperienceYears(e.target.value)}
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className={labelClass}>
                  Consultation Fee ({currencySymbol})
                  <Input
                    className="font-semibold text-success"
                    type="number"
                    min={0}
                    placeholder={"e.g. 500"}
                    value={editConsultationFee}
                    onChange={(e) => setEditConsultationFee(e.target.value)}
                  />
                </label>

                <label className={labelClass}>
                  Follow-up Fee ({currencySymbol})
                  <Input
                    
                    type="number"
                    min={0}
                    placeholder={"e.g. 300"}
                    value={editFollowUpFee}
                    onChange={(e) => setEditFollowUpFee(e.target.value)}
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className={labelClass}>
                  OPD Room / Chamber No.
                  <Input
                    
                    placeholder="e.g. Room 102, 1st Floor"
                    value={editRoomNumber}
                    onChange={(e) => setEditRoomNumber(e.target.value)}
                  />
                </label>

                <label className={labelClass}>
                  Medical Council Reg No.
                  <Input
                    className="font-mono text-xs"
                    placeholder="e.g. MCI/12345"
                    value={editRegistrationNumber}
                    onChange={(e) => setEditRegistrationNumber(e.target.value)}
                  />
                </label>
              </div>

              <label className={labelClass}>
                Short Bio / Clinical Focus
                <Input
                  className="text-xs"
                  placeholder="Specialist in preventive health, diabetes, and hypertension."
                  value={editBio}
                  onChange={(e) => setEditBio(e.target.value)}
                />
              </label>
            </div>

            {allowDedicatedWhatsApp ? (
              <div className="rounded-2xl border border-success/20 bg-success/5 p-3.5 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-success">
                  <MessageCircle className="size-4 text-success" />
                  <span>Doctor WhatsApp Number</span>
                </div>
                <p className="text-[11px] text-muted-foreground leading-relaxed">
                  Include country code (e.g. <strong>+91 98765 43210</strong>).
                </p>
                <Input
                  className="font-mono"
                  placeholder="+91 98765 43210"
                  value={editWhatsapp}
                  onChange={(event) => setEditWhatsapp(event.target.value)}
                />
              </div>
            ) : (
              <div className="rounded-2xl border border-border/80 bg-muted/20 p-3.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                    <MessageCircle className="size-4 text-muted-foreground" />
                    <span>Doctor WhatsApp line</span>
                  </div>
                  <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-bold text-muted-foreground">
                    Pro / Enterprise
                  </span>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Per-doctor WhatsApp routing unlocks on Pro and Enterprise.
                </p>
              </div>
            )}

            <label className="flex items-center gap-2 cursor-pointer mt-1">
              <input
                type="checkbox"
                className="size-4 rounded border-border text-primary focus:ring-primary"
                checked={editIsActive}
                onChange={(event) => setEditIsActive(event.target.checked)}
              />
              <span className="text-xs font-semibold text-foreground">
                Active for patient bookings & queue queueing
              </span>
            </label>

            {editError ? <ErrorText>{editError}</ErrorText> : null}

            <div className="flex flex-col gap-2.5 sm:flex-row sm:justify-end border-t border-border/50 pt-3">
              <Button className={cn(actionClass, "w-full sm:w-fit")} type="button" variant="ghost" onClick={() => setEditingDoctor(null)}>
                Cancel
              </Button>
              <Button
                className={cn(actionClass, "w-full sm:w-fit font-semibold bg-primary hover:bg-primary/90 text-primary-foreground shadow-sm")}
                type="submit"
                disabled={update.isPending || !editName.trim()}
              >
                {update.isPending ? "Updating…" : "Save Changes"}
        </Button>
            </div>
      </form>
        </Modal>
      )}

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
              Remove {deleteDoctorTarget?.name ?? "this doctor"} from roster
            </p>
            <p className="mt-1 opacity-90">
              Finish or cancel any open visits for this doctor first. Duplicate entries can be cleaned up this way.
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
        <div className="grid grid-cols-1 items-start gap-4 sm:gap-5 lg:grid-cols-[18rem_minmax(0,1fr)]">
          <Panel className="flex flex-col gap-4 lg:sticky lg:top-4">
            <PanelHead icon={Stethoscope} title="Doctors" hint={`${roster.length} on the roster`} />
            <Segmented
              value={doctorView}
              onChange={setDoctorView}
              label="Doctors"
              className="w-full [&>button]:flex-1 [&>button]:justify-center"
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

            return (
              <Panel key={doctor.id} className="flex flex-col gap-5 rounded-3xl transition-colors hover:border-primary/45 hover:shadow-xl">
                {/* Doctor Card Top Header */}
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex min-w-0 items-center gap-3.5">
                    <div className="relative shrink-0">
                      {doctor.photoUrl ? (
                        <img
                          src={doctor.photoUrl}
                          alt={doctor.name}
                          className="size-12 rounded-2xl object-cover ring-2 ring-primary/30 shadow-xs"
                        />
                      ) : (
                        <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-linear-to-br from-primary/15 to-primary/5 font-display text-xl font-bold text-primary ring-1 ring-primary/20 shadow-xs">
                          {doctor.name.replace(/^Dr\.\s*/i, "").slice(0, 1)}
                        </span>
                      )}
                      {doctor.isActive ? (
                        <span className="absolute -bottom-0.5 -right-0.5 size-3 rounded-full bg-success ring-2 ring-card animate-pulse" />
                      ) : null}
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="font-display text-xl font-bold tracking-tight text-foreground sm:text-2xl">
                          {doctor.name}
                        </h3>
                      </div>
                      <p className="text-xs text-muted-foreground flex items-center gap-2 mt-0.5">
                        <span className="font-semibold text-foreground/80">{doctor.specialty ?? "General OPD"}</span>
                        <span>·</span>
                        <span>{doctor.avgConsultMinutes} min appointment slot</span>
                      </p>

                      {/* Doctor Clinical & Fee Badges */}
                      <div className="flex flex-wrap items-center gap-1.5 mt-2 text-[10px]">
                        {doctor.qualification ? (
                          <span className="rounded-md border border-border/80 bg-muted/40 px-2 py-0.5 font-semibold text-foreground">
                            {doctor.qualification}
                          </span>
                        ) : null}
                        {doctor.experienceYears ? (
                          <span className="rounded-md border border-border/80 bg-muted/40 px-2 py-0.5 font-medium text-muted-foreground">
                            {doctor.experienceYears}y exp
                          </span>
                        ) : null}
                        {doctor.roomNumber ? (
                          <span className="rounded-md border border-primary/20 bg-primary/5 px-2 py-0.5 font-bold text-primary">
                            Chamber: {doctor.roomNumber}
                          </span>
                        ) : null}
                        {doctor.consultationFee !== undefined && doctor.consultationFee !== null ? (
                          <span className="rounded-md border border-success/20 bg-success/10 px-2 py-0.5 font-bold text-success">
                            Fee: {currencySymbol}{doctor.consultationFee}
                          </span>
                        ) : null}
                        {doctor.followUpFee !== undefined && doctor.followUpFee !== null ? (
                          <span className="rounded-md border border-border/80 bg-muted/30 px-2 py-0.5 text-muted-foreground">
                            Follow-up: {currencySymbol}{doctor.followUpFee}
                          </span>
                        ) : null}
                        {doctor.registrationNumber ? (
                          <span className="rounded-md border border-border/80 bg-muted/30 px-2 py-0.5 font-mono text-muted-foreground">
                            Reg: {doctor.registrationNumber}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
                    <Link href={`/app/doctors/${doctor.id}/edit`}>
                      <Button
                        variant="outline"
                        className="h-8 gap-1.5 rounded-xl px-2.5 text-xs font-semibold cursor-pointer"
                        type="button"
                      >
                        <Edit className="size-3.5 text-muted-foreground" />
                        <span>Edit Profile</span>
                      </Button>
                    </Link>

                    {isOwner ? (
                      <Button
                        variant="outline"
                        className="h-8 gap-1.5 rounded-xl border-destructive/30 px-2.5 text-xs font-semibold text-destructive hover:bg-destructive/10 hover:text-destructive cursor-pointer"
                        type="button"
                        onClick={() => {
                          setDeleteError("");
                          setDeleteDoctorTarget(doctor);
                        }}
                      >
                        <Trash2 className="size-3.5" />
                        <span>Delete</span>
                      </Button>
                    ) : null}

                    <span
                      className={cn(
                        "rounded-full border px-3 py-1 text-xs font-semibold",
                        doctor.isActive
                          ? "border-success/20 bg-success/10 text-success"
                          : "border-muted bg-muted/60 text-muted-foreground",
                      )}
                    >
                      {doctor.isActive ? "Active in Roster" : "Inactive"}
                    </span>
                    {doctor.isActive ? <DutySwitch doctorId={doctor.id} onDuty={doctor.onDuty} /> : null}
                    {isOwner && doctor.staffId ? <ResetLoginButton staffId={doctor.staffId} name={doctor.name} className="rounded-xl text-xs" /> : null}
                  </div>
                </div>

                {/* WhatsApp Consultation Channel Card for this Doctor */}
                <div className="rounded-2xl border border-success/20 bg-linear-to-r from-success/5 to-transparent p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-success/15 text-success">
                        <MessageCircle className="size-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-foreground flex items-center gap-1.5">
                          <span>Doctor WhatsApp Channel:</span>
                          {hasDedicatedWhatsApp ? (
                            <span className="font-mono text-success font-semibold">
                              {doctor.whatsappPhone}
                            </span>
                          ) : (
                            <span className="text-muted-foreground font-normal">
                              Central Reception ({clinic?.phone || "Not set"})
                </span>
                          )}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {hasDedicatedWhatsApp
                            ? "Patients booking this doctor can connect directly on this WhatsApp line."
                            : allowDedicatedWhatsApp
                              ? "No personal line set. Add one from Edit Profile."
                              : "No personal line set. Upgrading to Pro enables dedicated lines for each doctor."}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {testUrl && (
                        <a
                          href={testUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-xl border border-success/30 bg-success/10 px-3 py-1.5 text-xs font-semibold text-success hover:bg-success/20 transition-colors shadow-2xs"
                        >
                          <MessageCircle className="size-3.5" />
                          <span>Test WhatsApp</span>
                          <ExternalLink className="size-3" />
                        </a>
                      )}

                      <Button
                        variant="outline"
                        className="h-8 gap-1.5 rounded-xl px-2.5 text-xs font-semibold"
                        type="button"
                        onClick={() => copyDoctorBookingLink(doctor)}
                      >
                        {copiedLinkDoctorId === doctor.id ? (
                          <>
                            <Check className="size-3.5 text-success" />
                            <span>Copied!</span>
                          </>
                        ) : (
                          <>
                            <Copy className="size-3.5" />
                            <span>Copy Booking Link</span>
                          </>
                        )}
                      </Button>
                    </div>
                  </div>
              </div>

                {/* Weekly Working Schedule Grid */}
                <div>
                  <p className="text-xs font-semibold tracking-wider text-muted-foreground uppercase mb-2">
                    Weekly Schedule
                  </p>
                  {doctor.schedules.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-border/70 p-3 text-xs text-muted-foreground bg-muted/20">
                      No active sessions configured. Add hours below to enable bookings.
                    </p>
                  ) : (
                    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-7">
                {doctor.schedules.map((row) => (
                        <li
                          key={row.id}
                          className="flex flex-col justify-between rounded-xl border border-primary/20 bg-primary/5 p-2.5 text-xs shadow-2xs transition-colors hover:border-primary/40 hover:border-primary/50 hover:bg-primary/10"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-primary">{weekdays[row.weekday]}</span>
                            <span className="text-[10px] text-muted-foreground font-semibold">Max {row.maxTokens}</span>
                          </div>
                          <span className="mt-2 block font-mono text-xs font-semibold text-foreground">
                      {row.startTime}–{row.endTime}
                    </span>
                  </li>
                ))}
              </ul>
                  )}
                </div>

                {doctor.leaves.length > 0 ? (
                  <div>
                    <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Upcoming leave
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {doctor.leaves.map((leave) => {
                        const dateStr = leave.leaveDate.slice(0, 10);
                        return (
                          <span
                            key={leave.id}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-destructive/20 bg-destructive/10 px-2.5 py-1 text-xs font-medium text-destructive"
                          >
                            <Calendar className="size-3" />
                            <span>{dateStr}</span>
                            {leave.reason ? (
                              <span className="max-w-[7rem] truncate text-[10px] opacity-80">{leave.reason}</span>
                            ) : null}
                            <button
                              type="button"
                              onClick={() => removeLeaveMutation.mutate({ doctorId: doctor.id, leaveDate: dateStr })}
                              disabled={removeLeaveMutation.isPending}
                              title={`Cancel leave on ${dateStr}`}
                              className="ml-1 cursor-pointer rounded p-0.5 transition-colors hover:bg-destructive/20"
                            >
                              <X className="size-3" />
                            </button>
                          </span>
                        );
                      })}
                    </div>
                  </div>
                ) : null}

                <div className="flex flex-col gap-2.5 border-t border-border/60 pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-medium text-muted-foreground">Weekly hours</span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="rounded-xl text-xs font-semibold"
                      onClick={() => setHoursFor(doctor.id)}
                    >
                      <Clock className="size-3.5" />
                      Edit weekly hours
                    </Button>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-medium text-muted-foreground">
                      Leave (clinic open, doctor away)
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="rounded-xl text-xs font-semibold"
                      onClick={() => setLeaveFor(doctor.id)}
                    >
                      <Calendar className="size-3.5" />
                      Manage leave
                    </Button>
                  </div>
                </div>
            </Panel>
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
                leaves={doctor.leaves}
                todayIso={getClinicToday(clinic?.timezone || "Asia/Kolkata")}
                clinicOpenTime={clinic?.clinicOpenTime || "09:00"}
                clinicCloseTime={clinic?.clinicCloseTime || "21:00"}
                clinicWeeklyHours={clinic?.clinicWeeklyHours}
                clinicHolidays={clinic?.clinicHolidays}
                onChanged={refresh}
                onNotified={(message) => setLoginNote(message)}
              />
            ) : null}
          </Modal>
        );
      })()}
    </Page>
  );
}
