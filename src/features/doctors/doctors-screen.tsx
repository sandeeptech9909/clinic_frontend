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
  Edit,
  ExternalLink,
  Loader2,
  MessageCircle,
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
import { setupGaps } from "./doctor-setup-screen";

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

      {/* The roster in numbers, and the one action. */}
      <section className="grid shrink-0 grid-cols-2 gap-px overflow-hidden rounded-[20px] bg-border/60 ring-1 ring-border/60 lg:grid-cols-[minmax(0,1.4fr)_repeat(3,minmax(0,1fr))_auto] [&>*]:bg-card">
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
          <p className="text-[11.5px] text-muted-foreground">Daily slots</p>
          <p className="text-[20px] leading-tight font-semibold tabular-nums">{totalSlots}</p>
          <p className="text-[11px] text-muted-foreground">Across the week&apos;s hours</p>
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

      {loginNote ? <p className="rounded-xl border border-primary/20 bg-primary/5 px-3 py-2 text-sm">{loginNote}</p> : null}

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
        <div className="grid grid-cols-1 items-start gap-3 lg:grid-cols-[17rem_minmax(0,1fr)]">
          {/* Phone and tablet: doctors in one sideways row, so the chosen doctor is right below. */}
          <div className="-mx-2 flex gap-2 overflow-x-auto px-2 pb-1 [scrollbar-width:none] lg:hidden" role="tablist" aria-label="Doctors">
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
                  <div className="grid grid-cols-2 items-center gap-2 sm:flex sm:flex-wrap 2xl:justify-end [&>*]:w-full sm:[&>*]:w-auto">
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
                        className="inline-flex h-9 min-w-9 items-center justify-center gap-1.5 rounded-xl px-2 text-[12.5px] font-medium text-destructive ring-1 ring-border hover:bg-destructive/8"
                      >
                        <Trash2 className="size-4" />
                        <span className="sm:hidden">Delete</span>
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
                <div className="grid grid-cols-2 gap-px overflow-hidden rounded-[20px] bg-border/60 ring-1 ring-border/60 lg:grid-cols-4 [&>*]:bg-card">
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
                                  {row.startTime}–{row.endTime}
                                </span>
                              ))}
                            </span>
                          ) : (
                            <span className="flex-1 text-muted-foreground">Off</span>
                          )}
                          {day.rows.length ? <span className="shrink-0 text-[11px] text-muted-foreground tabular-nums">up to {day.rows.reduce((sum, row) => sum + row.maxTokens, 0)}</span> : null}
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
