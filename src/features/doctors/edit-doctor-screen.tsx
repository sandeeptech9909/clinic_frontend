"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { ApiError } from "@/api/client";
import { invalidateDoctorRosterQueries } from "@/api/desk/invalidate";
import {
  deleteDoctor,
  doctorsQuery,
  updateDoctor,
  uploadDoctorPhoto,
  type Doctor,
} from "@/api/doctors/doctors.api";
import { Page } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { Input, textareaClass } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toaster";
import { PasswordAccountForm } from "@/features/auth/password-account-form";
import { AccessPanel } from "@/features/team/access-editor";
import { getClinicToday } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeft,
  CalendarOff,
  Camera,
  Check,
  Clock,
  Copy,
  FileText,
  IndianRupee,
  KeyRound,
  Loader2,
  Lock,
  MessageCircle,
  Stethoscope,
  Trash2,
  UserRound,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ComponentType,
  type ReactNode,
} from "react";
import { DoctorLeavesEditor } from "./doctor-leaves-editor";
import { DoctorNameFields, doctorFirstName } from "./doctor-name-fields";
import { DutySwitch } from "./duty-switch";
import { WeeklyScheduleEditor } from "./weekly-schedule-editor";

const SPECIALTIES = [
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

const QUALIFICATIONS = [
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

const VISIT_MINUTES = [5, 8, 10, 12, 15, 20, 25, 30, 45];

/** Everything this page saves in one go. Hours, leave, access and password save on their own. */
type Form = {
  name: string;
  specialty: string;
  customSpecialty: string;
  qualification: string;
  customQualification: string;
  registrationNumber: string;
  experienceYears: string;
  avgMinutes: number;
  roomNumber: string;
  consultationFee: string;
  followUpFee: string;
  payoutSharePercent: string;
  isActive: boolean;
  whatsappPhone: string;
  bio: string;
  photoUrl: string;
};

const text = (value: number | null | undefined) =>
  value === undefined || value === null ? "" : String(value);

function formFrom(doctor: Doctor): Form {
  const knownSpecialty = SPECIALTIES.includes(doctor.specialty ?? "");
  const knownQualification = QUALIFICATIONS.includes(
    doctor.qualification ?? "",
  );
  return {
    name: doctor.name,
    specialty: knownSpecialty
      ? (doctor.specialty ?? SPECIALTIES[0]!)
      : doctor.specialty
        ? "Other"
        : SPECIALTIES[0]!,
    customSpecialty: knownSpecialty ? "" : (doctor.specialty ?? ""),
    qualification: knownQualification
      ? (doctor.qualification ?? "MBBS")
      : doctor.qualification
        ? "Other"
        : "MBBS",
    customQualification: knownQualification ? "" : (doctor.qualification ?? ""),
    registrationNumber: doctor.registrationNumber ?? "",
    experienceYears: text(doctor.experienceYears),
    avgMinutes: doctor.avgConsultMinutes,
    roomNumber: doctor.roomNumber ?? "",
    consultationFee: text(doctor.consultationFee),
    followUpFee: text(doctor.followUpFee),
    payoutSharePercent: text(doctor.payoutSharePercent),
    isActive: doctor.isActive,
    whatsappPhone: doctor.whatsappPhone ?? "",
    bio: doctor.bio ?? "",
    photoUrl: doctor.photoUrl ?? "",
  };
}

const initials = (name: string) =>
  name
    .replace(/^dr\.?\s*/i, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join("") || "D";

// --- Building blocks ------------------------------------------------------------------------------

const SECTION_ICON: Record<string, ComponentType<{ className?: string }>> = {
  profile: UserRound,
  fees: IndianRupee,
  hours: Clock,
  leave: CalendarOff,
  booking: MessageCircle,
  about: FileText,
  access: KeyRound,
  password: Lock,
  danger: AlertTriangle,
};

/** One card of the page: icon, title and a line under it, then its rows. */
const OpenSection = createContext<string | null>(null);

function Section({
  id,
  title,
  description,
  tone,
  children,
  flush,
}: {
  id: string;
  title: string;
  description?: string;
  tone?: "danger";
  children: ReactNode;
  flush?: boolean;
}) {
  const open = useContext(OpenSection);
  const Icon = SECTION_ICON[id] ?? UserRound;
  // One section at a time, like its own page.
  if (open && open !== id) return null;
  return (
    <section
      id={`doc-${id}`}
      aria-labelledby={`doc-${id}-title`}
      className={cn(
        "shrink-0 overflow-hidden rounded-xl bg-card ring-1 animate-in fade-in-0 duration-200",
        tone === "danger" ? "ring-destructive/25" : "ring-border/60",
      )}
    >
      <header className="flex items-start gap-3 px-5 pt-5 pb-4 sm:px-6">
        <span
          className={cn(
            "grid size-9 shrink-0 place-items-center rounded-xl",
            tone === "danger"
              ? "bg-destructive/10 text-destructive"
              : "bg-primary/10 text-primary",
          )}
        >
          <Icon className="size-[18px]" />
        </span>
        <div className="min-w-0">
          <h2
            id={`doc-${id}-title`}
            className="text-[15px] leading-tight font-semibold tracking-[-0.01em]"
          >
            {title}
          </h2>
          {description ? (
            <p className="mt-0.5 text-[12.5px] text-muted-foreground">
              {description}
            </p>
          ) : null}
        </div>
      </header>
      <div
        className={cn(
          flush
            ? "border-t border-border/60 px-5 py-5 sm:px-6"
            : "divide-y divide-border/60 border-t border-border/60",
        )}
      >
        {children}
      </div>
    </section>
  );
}

/** A setting: what it is on the left, the control on the right; stacked on a phone. */
function Row({
  label,
  hint,
  htmlFor,
  children,
}: {
  label: string;
  hint?: string;
  htmlFor?: string;
  children: ReactNode;
}) {
  return (
    <div className="grid gap-2 px-5 py-4 sm:px-6 md:grid-cols-[13rem_minmax(0,1fr)] md:gap-6">
      <div className="min-w-0">
        <label
          htmlFor={htmlFor}
          className="text-[13px] font-medium text-foreground"
        >
          {label}
        </label>
        {hint ? (
          <p className="mt-0.5 text-[12px] leading-snug text-muted-foreground">
            {hint}
          </p>
        ) : null}
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** A number field with ₹ in front or % behind. */
function AffixInput({
  id,
  value,
  onChange,
  prefix,
  suffix,
  placeholder,
  max,
}: {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  prefix?: string;
  suffix?: string;
  placeholder?: string;
  max?: number;
}) {
  return (
    <div className="flex h-11 items-stretch overflow-hidden rounded-xl border border-input bg-card transition-[border-color,box-shadow] focus-within:border-primary focus-within:shadow-[0_0_0_3px] focus-within:shadow-primary/12">
      {prefix ? (
        <span className="grid place-items-center border-r border-input bg-muted/50 px-3 text-[13px] font-medium text-muted-foreground">
          {prefix}
        </span>
      ) : null}
      <input
        id={id}
        inputMode="numeric"
        value={value}
        placeholder={placeholder}
        onChange={(event) => {
          const digits = event.target.value.replace(/[^\d]/g, "").slice(0, 7);
          onChange(
            max != null && digits && Number(digits) > max
              ? String(max)
              : digits,
          );
        }}
        className="min-w-0 flex-1 bg-transparent px-3 text-[14px] tabular-nums outline-none placeholder:text-muted-foreground/60"
      />
      {suffix ? (
        <span className="grid place-items-center border-l border-input bg-muted/50 px-3 text-[13px] font-medium text-muted-foreground">
          {suffix}
        </span>
      ) : null}
    </div>
  );
}

function Toggle({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50",
        checked ? "bg-primary" : "bg-muted-foreground/30",
      )}
    >
      <span
        className={cn(
          "inline-block size-[18px] rounded-full bg-white shadow-sm transition-transform",
          checked ? "translate-x-[23px]" : "translate-x-[3px]",
        )}
      />
    </button>
  );
}

/** The open section, kept in the address (?section=fees) so refresh and Back keep it. */
function useOpenSection(ids: string[]) {
  const [open, setOpen] = useState<string>(() => {
    if (typeof window === "undefined") return ids[0] ?? "profile";
    return (
      new URLSearchParams(window.location.search).get("section") ??
      ids[0] ??
      "profile"
    );
  });
  const current = ids.includes(open) ? open : (ids[0] ?? "profile");
  function choose(id: string) {
    setOpen(id);
    const url = new URL(window.location.href);
    if (id === ids[0]) url.searchParams.delete("section");
    else url.searchParams.set("section", id);
    window.history.replaceState(window.history.state, "", url);
    document.getElementById("doc-scroll")?.scrollTo({ top: 0 });
    window.scrollTo({ top: 0 });
  }
  return [current, choose] as const;
}

// --- The page ----------------------------------------------------------------------------------------

/**
 * A doctor's profile, laid out like settings: a menu of sections on the left, each setting with
 * its explanation beside the control, and one Save bar that appears only when something changed.
 * Hours, leave, access and password save on their own, right where they are edited.
 */
export function EditDoctorScreen({ doctorId }: { doctorId: string }) {
  const router = useRouter();
  const session = useQuery(sessionQuery);
  const doctors = useQuery(doctorsQuery);
  const queryClient = useQueryClient();

  const clinic = session.data?.clinic;
  const allowOwnNumber = clinic?.allowDedicatedWhatsApp === true;
  const allowPayoutShare = clinic?.allowReportsCsv === true;
  const isOwner = session.data?.role === "owner";
  const isOwnProfile =
    session.data?.role === "doctor" && session.data.doctorId === doctorId;
  const backHref = isOwner ? "/app/doctors" : "/app/doctor";
  const doctor = (doctors.data ?? []).find((row) => row.id === doctorId);

  // A doctor can only open their own profile.
  useEffect(() => {
    if (!session.data) return;
    if (session.data.role === "doctor" && session.data.doctorId !== doctorId) {
      router.replace(
        session.data.doctorId
          ? `/app/doctors/${session.data.doctorId}/edit`
          : "/app/doctor",
      );
    }
  }, [session.data, doctorId, router]);

  const saved = useMemo(() => (doctor ? formFrom(doctor) : null), [doctor]);
  const [form, setForm] = useState<Form | null>(null);
  // The saved profile the form started from: while nothing is edited, the form follows the server.
  const [base, setBase] = useState<Form | null>(null);
  useEffect(() => {
    if (!saved) return;
    setForm((current) =>
      !current || !base || JSON.stringify(current) === JSON.stringify(base)
        ? saved
        : current,
    );
    setBase(saved);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs when the server's copy changes, reading the last base
  }, [saved]);
  const dirty = Boolean(
    form && saved && JSON.stringify(form) !== JSON.stringify(saved),
  );
  const set = <K extends keyof Form>(field: K, value: Form[K]) =>
    setForm((current) => (current ? { ...current, [field]: value } : current));

  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [leaveNotice, setLeaveNotice] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [copied, setCopied] = useState(false);

  // Leaving with unsaved changes asks first.
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const update = useMutation({
    mutationFn: () => {
      if (!form) throw new Error("Nothing to save");
      if (!doctorFirstName(form.name))
        throw new Error("Enter the doctor's first name.");
      const specialty =
        form.specialty === "Other"
          ? form.customSpecialty.trim()
          : form.specialty;
      const qualification =
        form.qualification === "Other"
          ? form.customQualification.trim()
          : form.qualification;
      return updateDoctor(doctorId, {
        name: form.name.trim(),
        specialty: specialty || null,
        avgConsultMinutes: form.avgMinutes,
        isActive: form.isActive,
        whatsappPhone: allowOwnNumber
          ? form.whatsappPhone.trim() || null
          : null,
        qualification: qualification || null,
        experienceYears: form.experienceYears
          ? Number(form.experienceYears)
          : null,
        registrationNumber: form.registrationNumber.trim() || null,
        consultationFee: form.consultationFee
          ? Number(form.consultationFee)
          : null,
        followUpFee: form.followUpFee ? Number(form.followUpFee) : null,
        payoutSharePercent:
          allowPayoutShare && isOwner
            ? form.payoutSharePercent === ""
              ? null
              : Math.min(100, Number(form.payoutSharePercent))
            : undefined,
        roomNumber: form.roomNumber.trim() || null,
        bio: form.bio.trim() || null,
        photoUrl: form.photoUrl.trim() || null,
      });
    },
    onSuccess: async () => {
      setError("");
      // Take the server's copy next (no skeleton flash): the form adopts it when it arrives.
      setBase(null);
      await invalidateDoctorRosterQueries(queryClient);
      toast.success("Profile saved.");
    },
    onError: (reason) =>
      setError(
        reason instanceof ApiError || reason instanceof Error
          ? reason.message
          : "Could not save the profile",
      ),
  });

  const remove = useMutation({
    mutationFn: () => deleteDoctor(doctorId),
    onSuccess: async () => {
      await invalidateDoctorRosterQueries(queryClient);
      router.push("/app/doctors");
    },
    onError: (reason) =>
      setDeleteError(
        reason instanceof ApiError
          ? reason.message
          : "Could not delete the doctor",
      ),
  });

  function pickPhoto(file: File | undefined) {
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      setError("Choose a photo under 4 MB.");
      return;
    }
    setUploading(true);
    setError("");
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const result = await uploadDoctorPhoto(
          doctorId,
          String(reader.result),
          file.type,
        );
        // The photo is saved on the server already; keep the form in step without marking it changed.
        await invalidateDoctorRosterQueries(queryClient);
        setForm((current) =>
          current ? { ...current, photoUrl: result.url } : current,
        );
        toast.success("Photo updated.");
      } catch (reason) {
        setError(
          reason instanceof Error
            ? reason.message
            : "Could not upload the photo",
        );
      } finally {
        setUploading(false);
      }
    };
    reader.onerror = () => {
      setError("Could not read that photo");
      setUploading(false);
    };
    reader.readAsDataURL(file);
  }

  const sections = [
    { id: "profile", label: "Profile" },
    { id: "fees", label: "Visits and fees" },
    { id: "hours", label: "Weekly hours" },
    { id: "leave", label: "Leave" },
    { id: "booking", label: "Booking" },
    { id: "about", label: "About" },
    ...(isOwner ? [{ id: "access", label: "Access" }] : []),
    ...(isOwnProfile && session.data?.email
      ? [{ id: "password", label: "Password" }]
      : []),
    ...(isOwner ? [{ id: "danger", label: "Delete" }] : []),
  ];
  const [active, openSection] = useOpenSection(
    sections.map((section) => section.id),
  );

  if (doctors.isPending || (doctor && !form)) {
    return (
      <Page>
        <Skeleton className="h-16 rounded-xl" />
        <div className="grid gap-4 lg:grid-cols-[15rem_minmax(0,1fr)]">
          <Skeleton className="hidden h-96 rounded-xl lg:block" />
          <div className="space-y-4">
            <Skeleton className="h-72 rounded-xl" />
            <Skeleton className="h-56 rounded-xl" />
          </div>
        </div>
      </Page>
    );
  }

  if (!doctor || !form) {
    return (
      <Page>
        <div className="mx-auto flex max-w-md flex-col items-center rounded-xl bg-card p-10 text-center ring-1 ring-border/60">
          <span className="grid size-12 place-items-center rounded-2xl bg-muted text-muted-foreground">
            <Stethoscope className="size-5" />
          </span>
          <h2 className="mt-4 text-[16px] font-semibold">Doctor not found</h2>
          <p className="mt-1 text-[13px] text-muted-foreground">
            This profile was removed or belongs to another clinic.
          </p>
          <Link
            href={backHref}
            className="mt-5 inline-flex h-10 items-center rounded-xl bg-primary px-4 text-[13px] font-semibold text-primary-foreground hover:bg-primary/90"
          >
            {isOwner ? "Back to doctors" : "Back to the desk"}
          </Link>
        </div>
      </Page>
    );
  }

  const shownName = form.name || doctor.name;
  const specialtyLine = [
    form.specialty === "Other" ? form.customSpecialty : form.specialty,
    form.qualification === "Other"
      ? form.customQualification
      : form.qualification,
  ]
    .filter(Boolean)
    .join(" · ");
  const bookingText = `BOOK ${clinic?.slug || "clinic"} ${shownName}`;
  const today = getClinicToday(clinic?.timezone || "Asia/Kolkata");

  return (
    <Page className="pb-32 lg:h-[calc(100dvh-4rem)] lg:overflow-hidden lg:pb-2">
      <h1 className="sr-only">
        {isOwnProfile ? "My profile" : `${shownName}: profile`}
      </h1>
      {error ? (
        <p
          role="alert"
          className="flex items-center gap-2 rounded-xl bg-destructive/8 px-4 py-2.5 text-[13px] font-medium text-destructive"
        >
          <AlertTriangle className="size-4 shrink-0" />
          {error}
        </p>
      ) : null}
      {leaveNotice ? (
        <p className="rounded-xl bg-warning/10 px-4 py-2.5 text-[13px] font-medium text-warning">
          {leaveNotice}
        </p>
      ) : null}

      {/* Phone and tablet: the section menu as one row */}
      <nav
        aria-label="Profile sections"
        className="sticky top-0 z-20 -mx-2 bg-background/85 px-2 py-1.5 backdrop-blur lg:hidden"
      >
        <div
          role="tablist"
          aria-label="Profile sections"
          className="flex gap-1 overflow-x-auto rounded-xl bg-muted p-1 [scrollbar-width:none]"
        >
          {sections.map((section) => {
            const Icon = SECTION_ICON[section.id] ?? UserRound;
            return (
              <button
                key={section.id}
                type="button"
                role="tab"
                aria-selected={active === section.id}
                onClick={() => openSection(section.id)}
                className={cn(
                  "inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12.5px] font-medium",
                  active === section.id
                    ? "bg-card text-foreground shadow-xs"
                    : section.id === "danger"
                      ? "text-destructive/80"
                      : "text-muted-foreground",
                )}
              >
                <Icon className="size-3.5" />
                {section.label}
              </button>
            );
          })}
        </div>
      </nav>

      <div className="grid gap-4 lg:min-h-0 lg:flex-1 lg:grid-cols-[15rem_minmax(0,1fr)]">
        {/* Desktop: who, and the section menu, staying in view */}
        <aside className="hidden min-h-0 flex-col gap-3 lg:flex">
          <div className="flex flex-col items-center rounded-xl bg-card p-5 text-center ring-1 ring-border/60">
            <div className="relative">
              {form.photoUrl ? (
                <img
                  src={form.photoUrl}
                  alt=""
                  className="size-20 rounded-2xl object-cover ring-1 ring-border/70"
                />
              ) : (
                <span className="grid size-20 place-items-center rounded-2xl bg-primary/10 text-[24px] font-semibold text-primary">
                  {initials(shownName)}
                </span>
              )}
              <span
                className={cn(
                  "absolute -right-1 -bottom-1 size-4 rounded-full ring-[3px] ring-card",
                  doctor.isActive && doctor.onDuty
                    ? "bg-success"
                    : "bg-muted-foreground/50",
                )}
              />
            </div>
            <p className="mt-3 line-clamp-2 text-[14.5px] font-semibold">
              {shownName}
            </p>
            <p className="mt-0.5 line-clamp-2 text-[12px] text-muted-foreground">
              {specialtyLine}
            </p>
            {doctor.isActive ? (
              <div className="mt-3">
                <DutySwitch doctorId={doctor.id} onDuty={doctor.onDuty} />
              </div>
            ) : (
              <span className="mt-3 rounded-full bg-muted px-2.5 py-1 text-[12px] font-medium text-muted-foreground">
                Not on the roster
              </span>
            )}
          </div>
          <nav
            aria-label="Profile sections"
            role="tablist"
            aria-orientation="vertical"
            className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto rounded-xl bg-card p-2 ring-1 ring-border/60"
          >
            {sections.map((section) => {
              const Icon = SECTION_ICON[section.id] ?? UserRound;
              const on = active === section.id;
              return (
                <button
                  key={section.id}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  onClick={() => openSection(section.id)}
                  className={cn(
                    "relative flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] font-medium transition-colors",
                    on
                      ? "bg-primary/8 text-primary"
                      : section.id === "danger"
                        ? "text-destructive/80 hover:bg-destructive/6"
                        : "text-foreground/70 hover:bg-muted hover:text-foreground",
                  )}
                >
                  {on ? (
                    <span
                      aria-hidden
                      className="absolute inset-y-2 left-0 w-[3px] rounded-r-full bg-primary"
                    />
                  ) : null}
                  <Icon className="size-4" />
                  {section.label}
                </button>
              );
            })}
            <Link
              href={backHref}
              className="mt-auto flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <ArrowLeft className="size-4" />
              {isOwner ? "All doctors" : "Back to the desk"}
            </Link>
          </nav>
        </aside>

        {/* Only this column scrolls on a computer; the menu and profile stay put. */}
        <OpenSection.Provider value={active}>
          <div
            id="doc-scroll"
            className="flex min-w-0 flex-col gap-4 lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain lg:pr-1 lg:pb-24 [scrollbar-width:thin]"
          >
            <Section
              id="profile"
              title="Profile"
              description="As it is printed on the prescription and shown to patients."
            >
              <Row
                label="Photo"
                hint="A clear face photo. JPG or PNG, under 4 MB."
              >
                <div className="flex items-center gap-4">
                  {form.photoUrl ? (
                    <img
                      src={form.photoUrl}
                      alt=""
                      className="size-16 rounded-2xl object-cover ring-1 ring-border/70"
                    />
                  ) : (
                    <span className="grid size-16 place-items-center rounded-2xl bg-primary/10 text-[18px] font-semibold text-primary">
                      {initials(shownName)}
                    </span>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-3 text-[13px] font-medium ring-1 ring-border transition-colors hover:bg-muted">
                      {uploading ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <Camera className="size-4" />
                      )}
                      {form.photoUrl ? "Change" : "Upload"}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="sr-only"
                        disabled={uploading}
                        onChange={(event) => pickPhoto(event.target.files?.[0])}
                      />
                    </label>
                    {form.photoUrl ? (
                      <button
                        type="button"
                        onClick={() => set("photoUrl", "")}
                        className="inline-flex h-9 items-center rounded-xl px-3 text-[13px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
                      >
                        Remove
                      </button>
                    ) : null}
                  </div>
                </div>
              </Row>
              <Row label="Name" hint="Dr. is added for you.">
                <div className="grid gap-3 sm:grid-cols-2 [&_label]:text-[12px]">
                  <DoctorNameFields
                    value={form.name}
                    onChange={(value) => set("name", value)}
                  />
                </div>
              </Row>
              <Row label="Speciality" htmlFor="doc-specialty">
                <Select
                  id="doc-specialty"
                  value={form.specialty}
                  onChange={(event) => set("specialty", event.target.value)}
                >
                  {SPECIALTIES.map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                  <option value="Other">Other</option>
                </Select>
                {form.specialty === "Other" ? (
                  <Input
                    className="mt-2"
                    placeholder="Type the speciality"
                    value={form.customSpecialty}
                    onChange={(event) =>
                      set("customSpecialty", event.target.value)
                    }
                  />
                ) : null}
              </Row>
              <Row label="Qualification" htmlFor="doc-qualification">
                <Select
                  id="doc-qualification"
                  value={form.qualification}
                  onChange={(event) => set("qualification", event.target.value)}
                >
                  {QUALIFICATIONS.map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                  <option value="Other">Other</option>
                </Select>
                {form.qualification === "Other" ? (
                  <Input
                    className="mt-2"
                    placeholder="e.g. MBBS, DCH"
                    value={form.customQualification}
                    onChange={(event) =>
                      set("customQualification", event.target.value)
                    }
                  />
                ) : null}
              </Row>
              <Row
                label="Registration and experience"
                hint="Medical council number, printed on the prescription."
              >
                <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_10rem]">
                  <Input
                    aria-label="Registration number"
                    className="uppercase"
                    placeholder="e.g. G-45213"
                    value={form.registrationNumber}
                    onChange={(event) =>
                      set("registrationNumber", event.target.value)
                    }
                  />
                  <AffixInput
                    value={form.experienceYears}
                    onChange={(value) => set("experienceYears", value)}
                    suffix="years"
                    placeholder="12"
                    max={60}
                  />
                </div>
              </Row>
            </Section>

            <Section
              id="fees"
              title="Visits and fees"
              description="The visit length sets booking times and the wait patients are told."
            >
              <Row
                label="Time for one visit"
                hint="An average, so the queue's wait is right."
              >
                <div
                  className="flex flex-wrap gap-1.5"
                  role="radiogroup"
                  aria-label="Time for one visit"
                >
                  {VISIT_MINUTES.map((value) => (
                    <button
                      key={value}
                      type="button"
                      role="radio"
                      aria-checked={form.avgMinutes === value}
                      onClick={() => set("avgMinutes", value)}
                      className={cn(
                        "h-9 rounded-xl px-3 text-[13px] font-medium ring-1 transition-colors",
                        form.avgMinutes === value
                          ? "bg-primary text-primary-foreground ring-primary"
                          : "ring-border hover:bg-muted",
                      )}
                    >
                      {value} min
                    </button>
                  ))}
                </div>
              </Row>
              <Row
                label="Fees"
                hint="Shown on the bill. Leave the follow-up empty to charge the full fee."
              >
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <p className="mb-1 text-[12px] text-muted-foreground">
                      First visit
                    </p>
                    <AffixInput
                      value={form.consultationFee}
                      onChange={(value) => set("consultationFee", value)}
                      prefix="₹"
                      placeholder="500"
                    />
                  </div>
                  <div>
                    <p className="mb-1 text-[12px] text-muted-foreground">
                      Follow-up
                    </p>
                    <AffixInput
                      value={form.followUpFee}
                      onChange={(value) => set("followUpFee", value)}
                      prefix="₹"
                      placeholder="300"
                    />
                  </div>
                </div>
              </Row>
              {allowPayoutShare && isOwner ? (
                <Row
                  label="Doctor's share"
                  hint="Revenue shows what the doctor gets and what the clinic keeps. Only you can change it."
                >
                  <div className="max-w-40">
                    <AffixInput
                      value={form.payoutSharePercent}
                      onChange={(value) => set("payoutSharePercent", value)}
                      suffix="%"
                      placeholder="60"
                      max={100}
                    />
                  </div>
                </Row>
              ) : null}
              <Row
                label="Room or cabin"
                htmlFor="doc-room"
                hint="Told to the patient when they are called in."
              >
                <Input
                  id="doc-room"
                  className="max-w-56"
                  placeholder="e.g. Cabin 2"
                  value={form.roomNumber}
                  onChange={(event) => set("roomNumber", event.target.value)}
                />
              </Row>
              {isOwner ? (
                <Row
                  label="On the roster"
                  hint="Off: hidden from booking and the queue. Past visits stay."
                >
                  <div className="flex items-center gap-3">
                    <Toggle
                      checked={form.isActive}
                      onChange={(value) => set("isActive", value)}
                      label="On the roster"
                    />
                    <span className="text-[13px] text-muted-foreground">
                      {form.isActive
                        ? "Taking patients"
                        : "Not taking patients"}
                    </span>
                  </div>
                </Row>
              ) : null}
            </Section>

            <Section
              id="hours"
              title="Weekly hours"
              description="When patients can book, inside the clinic's hours. Saves on its own."
              flush
            >
              <WeeklyScheduleEditor
                key={`${doctor.id}-hours`}
                doctorId={doctor.id}
                schedules={doctor.schedules}
                clinicOpenTime={clinic?.clinicOpenTime || "09:00"}
                clinicCloseTime={clinic?.clinicCloseTime || "21:00"}
                clinicWeeklyHours={clinic?.clinicWeeklyHours}
                onSaved={async () => {
                  await invalidateDoctorRosterQueries(queryClient);
                  toast.success("Hours saved.");
                }}
              />
            </Section>

            <Section
              id="leave"
              title="Leave"
              description={
                isOwnProfile
                  ? "Days you are away while the clinic is open. Booked patients are told on WhatsApp."
                  : "Days this doctor is away while the clinic is open. Booked patients are told on WhatsApp."
              }
              flush
            >
              <DoctorLeavesEditor
                key={`${doctor.id}-leaves`}
                doctorId={doctor.id}
                doctorName={doctor.name}
                leaves={doctor.leaves}
                todayIso={today}
                clinicOpenTime={clinic?.clinicOpenTime || "09:00"}
                clinicCloseTime={clinic?.clinicCloseTime || "21:00"}
                clinicWeeklyHours={clinic?.clinicWeeklyHours}
                clinicHolidays={clinic?.clinicHolidays}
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

            <Section
              id="booking"
              title="Booking on WhatsApp"
              description="How patients reach this doctor."
            >
              <Row
                label="WhatsApp number"
                htmlFor="doc-whatsapp"
                hint={
                  allowOwnNumber
                    ? `Empty: the clinic line ${clinic?.phone ?? ""}.`
                    : "Pro gives each doctor an own number."
                }
              >
                {allowOwnNumber ? (
                  <Input
                    id="doc-whatsapp"
                    inputMode="tel"
                    placeholder="+91 98000 00010"
                    value={form.whatsappPhone}
                    onChange={(event) =>
                      set("whatsappPhone", event.target.value)
                    }
                  />
                ) : (
                  <p className="flex h-11 items-center rounded-xl bg-muted/50 px-3 text-[13px] text-muted-foreground">
                    Clinic line {clinic?.phone ?? ""}
                  </p>
                )}
              </Row>
              <Row
                label="Booking message"
                hint="Patients send this to book. Share it on a poster or your status."
              >
                <div className="flex items-center gap-2 rounded-xl bg-muted/50 py-1.5 pr-1.5 pl-3">
                  <code className="min-w-0 flex-1 truncate font-mono text-[13px]">
                    {bookingText}
                  </code>
                  <button
                    type="button"
                    onClick={() =>
                      navigator.clipboard.writeText(bookingText).then(() => {
                        setCopied(true);
                        setTimeout(() => setCopied(false), 1800);
                      })
                    }
                    className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-card px-2.5 text-[12px] font-medium ring-1 ring-border hover:bg-muted"
                  >
                    {copied ? (
                      <Check className="size-3.5 text-success" />
                    ) : (
                      <Copy className="size-3.5" />
                    )}
                    {copied ? "Copied" : "Copy"}
                  </button>
                </div>
              </Row>
            </Section>

            <Section
              id="about"
              title="About"
              description="A short note patients may see on the booking page."
              flush
            >
              <textarea
                aria-label="About the doctor"
                className={cn(
                  textareaClass,
                  "min-h-[120px] resize-y leading-relaxed",
                )}
                placeholder="Experience, special procedures, earlier hospitals, how they consult."
                value={form.bio}
                onChange={(event) => set("bio", event.target.value)}
                maxLength={800}
              />
              <p className="mt-1.5 text-right text-[11.5px] text-muted-foreground tabular-nums">
                {form.bio.length}/800
              </p>
            </Section>

            {isOwner ? (
              <Section
                id="access"
                title="Access"
                description="Pages this doctor's login can open. Switched-off pages are closed on the server too."
                flush
              >
                <AccessPanel doctorId={doctorId} />
              </Section>
            ) : null}

            {isOwnProfile && session.data?.email ? (
              <Section
                id="password"
                title="Password"
                description="Changing it signs out your other devices."
                flush
              >
                <PasswordAccountForm email={session.data.email} compact />
              </Section>
            ) : null}

            {isOwner ? (
              <Section
                id="danger"
                title="Delete doctor"
                description="Removes the doctor and their login from the roster."
                tone="danger"
                flush
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-[13px] text-muted-foreground">
                    Past visits, bills and prescriptions stay on record. Finish
                    or cancel this doctor&apos;s open visits first.
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    className="h-10 shrink-0 gap-1.5 rounded-xl text-destructive ring-destructive/30 hover:bg-destructive/8 hover:text-destructive"
                    onClick={() => {
                      setDeleteError("");
                      setConfirmDelete(true);
                    }}
                  >
                    <Trash2 className="size-4" />
                    Delete {shownName}
                  </Button>
                </div>
              </Section>
            ) : null}
          </div>
        </OpenSection.Provider>
      </div>

      {/* Unsaved changes: one bar, above the phone's bottom menu */}
      <div
        aria-hidden={!dirty}
        className={cn(
          "fixed inset-x-3 bottom-[calc(72px+env(safe-area-inset-bottom))] z-30 mx-auto max-w-xl transition-all duration-200 md:bottom-5 lg:left-[calc(232px+1.5rem)]",
          dirty
            ? "translate-y-0 opacity-100"
            : "pointer-events-none translate-y-4 opacity-0",
        )}
      >
        <div className="flex items-center gap-3 rounded-2xl bg-foreground px-4 py-2.5 text-background shadow-pop">
          <span className="size-2 shrink-0 rounded-full bg-warning" />
          <p className="min-w-0 flex-1 truncate text-[13px] font-medium">
            Unsaved changes
          </p>
          <button
            type="button"
            onClick={() => saved && setForm(saved)}
            disabled={update.isPending || !dirty}
            className="h-8 rounded-lg px-3 text-[12.5px] font-medium opacity-75 hover:opacity-100"
          >
            Discard
          </button>
          <Button
            type="button"
            className="h-9 rounded-xl px-4 font-semibold"
            loading={update.isPending}
            onClick={() => update.mutate()}
          >
            Save
          </Button>
        </div>
      </div>

      <Modal
        open={confirmDelete}
        title={`Delete ${shownName}?`}
        description="Their login stops at once and they leave the roster. Past visits, bills and prescriptions stay on record."
        onClose={() => {
          if (remove.isPending) return;
          setConfirmDelete(false);
          setDeleteError("");
        }}
      >
        <div className="flex flex-col gap-4">
          {deleteError ? (
            <p className="rounded-xl bg-destructive/8 px-3 py-2 text-[12.5px] font-medium text-destructive">
              {deleteError}
            </p>
          ) : null}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              className="h-10 rounded-xl"
              disabled={remove.isPending}
              onClick={() => {
                setConfirmDelete(false);
                setDeleteError("");
              }}
            >
              Keep {shownName.replace(/^dr\.?\s*/i, "Dr ")}
            </Button>
            <Button
              type="button"
              className="h-10 gap-1.5 rounded-xl bg-destructive font-semibold text-white hover:bg-destructive/90"
              loading={remove.isPending}
              onClick={() => remove.mutate()}
            >
              <Trash2 className="size-4" />
              Delete doctor
            </Button>
          </div>
        </div>
      </Modal>
    </Page>
  );
}
