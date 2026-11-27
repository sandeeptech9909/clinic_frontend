"use client";

import { Input, labelClass } from "@/components/ui/field";
import { sessionQuery } from "@/api/auth/auth.api";
import { useDesk } from "@/api/desk/desk";
import { invalidateDeskQueries } from "@/api/desk/invalidate";
import { ApiError } from "@/api/client";
import {
  doctorShiftRangesOnDate,
  doctorsForWalkInOnDate,
  doctorsOnLeaveOnDate,
  isDoctorInOpdNow,
  isDoctorOnLeave,
  type Doctor,
} from "@/api/doctors/doctors.api";
import {
  addWalkIn,
  queueQuery,
  type ApptPriority,
  type PaymentMode,
  type PaymentStatus,
  type QueueCard,
} from "@/api/queue/queue.api";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toaster";
import type { PatientByPhone } from "@/api/patients/patients.api";
import { PhonePatientLookup, prefillFromPatient } from "@/features/patients/phone-patient-lookup";
import {
  GUARDIAN_REQUIRED_MESSAGE,
  isMinorAge,
  needsGuardianName,
  parseAgeYears,
} from "@/features/patients/guardian";
import { findOpenVisitDuplicate, typedNameMatchesPatient } from "@/features/patients/patient-match";
import { allowedDeskModes } from "@/lib/desk-payment";
import { formatTimeFromMinutes, getClinicNowMinutes, getClinicToday } from "@/lib/dates";
import { UpiQrCode } from "@/components/queue/upi-qr-code";
import { buildUpiPayUrl } from "@/lib/upi-pay";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, Banknote, Check, ChevronDown, Clock, HeartHandshake, Lock, MessageCircle, QrCode, Siren, Stethoscope, UserPlus, Users } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

function doctorInitialsOf(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function doctorMetaLine(doctor: Doctor | undefined) {
  if (!doctor) return "";
  return [doctor.specialty, doctor.roomNumber ? `Room ${doctor.roomNumber}` : null].filter(Boolean).join(" · ");
}

/** Every problem shows as a toast at the top, never as a line lost inside the form. */
function setError(message: string) {
  if (message) toast.error(message);
}

function messageOf(error: unknown) {
  return error instanceof ApiError ? error.message : error instanceof Error ? error.message : "Something went wrong";
}

/** Returning = known patient with at least one past visit (not "new person on this number"). */
function isReturningVisit(
  patient: PatientByPhone | null,
  forceNewPatient: boolean,
): boolean {
  if (forceNewPatient || !patient) return false;
  return (patient.visitCount ?? 0) > 0;
}

/**
 * Fee UI when the doctor set first-visit and/or follow-up charges.
 * Number lookup drives which rate: new / no visits → consultationFee; returning → followUpFee if set.
 * `preferredStatus` comes from clinic Settings (default Free).
 */
function feeStateFromDoctor(
  doctor: Doctor | undefined,
  returning: boolean,
  preferredStatus: PaymentStatus = "paid",
): {
  hasFee: boolean;
  fee: string;
  paymentStatus: PaymentStatus;
  kind: "first" | "follow_up" | null;
  doctorFee: string;
} {
  if (!doctor) {
    return { hasFee: false, fee: "", paymentStatus: preferredStatus, kind: null, doctorFee: "" };
  }
  const first =
    doctor.consultationFee != null && Number.isFinite(doctor.consultationFee)
      ? doctor.consultationFee
      : null;
  const follow =
    doctor.followUpFee != null && Number.isFinite(doctor.followUpFee) ? doctor.followUpFee : null;

  const useFollow = returning && follow != null;
  const amount = useFollow ? follow : first;
  const kind = useFollow ? ("follow_up" as const) : first != null ? ("first" as const) : null;

  if (amount == null) {
    return {
      hasFee: false,
      fee: preferredStatus === "free" ? "0" : "",
      paymentStatus: preferredStatus,
      kind: null,
      doctorFee: "",
    };
  }
  if (amount <= 0) {
    return { hasFee: true, fee: "0", paymentStatus: "free", kind, doctorFee: "0" };
  }
  const doctorFee = String(amount);
  if (preferredStatus === "free") {
    return { hasFee: true, fee: "0", paymentStatus: "free", kind, doctorFee };
  }
  return { hasFee: true, fee: doctorFee, paymentStatus: preferredStatus, kind, doctorFee };
}


export function WalkInForm({
  active,
  doctors,
  defaultDoctorId,
  onCancel,
  onCreated,
  initialPhone,
  preferPatientId,
  settingsHref = "/app/settings",
  doctorsHref = "/app/doctors",
  layout = "stack",
  footer,
}: {
  /** When true the form is live (page always, modal only while open). */
  active: boolean;
  doctors: Doctor[];
  defaultDoctorId?: string;
  /** Opened for a patient already on record (Patients page): their number, and who they are. */
  initialPhone?: string;
  preferPatientId?: string | null;
  onCancel?: () => void;
  onCreated?: (card: QueueCard, doctorName: string) => void;
  settingsHref?: string;
  doctorsHref?: string;
  /** `page` = two columns on large screens; `stack` = single column (modal). */
  layout?: "page" | "stack";
  /** Optional footer slot (modal). Page renders its own issue button below. */
  footer?: (args: {
    issueLabel: string;
    canIssue: boolean;
    pending: boolean;
    nextTokenNo: number;
    estWait: number;
    collectingNow: boolean;
    submit: () => void;
  }) => ReactNode;
}) {
  const wide = layout === "page";
  const queryClient = useQueryClient();
  const { setDesk } = useDesk();
  const session = useQuery(sessionQuery);
  const clinic = session.data?.clinic;
  const country = clinic?.country || "IN";
  const currencySymbol = "₹";
  const timezone = clinic?.timezone || "Asia/Kolkata";
  const phoneCountryCode = clinic?.phoneCountryCode || "+91";
  const deskModes = allowedDeskModes({
    country,
    plan: clinic?.plan,
    allowDeskUpi: clinic?.allowDeskUpi,
    allowDeskCard: false,
  }).filter((mode): mode is "cash" | "upi" => mode === "cash" || mode === "upi");
  const defaultPaymentStatus: PaymentStatus = clinic?.defaultWalkInPaymentStatus ?? "paid";
  const defaultPaymentMode: PaymentMode = deskModes.includes("upi") ? "upi" : "cash";
  const today = getClinicToday(timezone);

  // Walk-in list: active + has today's hours + not on leave (onDuty not required).
  const bookableDoctors: Doctor[] = useMemo(
    () => doctorsForWalkInOnDate(doctors, today),
    [doctors, today],
  );
  const leaveDoctors: Doctor[] = useMemo(
    () => doctorsOnLeaveOnDate(doctors, today),
    [doctors, today],
  );
  const hasAnyDoctor = doctors.some((doctor) => doctor.isActive);
  const canAddDoctor = session.data?.role === "owner";

  // Doctor selection state: defaults to 1 bookable doctor if only 1 exists, or defaultDoctorId
  const [selectedDoctorId, setSelectedDoctorId] = useState(() => {
    const bookable = doctorsForWalkInOnDate(doctors, today);
    if (bookable.length === 1) return bookable[0].id;
    if (defaultDoctorId && bookable.some((d: Doctor) => d.id === defaultDoctorId)) return defaultDoctorId;
    return bookable[0]?.id || "";
  });

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [gender, setGender] = useState<"male" | "female" | "other">("male");
  const [phone, setPhone] = useState("");
  const [age, setAge] = useState("");
  const [guardianName, setGuardianName] = useState("");
  const [selectedPatient, setSelectedPatient] = useState<PatientByPhone | null>(null);
  const selectedPatientId = selectedPatient?.id ?? null;
  /** Desk explicitly chose "New person on this number" — skip fuzzy merge on the server. */
  const [forceNewPatient, setForceNewPatient] = useState(false);
  const [consent, setConsent] = useState(true);
  const [priority, setPriority] = useState<ApptPriority>("normal");
  const [consultationFee, setConsultationFee] = useState("");
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>("paid");
  const [paymentMode, setPaymentMode] = useState<PaymentMode>("upi");
  /** 1 = patient details, 2 = priority + fee + payment QR */
  const [showVitals, setShowVitals] = useState(false);
  const [bpSystolic, setBpSystolic] = useState("");
  const [bpDiastolic, setBpDiastolic] = useState("");
  const [pulse, setPulse] = useState("");
  const [weightKg, setWeightKg] = useState("");
  const [tempF, setTempF] = useState("");
  const [spo2, setSpo2] = useState("");
  const [doctorMenuOpen, setDoctorMenuOpen] = useState(false);
  const clinicId = clinic?.id || "";

  const wasOpenRef = useRef(false);
  const paymentModePickedRef = useRef(false);
  const doctorMenuRef = useRef<HTMLDivElement | null>(null);

  // Reset form + payment gates only when the surface becomes active — not on doctors refetch mid-UPI.
  useEffect(() => {
    const justOpened = active && !wasOpenRef.current;
    wasOpenRef.current = active;
    if (!justOpened) return;
    paymentModePickedRef.current = false;
    setDoctorMenuOpen(false);
    setError("");
    setFirstName("");
    setLastName("");
    setGender("male");
    setPhone((initialPhone ?? "").replace(/\D/g, "").slice(-10));
    setAge("");
    setGuardianName("");
    setSelectedPatient(null);
    setForceNewPatient(false);
    setConsent(true);
    setPriority("normal");
    setShowVitals(false);
    setBpSystolic("");
    setBpDiastolic("");
    setPulse("");
    setWeightKg("");
    setTempF("");
    setSpo2("");
    setPaymentMode(defaultPaymentMode);
    let nextDoctorId = "";
    if (bookableDoctors.length === 0) {
      nextDoctorId = "";
    } else if (defaultDoctorId && bookableDoctors.some((d: Doctor) => d.id === defaultDoctorId)) {
      nextDoctorId = defaultDoctorId;
    } else {
      nextDoctorId = bookableDoctors[0]?.id || "";
    }
    setSelectedDoctorId(nextDoctorId);
    const fee = feeStateFromDoctor(
      bookableDoctors.find((d) => d.id === nextDoctorId),
      false,
      defaultPaymentStatus,
    );
    setConsultationFee(fee.fee);
    setPaymentStatus(fee.paymentStatus);
  }, [active, clinicId, defaultDoctorId, bookableDoctors, initialPhone, defaultPaymentStatus, defaultPaymentMode]);

  // Session may load after the form opens — promote default to UPI once Pro UPI unlocks.
  useEffect(() => {
    if (!active || paymentModePickedRef.current) return;
    setPaymentMode(defaultPaymentMode);
  }, [active, defaultPaymentMode]);

  useEffect(() => {
    if (!doctorMenuOpen) return;
    function onPointerDown(event: MouseEvent) {
      if (!doctorMenuRef.current?.contains(event.target as Node)) {
        setDoctorMenuOpen(false);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setDoctorMenuOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [doctorMenuOpen]);

  // Keep selection valid while active — do not force defaultDoctorId on every render (blocks switching).
  useEffect(() => {
    if (!active) return;
    setSelectedDoctorId((current) => {
      if (bookableDoctors.length === 0) return "";
      if (current && bookableDoctors.some((d: Doctor) => d.id === current)) return current;
      if (defaultDoctorId && bookableDoctors.some((d: Doctor) => d.id === defaultDoctorId)) {
        return defaultDoctorId;
      }
      return bookableDoctors[0]?.id || "";
    });
  }, [active, defaultDoctorId, bookableDoctors]);

  const currentDoctor = useMemo(
    () => bookableDoctors.find((d: Doctor) => d.id === selectedDoctorId) || bookableDoctors[0],
    [bookableDoctors, selectedDoctorId],
  );
  const returningVisit = isReturningVisit(selectedPatient, forceNewPatient);
  // Payment is always asked before the token: pay later, paid (cash / UPI), or free.
  // A doctor without a fee on file still gets the step, with the amount typed in.
  const hasConsultFee = true;
  const doctorFeeSnapshot = feeStateFromDoctor(currentDoctor, returningVisit, defaultPaymentStatus);
  const feeKind = doctorFeeSnapshot.kind;

  function applyFeeFor(
    doctor: Doctor | undefined,
    returning: boolean,
    opts?: { keepPaymentChoice?: boolean },
  ) {
    const fee = feeStateFromDoctor(doctor, returning, defaultPaymentStatus);
    // Doctor fee schedule changes the amount; clinic UPI stays the same.
    // Keep Paid now + UPI unless this doctor's fee is explicitly free (0).
    if (opts?.keepPaymentChoice) {
      if (fee.doctorFee === "0" && fee.paymentStatus === "free") {
        setConsultationFee("0");
        setPaymentStatus("free");
        return;
      }
      setConsultationFee(fee.doctorFee || fee.fee || "");
      setPaymentStatus((current) => (current === "free" ? defaultPaymentStatus : current));
      return;
    }
    setConsultationFee(fee.fee);
    setPaymentStatus(fee.paymentStatus);
  }

  function selectDoctor(doctorId: string) {
    setSelectedDoctorId(doctorId);
    applyFeeFor(
      bookableDoctors.find((d) => d.id === doctorId),
      isReturningVisit(selectedPatient, forceNewPatient),
      { keepPaymentChoice: true },
    );
    setPaymentMode(defaultPaymentMode);
    setError("");
  }

  // When number lookup picks / clears a patient, switch first-visit ↔ follow-up rate.
  useEffect(() => {
    if (!active) return;
    applyFeeFor(currentDoctor, returningVisit, { keepPaymentChoice: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when visit type or doctor fee schedule changes
  }, [
    active,
    selectedDoctorId,
    returningVisit,
    currentDoctor?.id,
    currentDoctor?.consultationFee,
    currentDoctor?.followUpFee,
  ]);

  // Fetch live queue for the selected doctor to coordinate slots and avoid conflicts
  const todayQueue = useQuery({
    ...queueQuery(selectedDoctorId, today),
    enabled: active && Boolean(selectedDoctorId && today),
    refetchInterval: false,
  });
  const waitingPatients = useMemo(() => todayQueue.data?.waiting ?? [], [todayQueue.data?.waiting]);
  const nowServing = todayQueue.data?.nowServing ?? null;
  const queueStillActive = Boolean(nowServing) || waitingPatients.length > 0;
  const nowMinutes = getClinicNowMinutes(timezone);
  const doctorInOpd = currentDoctor ? isDoctorInOpdNow(currentDoctor, today, nowMinutes) : false;
  const walkInAllowed = Boolean(currentDoctor) && (doctorInOpd || queueStillActive);
  const doctorShiftsToday = currentDoctor ? doctorShiftRangesOnDate(currentDoctor, today) : [];
  const doctorHoursLabel =
    doctorShiftsToday.length > 0
      ? doctorShiftsToday
          .map((shift) => `${formatTimeFromMinutes(shift.startMin)} – ${formatTimeFromMinutes(shift.endMin)}`)
          .join(" · ")
      : "No OPD hours today";
  const beforeOpdToday =
    !doctorInOpd &&
    doctorShiftsToday.length > 0 &&
    nowMinutes < Math.min(...doctorShiftsToday.map((shift) => shift.startMin));
  const walkInBlockedReason = beforeOpdToday
    ? `Walk-in closed · OPD not started yet (${doctorHoursLabel})`
    : `Walk-in closed · ${doctorHoursLabel}. Queue empty — resume next OPD.`;
  const walkInBlockedError = beforeOpdToday
    ? `${currentDoctor?.name || "Doctor"}'s OPD has not started yet. Walk-ins open during OPD hours (or while the queue is still active).`
    : `${currentDoctor?.name || "Doctor"}'s OPD hours have ended and the queue is empty. Walk-ins resume next OPD.`;

  // Next Token Calculation
  const nextTokenNo = useMemo(() => {
    if (!todayQueue.data) return 1;
    const allTokens = [
      nowServing?.tokenNo || 0,
      ...waitingPatients.map((c) => c.tokenNo),
      ...(todayQueue.data.done ?? []).map((c) => c.tokenNo),
    ];
    return Math.max(0, ...allTokens) + 1;
  }, [todayQueue.data, nowServing, waitingPatients]);

  // Duplicate check: is this person already in today's line for the selected doctor?
  // A selected patient matches by id (family members share a number); otherwise number + name.
  const cleanPhone = phone.replace(/\D/g, "");
  const duplicateWaiting = useMemo(
    () =>
      findOpenVisitDuplicate(nowServing ? [nowServing, ...waitingPatients] : waitingPatients, {
        selectedPatientId,
        cleanPhone,
        firstName,
        lastName,
      }),
    [nowServing, waitingPatients, selectedPatientId, cleanPhone, firstName, lastName],
  );

  const mutation = useMutation({
    mutationFn: () => {
      const clean = phone.replace(/\D/g, "");
      const fullName = `${firstName.trim()} ${lastName.trim()}`.trim();
      if (!selectedDoctorId) throw new Error("Please select a doctor to register the walk-in patient");
      if (currentDoctor && isDoctorOnLeave(currentDoctor, today)) {
        throw new Error(`${currentDoctor.name} is on leave today. Pick another doctor.`);
      }
      const clockMinutes = getClinicNowMinutes(timezone);
      const inOpd = currentDoctor ? isDoctorInOpdNow(currentDoctor, today, clockMinutes) : false;
      const queueOpen =
        Boolean(todayQueue.data?.nowServing) || (todayQueue.data?.waiting?.length ?? 0) > 0;
      if (currentDoctor && !inOpd && !queueOpen) {
        const shifts = doctorShiftRangesOnDate(currentDoctor, today);
        const earliest = shifts.length > 0 ? Math.min(...shifts.map((row) => row.startMin)) : null;
        const beforeOpd = earliest != null && clockMinutes < earliest;
        throw new Error(
          beforeOpd
            ? `${currentDoctor.name}'s OPD has not started yet. Walk-ins open during OPD hours (or while the queue is still active).`
            : `${currentDoctor.name}'s OPD hours have ended and the queue is empty. Walk-ins resume next OPD.`,
        );
      }
      if (
        needsGuardianName({
          age,
          guardianName,
          onFileGuardianName: selectedPatient?.guardianName,
        })
      ) {
        throw new Error(GUARDIAN_REQUIRED_MESSAGE);
      }

      const vitalsData = showVitals && (bpSystolic || bpDiastolic || pulse || weightKg || tempF || spo2)
        ? {
            bpSystolic: bpSystolic ? Number(bpSystolic) : null,
            bpDiastolic: bpDiastolic ? Number(bpDiastolic) : null,
            pulse: pulse ? Number(pulse) : null,
            weightKg: weightKg ? Number(weightKg) : null,
            temperatureF: tempF ? Number(tempF) : null,
            spo2: spo2 ? Number(spo2) : null,
          }
        : null;

      const fee = Number(consultationFee);
      const collectFee = hasConsultFee && consultationFee.trim() !== "" && Number.isFinite(fee);
      return addWalkIn({
        doctorId: selectedDoctorId,
        patientId: selectedPatientId,
        forceNewPatient: !selectedPatientId && forceNewPatient ? true : undefined,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        name: fullName,
        gender,
        phone: clean,
        age: parseAgeYears(age),
        guardianName: guardianName.trim() || null,
        consent,
        priority,
        consultationFee: collectFee ? fee : undefined,
        paymentStatus: collectFee ? paymentStatus : "pending",
        paymentMode:
          collectFee && paymentStatus === "paid"
            ? paymentMode === "upi" && deskModes.includes("upi")
              ? "upi"
              : "cash"
            : undefined,
        vitals: vitalsData ?? undefined,
      });
    },
    onSuccess: async (res) => {
      const fullName = `${firstName.trim()} ${lastName.trim()}`.trim();
      const vitalsData = showVitals && (bpSystolic || bpDiastolic || pulse || weightKg || tempF || spo2)
        ? {
            bpSystolic: bpSystolic ? Number(bpSystolic) : null,
            bpDiastolic: bpDiastolic ? Number(bpDiastolic) : null,
            pulse: pulse ? Number(pulse) : null,
            weightKg: weightKg ? Number(weightKg) : null,
            temperatureF: tempF ? Number(tempF) : null,
            spo2: spo2 ? Number(spo2) : null,
          }
        : null;

      const createdCard: QueueCard = {
        id: res.id,
        tokenNo: res.tokenNo,
        patientName: fullName || "Walk-in Patient",
        firstName: firstName.trim(),
        lastName: lastName.trim() || null,
        gender,
        age: age ? Number(age) : null,
        source: "walkin",
        doctorId: selectedDoctorId || undefined,
        status: (res.status === "arrived" || res.status === "in_consultation" || res.status === "done" || res.status === "no_show" || res.status === "cancelled"
          ? res.status
          : "booked") as QueueCard["status"],
        phoneMasked: phone
          ? `+91 ${phone.slice(0, 2)}******${phone.slice(-2)}`
          : null,
        patientId: res.patientId,
        position: waitingPatients.length + 1,
        waitLabel: priority === "emergency" ? "⚡ Emergency" : null,
        priority,
        isHold: false,
        holdReason: null,
        consultationFee: hasConsultFee && consultationFee ? Number(consultationFee) : 0,
        paymentStatus: hasConsultFee ? paymentStatus : "pending",
        paymentMode: hasConsultFee && paymentStatus === "paid" ? paymentMode : null,
        vitals: vitalsData,
        digitalRx: null,
      };

      setFirstName("");
      setLastName("");
      setGender("male");
      setPhone("");
      setAge("");
      setGuardianName("");
      setSelectedPatient(null);
      setForceNewPatient(false);
      setConsent(true);
      setPriority("normal");
      applyFeeFor(currentDoctor, false);
      setPaymentMode(defaultPaymentMode);
      setShowVitals(false);
      setBpSystolic("");
      setBpDiastolic("");
      setPulse("");
      setWeightKg("");
      setTempF("");
      setSpo2("");
      setError("");
      
      if (selectedDoctorId) setDesk({ doctorId: selectedDoctorId, date: today });
      await invalidateDeskQueries(queryClient);
      await queryClient.invalidateQueries({ queryKey: ["appointments"] });

      onCancel?.();
      if (onCreated) {
        onCreated(createdCard, currentDoctor?.name || "Doctor");
      }
    },
    onError: (reason) => setError(messageOf(reason)),
  });

  const estWait = (waitingPatients.length + 1) * (currentDoctor?.avgConsultMinutes || 8);
  const feeAmount = Number(consultationFee);
  /** UPI ID lives in Settings — modal only reads it for the QR. */
  const upiVpa = clinic?.deskUpiVpa?.trim() || "";
  const collectingNow =
    hasConsultFee &&
    paymentStatus === "paid" &&
    Number.isFinite(feeAmount) &&
    feeAmount > 0;
  const upiPayUrl =
    paymentMode === "upi" && collectingNow
      ? buildUpiPayUrl({
          vpa: upiVpa,
          payeeName: clinic?.name || "Clinic",
          amount: feeAmount,
          // Do not put a token number here — appointment is created only after Issue Token.
          note: `${clinic?.name || "Clinic"} OPD`,
        })
      : null;
  // "Paid now": the issue button itself says what was received ("Cash ₹200 received · Issue #4").
  const canIssue = Boolean(selectedDoctorId) && bookableDoctors.length > 0 && walkInAllowed;

  function validatePatientStep(): boolean {
    if (cleanPhone.length !== 10) {
      setError("Please enter a valid 10-digit WhatsApp mobile number");
      return false;
    }
    if (!firstName.trim()) {
      setError("First name is required");
      return false;
    }
    if (!hasAnyDoctor) {
      setError(canAddDoctor ? "Add your first doctor before issuing a walk-in token." : "Ask the clinic owner to add a doctor first.");
      return false;
    }
    if (bookableDoctors.length === 0) {
      setError(
        leaveDoctors.length > 0
          ? "Selected doctors are on leave today. Pick another day or doctor."
          : "No doctor has OPD hours today. Set weekly hours under Doctors, then try again.",
      );
      return false;
    }
    if (!selectedDoctorId) {
      setError("Please select a doctor for this consultation");
      return false;
    }
    if (!walkInAllowed) {
      setError(walkInBlockedError);
      return false;
    }
    if (!parseAgeYears(age)) {
      setError("Enter a valid age");
      return false;
    }
    if (
      needsGuardianName({
        age,
        guardianName,
        onFileGuardianName: selectedPatient?.guardianName,
      })
    ) {
      setError(GUARDIAN_REQUIRED_MESSAGE);
      return false;
    }
    if (duplicateWaiting) {
      setError(
        `${duplicateWaiting.patientName} already has Token #${duplicateWaiting.tokenNo} today — finish that visit first.`,
      );
      return false;
    }
    setError("");
    return true;
  }

  function handlePhoneChange(value: string) {
    const next = value.replace(/\D/g, "");
    setPhone(next);
    // A different number means a different family — drop any person picked from the old one.
    if (selectedPatient && next !== phone) {
      setSelectedPatient(null);
      setForceNewPatient(false);
      setAge("");
      setGuardianName("");
      setGender("male");
    }
  }

  /** Editing the name away from the selected patient means someone else — clear the selection, keep what was typed. */
  function handleNameChange(field: "first" | "last", value: string) {
    const nextFirst = field === "first" ? value : firstName;
    const nextLast = field === "last" ? value : lastName;
    if (field === "first") setFirstName(value);
    else setLastName(value);
    if (selectedPatient && !typedNameMatchesPatient(nextFirst, nextLast, selectedPatient)) {
      setSelectedPatient(null);
      setForceNewPatient(false);
      setAge("");
      setGuardianName("");
      setGender("male");
    }
  }

  function handleLookupSelect(patient: PatientByPhone | null, opts?: { clearForm?: boolean }) {
    setError("");
    if (!patient) {
      // Explicit "New person" clears sibling details; a stale id drop keeps what was typed.
      if (opts?.clearForm !== false && selectedPatient) {
        setFirstName("");
        setLastName("");
        setGender("male");
        setAge("");
        setGuardianName("");
      }
      setForceNewPatient(opts?.clearForm !== false);
      setSelectedPatient(null);
      return;
    }
    const fields = prefillFromPatient(patient);
    setForceNewPatient(false);
    setSelectedPatient(patient);
    setFirstName(fields.firstName);
    setLastName(fields.lastName);
    setGender(fields.gender);
    setAge(fields.age);
    setGuardianName(fields.guardianName);
  }

  function submitWalkIn() {
    if (!validatePatientStep()) return;
    if (paymentStatus === "paid" && (!Number.isFinite(feeAmount) || feeAmount <= 0)) {
      setError("Enter the fee collected, or choose Pay later or Free.");
      return;
    }
    if (paymentMode === "upi" && paymentStatus === "paid" && !upiVpa) {
      setError("Set the clinic UPI ID in Settings → Payments before collecting UPI.");
      return;
    }
    mutation.mutate();
  }

  function selectPaymentMode(mode: PaymentMode) {
    if (mode !== "cash" && mode !== "upi") {
      setError("Desk collection is Cash or UPI only.");
      return;
    }
    if (!deskModes.includes(mode)) {
      if (mode === "upi") {
        setError("UPI needs the Pro plan.");
      } else {
        setError("That payment mode is not on this clinic plan.");
      }
      return;
    }
    setError("");
    paymentModePickedRef.current = true;
    setPaymentMode(mode);
  }

  const issueLabel = collectingNow
    ? `${paymentMode === "upi" ? "UPI" : "Cash"} ${currencySymbol}${feeAmount} received · Issue #${nextTokenNo}`
    : paymentStatus === "pending"
      ? `Issue Token #${nextTokenNo} · Pay later`
      : paymentStatus === "free"
        ? `Issue Token #${nextTokenNo} · Free`
        : `Issue Token #${nextTokenNo}`;

  const footerNode = footer?.({
    issueLabel,
    canIssue,
    pending: mutation.isPending,
    nextTokenNo,
    estWait,
    collectingNow,
    submit: submitWalkIn,
  });

  const patientFields = (
    <section className={cn("grid gap-3", wide ? "grid-cols-2 md:grid-cols-4" : "grid-cols-2")}>
      <label className={labelClass}>
        First name *
        <Input
          className="h-10 text-sm"
          placeholder="Rahul"
          value={firstName}
          onChange={(event) => handleNameChange("first", event.target.value)}
          required
        />
      </label>
      <label className={labelClass}>
        Last name
        <Input className="h-10 text-sm" placeholder="Sharma" value={lastName} onChange={(event) => handleNameChange("last", event.target.value)} />
      </label>
      <div className="min-w-0">
        <span className={cn(labelClass, "mb-1.5 block")}>Gender</span>
        <div className="grid grid-cols-3 gap-1 rounded-xl bg-muted/60 p-1" role="radiogroup" aria-label="Gender">
          {(["male", "female", "other"] as const).map((value) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={gender === value}
              onClick={() => setGender(value)}
              className={cn(
                "h-8 rounded-lg text-xs font-semibold capitalize transition-colors",
                gender === value ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {value === "other" ? "Other" : value === "male" ? "Male" : "Female"}
            </button>
          ))}
        </div>
      </div>
      <label className={labelClass}>
        Age *
        <Input
          className="h-10 text-sm"
          placeholder="28"
          type="number"
          min={0}
          max={120}
          inputMode="numeric"
          value={age}
          onChange={(event) => setAge(event.target.value)}
          required
        />
      </label>
      {isMinorAge(age) ? (
        <label className={cn(labelClass, wide ? "col-span-2 md:col-span-4" : "col-span-2")}>
          Parent or guardian (under 18) *
          <Input
            className="h-10 text-sm"
            placeholder="Parent or guardian name"
            value={guardianName}
            onChange={(event) => setGuardianName(event.target.value)}
            required
            aria-required
          />
        </label>
      ) : null}
    </section>
  );

  const doctorMeta = doctorMetaLine(currentDoctor) || "On duty today";
  const canPickDoctor = bookableDoctors.length > 1;
  // A few doctors: one tap each, always in view. Many: the dropdown below.
  const showDoctorChips = bookableDoctors.length > 1 && bookableDoctors.length <= 4;
  // Active doctors who cannot take a walk-in today, and why, so nobody wonders where they went.
  const notToday = doctors.filter(
    (doctor) => doctor.isActive && !bookableDoctors.some((row) => row.id === doctor.id) && !leaveDoctors.some((row) => row.id === doctor.id),
  );

  const doctorBlock = (
    <section className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
          <Stethoscope className="size-3.5 text-primary" />
          Doctor
        </p>
        {bookableDoctors.length > 0 ? (
          <div className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-2.5 py-1 text-primary-foreground">
            <span className="text-[9px] font-semibold uppercase tracking-wider opacity-80">Next</span>
            <span className="font-mono text-sm font-black leading-none">#{nextTokenNo}</span>
          </div>
        ) : null}
      </div>

      {!hasAnyDoctor ? (
        <div className="rounded-2xl border border-dashed border-border bg-muted/20 px-3.5 py-3.5">
          <p className="text-sm font-semibold text-foreground">No doctor yet</p>
          <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
            Add your first doctor to start issuing walk-in tokens.
          </p>
          {canAddDoctor ? (
            <Link
              href="/app/doctors/new"
              onClick={onCancel}
              className="mt-3 inline-flex h-10 w-fit items-center gap-1.5 rounded-xl bg-primary px-3.5 text-xs font-semibold text-primary-foreground"
            >
              <UserPlus className="size-3.5" />
              Add first doctor
            </Link>
          ) : (
            <p className="mt-2 text-[11px] font-medium text-warning">Ask the clinic owner to add a doctor.</p>
          )}
        </div>
      ) : bookableDoctors.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-muted/20 px-3.5 py-3.5">
          <p className="text-sm font-semibold text-foreground">No doctor has hours today</p>
          <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
            Add today in weekly hours
            {leaveDoctors.length > 0
              ? ` · on leave: ${leaveDoctors.map((doctor) => doctor.name).join(", ")}`
              : ""}
            .
          </p>
          {canAddDoctor ? (
            <Link
              href={doctorsHref}
              onClick={onCancel}
              className="mt-2 inline-block text-[11px] font-semibold text-primary underline-offset-2 hover:underline"
            >
              Open Doctors → weekly hours
            </Link>
          ) : null}
        </div>
      ) : (
        <>
          {showDoctorChips ? (
            <div className="grid grid-cols-2 gap-1.5" role="radiogroup" aria-label="Doctor for this visit">
              {bookableDoctors.map((doctor: Doctor) => {
                const on = doctor.id === selectedDoctorId;
                return (
                  <button
                    key={doctor.id}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => selectDoctor(doctor.id)}
                    className={cn(
                      "flex min-w-0 items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition-colors",
                      on ? "border-primary bg-primary/8 ring-1 ring-primary" : "border-border bg-card hover:border-primary/40",
                    )}
                  >
                    <span
                      className={cn(
                        "grid size-7 shrink-0 place-items-center rounded-lg text-[10px] font-bold",
                        on ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground",
                      )}
                    >
                      {doctorInitialsOf(doctor.name)}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-xs font-semibold text-foreground">{doctor.name}</span>
                      <span className="block truncate text-[10px] text-muted-foreground">{doctorMetaLine(doctor) || "Available today"}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          ) : null}
          <div ref={doctorMenuRef} className={cn("relative", showDoctorChips && "hidden")}>
            <button
              type="button"
              disabled={!canPickDoctor || showDoctorChips}
              aria-haspopup="listbox"
              aria-expanded={doctorMenuOpen}
              aria-label="Doctor for this visit"
              onClick={() => {
                if (!canPickDoctor || showDoctorChips) return;
                setDoctorMenuOpen((open) => !open);
              }}
              className={cn(
                "flex w-full items-center gap-3 rounded-2xl border bg-card px-3 py-2.5 text-left transition-colors",
                doctorMenuOpen
                  ? "border-primary ring-2 ring-primary/20"
                  : "border-border hover:border-border/90",
                canPickDoctor && !showDoctorChips ? "cursor-pointer" : "cursor-default",
              )}
            >
              {currentDoctor?.photoUrl ? (
                <img
                  src={currentDoctor.photoUrl}
                  alt=""
                  className="size-11 shrink-0 rounded-xl object-cover ring-1 ring-border/70"
                />
              ) : (
                <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-sm font-bold text-primary ring-1 ring-primary/15">
                  {doctorInitialsOf(currentDoctor?.name || "?")}
                </div>
              )}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-foreground">
                  {currentDoctor?.name || "Select doctor"}
                </span>
                <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">{doctorMeta}</span>
              </span>
              {canPickDoctor && !showDoctorChips ? (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-primary/10 px-2 py-1 text-[11px] font-semibold text-primary">
                  Change doctor
                  <ChevronDown className={cn("size-3.5 transition-transform", doctorMenuOpen && "rotate-180")} />
                </span>
              ) : null}
            </button>

            {doctorMenuOpen && canPickDoctor && !showDoctorChips ? (
              <ul
                role="listbox"
                aria-label="Choose doctor"
                className="absolute z-30 mt-1.5 max-h-64 w-full overflow-y-auto rounded-2xl border border-border bg-card p-1.5 shadow-lg"
              >
                {bookableDoctors.map((doctor: Doctor) => {
                  const active = doctor.id === selectedDoctorId;
                  const meta = doctorMetaLine(doctor) || "Available today";
                  return (
                    <li key={doctor.id} role="option" aria-selected={active}>
                      <button
                        type="button"
                        onClick={() => {
                          selectDoctor(doctor.id);
                          setDoctorMenuOpen(false);
                        }}
                        className={cn(
                          "flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors",
                          active ? "bg-primary/8" : "hover:bg-muted/60",
                        )}
                      >
                        {doctor.photoUrl ? (
                          <img
                            src={doctor.photoUrl}
                            alt=""
                            className="size-9 shrink-0 rounded-lg object-cover ring-1 ring-border/70"
                          />
                        ) : (
                          <div
                            className={cn(
                              "grid size-9 shrink-0 place-items-center rounded-lg text-[11px] font-bold",
                              active ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground",
                            )}
                          >
                            {doctorInitialsOf(doctor.name)}
                          </div>
                        )}
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-foreground">{doctor.name}</span>
                          <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">{meta}</span>
                        </span>
                        {active ? <Check className="size-4 shrink-0 text-primary" /> : null}
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : null}
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-xl border border-border/60 bg-muted/30 px-2.5 py-2 text-center">
              <p className="text-[10px] font-medium text-muted-foreground">In room</p>
              <p className="mt-0.5 truncate text-[11px] font-semibold text-foreground">
                {nowServing ? `#${nowServing.tokenNo}` : "Free"}
              </p>
            </div>
            <div className="rounded-xl border border-border/60 bg-muted/30 px-2.5 py-2 text-center">
              <p className="inline-flex items-center justify-center gap-1 text-[10px] font-medium text-muted-foreground">
                <Users className="size-3" />
                Waiting
              </p>
              <p className="mt-0.5 font-mono text-[11px] font-semibold text-foreground">{waitingPatients.length}</p>
            </div>
            <div className="rounded-xl border border-border/60 bg-muted/30 px-2.5 py-2 text-center">
              <p className="inline-flex items-center justify-center gap-1 text-[10px] font-medium text-muted-foreground">
                <Clock className="size-3" />
                Wait
              </p>
              <p className="mt-0.5 font-mono text-[11px] font-semibold text-foreground">~{estWait}m</p>
            </div>
          </div>

          {leaveDoctors.length > 0 || notToday.length > 0 ? (
            <p className="text-[10px] leading-relaxed text-muted-foreground">
              {leaveDoctors.length > 0 ? `On leave today: ${leaveDoctors.map((doctor) => doctor.name).join(", ")}. ` : ""}
              {notToday.length > 0 ? `No OPD hours today: ${notToday.map((doctor) => doctor.name).join(", ")}.` : ""}
              {notToday.length > 0 && canAddDoctor ? (
                <>
                  {" "}
                  <Link href={doctorsHref} onClick={onCancel} className="font-semibold text-primary hover:underline">
                    Set hours
                  </Link>
                </>
              ) : null}
            </p>
          ) : null}

          {currentDoctor ? (
            <p
              className={cn(
                "rounded-xl px-3 py-2 text-[11px]",
                walkInAllowed
                  ? doctorInOpd
                    ? "bg-primary/8 text-primary"
                    : "bg-warning/10 text-warning"
                  : "bg-destructive/10 text-destructive",
              )}
            >
              {walkInAllowed
                ? doctorInOpd
                  ? `Walk-in open · ${doctorHoursLabel}`
                  : `OPD hours ended · queue still active (${waitingPatients.length} waiting${nowServing ? " · in room" : ""}) — walk-ins still allowed`
                : walkInBlockedReason}
            </p>
          ) : null}
        </>
      )}
    </section>
  );

  const alerts = (
    <>
      {duplicateWaiting ? (
        <p className="flex items-start gap-2 rounded-xl bg-warning/10 px-3 py-2 text-xs text-foreground" role="alert">
          <AlertCircle className="mt-px size-3.5 shrink-0 text-warning" />
          <span>
            <b>{duplicateWaiting.patientName}</b>{" "}
            {duplicateWaiting.status === "in_consultation"
              ? `is with the doctor now (Token #${duplicateWaiting.tokenNo}).`
              : `already has Token #${duplicateWaiting.tokenNo} today.`}
          </span>
        </p>
      ) : null}
    </>
  );

  const paymentBlock = (
    <section className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold text-foreground">Payment</p>
        {paymentStatus !== "free" ? (
          (() => {
            const first = currentDoctor?.consultationFee ?? null;
            const follow = currentDoctor?.followUpFee ?? null;
            if (!first || !follow || first === follow) {
              return <span className="text-[11px] text-muted-foreground">{returningVisit ? "Follow-up visit" : "First visit"}</span>;
            }
            const other = consultationFee === String(follow) ? { label: "first-visit", amount: first } : { label: "follow-up", amount: follow };
            return (
              <button
                type="button"
                className="text-[11px] font-semibold text-primary underline-offset-2 hover:underline"
                onClick={() => setConsultationFee(String(other.amount))}
              >
                Use {other.label} fee {currencySymbol}
                {other.amount}
              </button>
            );
          })()
        ) : null}
      </div>

      <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Payment status">
        {(
          [
            { value: "paid", label: "Paid now", hint: "Cash · UPI", icon: Banknote, active: "border-success bg-success/10", iconOn: "text-success" },
            { value: "pending", label: "Pay later", hint: "Doctor collects", icon: Clock, active: "border-warning bg-warning/10", iconOn: "text-warning" },
            { value: "free", label: "Free", hint: "No charge", icon: HeartHandshake, active: "border-primary bg-primary/10", iconOn: "text-primary" },
          ] as const
        ).map((option) => {
          const active = paymentStatus === option.value;
          const Icon = option.icon;
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => {
                setPaymentStatus(option.value);
                if (option.value === "free") setConsultationFee("0");
                else if (consultationFee === "0" || consultationFee === "") {
                  setConsultationFee(doctorFeeSnapshot.doctorFee || "");
                }
                if (option.value === "paid") setPaymentMode(defaultPaymentMode);
              }}
              className={cn(
                "flex flex-col items-center gap-0.5 rounded-xl border-2 px-2 py-2.5 text-center transition-all",
                active ? option.active : "border-border/70 bg-card hover:bg-muted/40",
              )}
            >
              <Icon className={cn("size-4", active ? option.iconOn : "text-muted-foreground")} />
              <span className="text-xs font-bold text-foreground">{option.label}</span>
              <span className="hidden text-[10px] text-muted-foreground sm:block">{option.hint}</span>
            </button>
          );
        })}
      </div>

      {paymentStatus !== "free" ? (
        <div className="relative">
          <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-lg font-bold text-muted-foreground">{currencySymbol}</span>
          <input
            className="h-12 w-full rounded-xl border border-border bg-card pr-3 pl-9 font-mono text-xl font-bold tabular-nums text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
            type="number"
            min={0}
            inputMode="numeric"
            placeholder="Fee"
            aria-label={feeKind === "follow_up" ? "Follow-up fee" : "Consultation fee"}
            value={consultationFee}
            onChange={(event) => setConsultationFee(event.target.value)}
          />
        </div>
      ) : null}

      {paymentStatus === "paid" ? (
        <>
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-muted/60 p-1" role="radiogroup" aria-label="Payment method">
            {(
              [
                { value: "upi" as const, label: "UPI", icon: QrCode },
                { value: "cash" as const, label: "Cash", icon: Banknote },
              ]
            ).map((mode) => {
              const locked = !deskModes.includes(mode.value);
              const Icon = locked ? Lock : mode.icon;
              return (
                <button
                  key={mode.value}
                  type="button"
                  role="radio"
                  aria-checked={paymentMode === mode.value}
                  title={locked ? `${mode.label} needs the Pro plan` : mode.label}
                  onClick={() => selectPaymentMode(mode.value)}
                  className={cn(
                    "inline-flex h-9 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-colors",
                    paymentMode === mode.value ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
                    locked && "opacity-60",
                  )}
                >
                  <Icon className="size-3.5" />
                  {mode.label}
                </button>
              );
            })}
          </div>
          {paymentMode === "upi" && deskModes.includes("upi") ? (
            upiVpa ? (
              <div className="flex items-center gap-3 rounded-xl border border-border/80 bg-card p-3">
                <UpiQrCode upiPayUrl={upiPayUrl} size={120} emptyHint="Enter the fee to show the QR" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-foreground">Patient scans and pays</p>
                  <p className="font-mono text-lg font-bold tabular-nums">
                    {currencySymbol}
                    {Number.isFinite(feeAmount) ? feeAmount : 0}
                  </p>
                  <p className="truncate font-mono text-[11px] text-muted-foreground">{upiVpa}</p>
                </div>
              </div>
            ) : (
              <p className="rounded-xl border border-dashed border-border px-3 py-2 text-[11px] text-muted-foreground">
                No clinic UPI ID yet. Save it once in{" "}
                <Link href={settingsHref} onClick={onCancel} className="font-semibold text-primary underline-offset-2 hover:underline">
                  Settings → Payments
                </Link>
                .
              </p>
            )
          ) : null}
        </>
      ) : null}

      {paymentStatus === "pending" ? (
        <p className="text-[11px] text-muted-foreground">The doctor sees the fee as pending on their desk and marks it paid during the visit.</p>
      ) : null}
    </section>
  );

  const optionsBlock = (
    <section className="flex flex-col divide-y divide-border/70 rounded-2xl border border-border/80">
      <Toggle
        icon={<Siren className={cn("size-4", priority === "emergency" ? "text-destructive" : "text-muted-foreground")} />}
        title="Emergency"
        detail="Goes to the front of the line"
        checked={priority === "emergency"}
        onChange={(checked) => setPriority(checked ? "emergency" : "normal")}
        danger
      />
      <Toggle
        icon={<MessageCircle className={cn("size-4", consent ? "text-success" : "text-muted-foreground")} />}
        title="Send WhatsApp ticket"
        detail="Token number and live queue link"
        checked={consent}
        onChange={setConsent}
      />
      <div className="px-3 py-2.5">
        <button
          type="button"
          onClick={() => setShowVitals(!showVitals)}
          className="flex w-full items-center justify-between text-left text-xs font-semibold text-foreground"
          aria-expanded={showVitals}
        >
          <span>
            Vitals <span className="font-normal text-muted-foreground">(optional)</span>
          </span>
          <span className="text-primary">{showVitals ? "Hide" : "Add"}</span>
        </button>
        {showVitals ? (
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <label className={labelClass}>
              BP
              <div className="flex items-center gap-1">
                <Input className="h-9 text-center font-mono text-xs" placeholder="120" type="number" aria-label="Systolic blood pressure" value={bpSystolic} onChange={(e) => setBpSystolic(e.target.value)} />
                <span className="text-muted-foreground">/</span>
                <Input className="h-9 text-center font-mono text-xs" placeholder="80" type="number" aria-label="Diastolic blood pressure" value={bpDiastolic} onChange={(e) => setBpDiastolic(e.target.value)} />
              </div>
            </label>
            <label className={labelClass}>
              Pulse
              <Input className="h-9 text-center font-mono text-xs" placeholder="72" type="number" aria-label="Pulse" value={pulse} onChange={(e) => setPulse(e.target.value)} />
            </label>
            <label className={labelClass}>
              Weight kg
              <Input className="h-9 text-center font-mono text-xs" placeholder="65" type="number" step="0.1" aria-label="Weight in kilograms" value={weightKg} onChange={(e) => setWeightKg(e.target.value)} />
            </label>
            <label className={labelClass}>
              Temp °F
              <Input className="h-9 text-center font-mono text-xs" placeholder="98.6" type="number" step="0.1" aria-label="Temperature in Fahrenheit" value={tempF} onChange={(e) => setTempF(e.target.value)} />
            </label>
          </div>
        ) : null}
      </div>
    </section>
  );

  const issueBar = footerNode ?? (
    <div
      className={cn(
        "z-10 flex flex-col gap-2 border-t border-border/70 bg-card/95 pt-3 backdrop-blur sm:flex-row sm:items-center sm:justify-between",
        wide ? "border-t-0 pt-0" : "sticky bottom-0 -mx-1 px-1 pb-1",
      )}
    >
      <p className="text-[11px] text-muted-foreground">
        {collectingNow
          ? "Issuing the token records the payment as received."
          : `Token #${nextTokenNo} · about ${estWait} min wait`}
      </p>
      <div className={cn("flex w-full items-center justify-end gap-2", wide && "sm:w-auto")}>
        {onCancel ? (
          <Button type="button" variant="ghost" onClick={onCancel} className="h-10 text-xs font-semibold">
            Cancel
          </Button>
        ) : null}
        <Button
          type="submit"
          form="walk-in-form"
          disabled={mutation.isPending || !canIssue}
          loading={mutation.isPending}
          loadingText={`Issuing #${nextTokenNo}…`}
          className={cn("h-11 px-4 text-sm font-semibold", wide ? "min-w-[14rem]" : "min-w-0 flex-1 sm:min-w-[12rem] sm:flex-none")}
        >
          {issueLabel}
        </Button>
      </div>
    </div>
  );

  const phoneField = (
    <div className="relative">
      <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 font-mono text-xs font-semibold text-muted-foreground sm:text-sm">
        {phoneCountryCode}
      </span>
      <input
        id="walk-in-phone"
        className="h-11 w-full rounded-xl border border-border bg-background pr-3 pl-12 font-mono text-sm font-semibold tracking-wide text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 sm:h-12 sm:pl-14 sm:text-base"
        placeholder="98765 43210"
        maxLength={10}
        value={phone}
        inputMode="numeric"
        autoFocus
        autoComplete="off"
        onChange={(event) => handlePhoneChange(event.target.value)}
        required
        aria-label="WhatsApp number"
      />
    </div>
  );

  if (wide) {
    return (
      <form
        id="walk-in-form"
        className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-border/80 bg-card shadow-card"
        onSubmit={(event) => {
          event.preventDefault();
          submitWalkIn();
        }}
      >
        <div className="grid min-h-0 flex-1 grid-cols-1 content-start overflow-y-auto lg:content-stretch lg:grid-cols-[minmax(0,1.15fr)_minmax(320px,0.85fr)] lg:overflow-hidden">
          {/* Left — patient information */}
          <section className="flex flex-col gap-4 lg:min-h-0 border-b border-border/60 p-4 sm:p-5 lg:overflow-y-auto lg:border-r lg:border-b-0">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Patient</p>
              <p className="mt-0.5 text-sm font-semibold text-foreground">Registration details</p>
            </div>

            <div className="flex flex-col gap-2">
              <label htmlFor="walk-in-phone" className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                <MessageCircle className="size-3.5 text-success" />
                WhatsApp number
              </label>
              {phoneField}
              <PhonePatientLookup
                phone={phone}
                phoneCountryCode={phoneCountryCode}
                selectedPatientId={selectedPatientId}
                onSelect={handleLookupSelect}
                disabled={mutation.isPending}
                autoSelectSingle={!firstName.trim() && !lastName.trim()}
                preferPatientId={preferPatientId}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className={labelClass}>
                First name *
                <Input
                  className="h-11 text-sm"
                  placeholder="Rahul"
                  value={firstName}
                  onChange={(event) => handleNameChange("first", event.target.value)}
                  required
                />
              </label>
              <label className={labelClass}>
                Last name
                <Input
                  className="h-11 text-sm"
                  placeholder="Sharma"
                  value={lastName}
                  onChange={(event) => handleNameChange("last", event.target.value)}
                />
              </label>
              <div className="min-w-0">
                <span className={cn(labelClass, "mb-1.5 block")}>Gender</span>
                <div className="grid grid-cols-3 gap-1 rounded-xl bg-muted/60 p-1" role="radiogroup" aria-label="Gender">
                  {(["male", "female", "other"] as const).map((value) => (
                    <button
                      key={value}
                      type="button"
                      role="radio"
                      aria-checked={gender === value}
                      onClick={() => setGender(value)}
                      className={cn(
                        "h-10 rounded-lg text-xs font-semibold capitalize transition-colors",
                        gender === value ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {value === "other" ? "Other" : value === "male" ? "Male" : "Female"}
                    </button>
                  ))}
                </div>
              </div>
              <label className={labelClass}>
                Age *
                <Input
                  className="h-11 text-sm"
                  placeholder="28"
                  type="number"
                  min={0}
                  max={120}
                  inputMode="numeric"
                  value={age}
                  onChange={(event) => setAge(event.target.value)}
                  required
                />
              </label>
              {isMinorAge(age) ? (
                <label className={cn(labelClass, "col-span-2")}>
                  Parent or guardian (under 18) *
                  <Input
                    className="h-11 text-sm"
                    placeholder="Parent or guardian name"
                    value={guardianName}
                    onChange={(event) => setGuardianName(event.target.value)}
                    required
                    aria-required
                  />
                </label>
              ) : null}
            </div>

            {alerts}
            {optionsBlock}
          </section>

          {/* Right — doctor + payment */}
          <aside className="flex flex-col bg-muted/15 lg:min-h-0 lg:overflow-hidden">
            <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4 sm:p-5">
              {doctorBlock}
              {paymentBlock}
            </div>
            <div className="shrink-0 border-t border-border/70 bg-card/90 px-4 py-3 sm:px-5">
              {issueBar}
            </div>
          </aside>
        </div>
      </form>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <form
        id="walk-in-form"
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          submitWalkIn();
        }}
      >
        <section className="flex flex-col gap-2">
          <label htmlFor="walk-in-phone" className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
            <MessageCircle className="size-3.5 text-success" />
            WhatsApp number
          </label>
          {phoneField}
          <PhonePatientLookup
            phone={phone}
            phoneCountryCode={phoneCountryCode}
            selectedPatientId={selectedPatientId}
            onSelect={handleLookupSelect}
            disabled={mutation.isPending}
            autoSelectSingle={!firstName.trim() && !lastName.trim()}
            preferPatientId={preferPatientId}
          />
        </section>
        {patientFields}
        {doctorBlock}
        {alerts}
        {paymentBlock}
        {optionsBlock}
        {issueBar}
      </form>
    </div>
  );
}

function Toggle({
  icon,
  title,
  detail,
  checked,
  onChange,
  danger = false,
}: {
  icon: React.ReactNode;
  title: string;
  detail: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  danger?: boolean;
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 px-3 py-2.5">
      <span className="flex min-w-0 items-center gap-2.5">
        {icon}
        <span className="min-w-0">
          <span className="block text-xs font-semibold text-foreground">{title}</span>
          <span className="block truncate text-[11px] text-muted-foreground">{detail}</span>
        </span>
      </span>
      <input type="checkbox" className="peer sr-only" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <span
        aria-hidden
        className={cn(
          "relative h-6 w-11 shrink-0 rounded-full bg-muted transition-colors after:absolute after:top-0.5 after:left-0.5 after:size-5 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:after:translate-x-5 peer-focus-visible:ring-2 peer-focus-visible:ring-primary/40",
          danger ? "peer-checked:bg-destructive" : "peer-checked:bg-success",
        )}
      />
    </label>
  );
}
