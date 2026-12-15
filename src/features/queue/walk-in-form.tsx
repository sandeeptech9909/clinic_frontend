"use client";

import { Input, labelClass } from "@/components/ui/field";
import { BirthDateField, ageFromBirthDate } from "@/features/patients/birth-date-field";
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
  updateAppointmentStatus,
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
import { DoctorSelect } from "@/components/ui/doctor-select";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, Banknote, Clock, HeartHandshake, Lock, MessageCircle, QrCode, Siren, Stethoscope, UserPlus, Users } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

function doctorMetaLine(doctor: Doctor | undefined) {
  if (!doctor) return "";
  // Off duty closes online booking only; the desk can still add walk-ins, so say it here.
  return [doctor.onDuty === false ? "Off duty" : null, doctor.specialty, doctor.roomNumber ? `Room ${doctor.roomNumber}` : null].filter(Boolean).join(" · ");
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
  seeNow = false,
}: {
  /** Solo doctor's "See now": the patient goes straight into the room instead of the line. */
  seeNow?: boolean;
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
    priority: ApptPriority;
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
  // UPI first only when the clinic has a UPI ID to show; otherwise the desk takes cash.
  const defaultPaymentMode: PaymentMode = deskModes.includes("upi") && clinic?.deskUpiVpa?.trim() ? "upi" : "cash";
  const today = getClinicToday(timezone);

  // Walk-in list: active + has today's hours + not on leave (onDuty not required).
  // A doctor login adds walk-ins to its own queue only (the API refuses other doctors' queues).
  const ownDoctorId = session.data?.role === "doctor" ? (session.data.doctorId ?? null) : null;
  const bookableDoctors: Doctor[] = useMemo(
    () => doctorsForWalkInOnDate(doctors, today).filter((doctor) => !ownDoctorId || doctor.id === ownDoctorId),
    [doctors, today, ownDoctorId],
  );
  const leaveDoctors: Doctor[] = useMemo(
    () => doctorsOnLeaveOnDate(doctors, today),
    [doctors, today],
  );
  const hasAnyDoctor = doctors.some((doctor) => doctor.isActive);
  const canAddDoctor = session.data?.role === "owner";

  // Doctor selection state: defaults to 1 bookable doctor if only 1 exists, or defaultDoctorId
  const [selectedDoctorId, setSelectedDoctorId] = useState(() => {
    const bookable = doctorsForWalkInOnDate(doctors, today).filter((doctor) => !ownDoctorId || doctor.id === ownDoctorId);
    if (bookable.length === 1) return bookable[0].id;
    if (defaultDoctorId && bookable.some((d: Doctor) => d.id === defaultDoctorId)) return defaultDoctorId;
    return bookable[0]?.id || "";
  });

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [gender, setGender] = useState<"male" | "female" | "other">("male");
  const [phone, setPhone] = useState("");
  const [age, setAge] = useState("");
  // Optional: picking the birth date fills the age (and keeps it right for a baby under a year).
  const [birthDate, setBirthDate] = useState("");
  const [address, setAddress] = useState("");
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
  const clinicId = clinic?.id || "";

  const wasOpenRef = useRef(false);
  const paymentModePickedRef = useRef(false);

  // Reset form + payment gates only when the surface becomes active — not on doctors refetch mid-UPI.
  useEffect(() => {
    const justOpened = active && !wasOpenRef.current;
    wasOpenRef.current = active;
    if (!justOpened) return;
    paymentModePickedRef.current = false;
    setError("");
    setFirstName("");
    setLastName("");
    setGender("male");
    setPhone((initialPhone ?? "").replace(/\D/g, "").slice(-10));
    setAge("");
    setBirthDate("");
    setAddress("");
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

  // Fetch live queue for the selected doctor to identify existing visits
  const todayQueue = useQuery({
    ...queueQuery(selectedDoctorId, today),
    enabled: active && Boolean(selectedDoctorId && today),
    refetchInterval: 15000,
  });
  const waitingPatients = useMemo(() => todayQueue.data?.waiting ?? [], [todayQueue.data?.waiting]);
  const nowServing = todayQueue.data?.nowServing ?? null;
  const ahead = waitingPatients.filter(row => !row.isHold && (
    priority === "normal" || row.priority === "emergency" || (priority === "high" && row.priority === "high")
  )).length;
  const emergency = priority === "emergency";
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

  const checkIn = useMutation({
    mutationFn: (card: QueueCard) => updateAppointmentStatus(card.id, "arrived", "booked"),
    onSuccess: async (_, card) => {
      setDesk({ doctorId: card.doctorId || selectedDoctorId, date: today });
      await invalidateDeskQueries(queryClient);
      onCancel?.();
      onCreated?.({ ...card, status: "arrived" }, currentDoctor?.name || "Doctor");
    },
    onError: (reason) => setError(messageOf(reason)),
  });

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
        address: address.trim() === (selectedPatient?.address ?? "") ? undefined : address.trim() || null,
        birthDate: birthDate && ageFromBirthDate(birthDate) ? birthDate : null,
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
        ...(seeNow ? { seeNow: true } : {}),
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
        position: seeNow ? 0 : ahead + Number(Boolean(nowServing)),
        caseId: res.caseId,
        patientAddress: address.trim() || null,
        waitLabel: null,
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
    setBirthDate("");
      setAddress("");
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

  const estWait = (ahead + Number(Boolean(nowServing))) * (currentDoctor?.avgConsultMinutes || 8);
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
          // Do not put a token number here — appointment is created only after Add to queue.
          note: `${clinic?.name || "Clinic"} OPD`,
        })
      : null;
  // "Paid now": the issue button itself says what was received ("Cash ₹200 received · Issue #4").
  const roomBusy = seeNow && !!nowServing;
  const canIssue = !duplicateWaiting && !checkIn.isPending && !roomBusy && Boolean(selectedDoctorId) && bookableDoctors.length > 0 && walkInAllowed;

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
    // 0 is a real age: a baby under a year.
    if (parseAgeYears(age) === null) {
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
        `${duplicateWaiting.patientName} already has queue number #${duplicateWaiting.tokenNo} today. Use the existing visit.`,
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
    setBirthDate("");
      setAddress("");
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
    setBirthDate("");
      setAddress("");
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
    setBirthDate("");
        setAddress("");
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
    setBirthDate(fields.birthDate);
    setAddress(patient.address ?? "");
    setGuardianName(fields.guardianName);
  }

  function submitWalkIn() {
    if (roomBusy) return;
    if (!validatePatientStep()) return;
    if (paymentStatus === "paid" && (!Number.isFinite(feeAmount) || feeAmount <= 0)) {
      setError("Enter the fee collected, or choose Pay later or Free.");
      return;
    }
    if (paymentMode === "upi" && paymentStatus === "paid" && !upiVpa) {
      setError("The clinic owner needs to save a UPI ID before you can collect by UPI.");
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

  const regularLabel = seeNow
    ? `See now · #${nextTokenNo}`
    : collectingNow
    ? `${paymentMode === "upi" ? "UPI" : "Cash"} ${currencySymbol}${feeAmount} received · Issue #${nextTokenNo}`
    : paymentStatus === "pending"
      ? `Add to queue · #${nextTokenNo} · Pay later`
      : paymentStatus === "free"
        ? `Add to queue · #${nextTokenNo} · Free`
        : `Add to queue · #${nextTokenNo}`;

  const issueLabel = priority === "normal" ? regularLabel
    : (emergency ? "Emergency" : "High priority") + " · " +
      (collectingNow ? regularLabel : (seeNow ? "See now" : "Add to queue") + " · #" + nextTokenNo);
  const footerNode = footer?.({
    priority,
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
      <BirthDateField value={birthDate} onChange={(next, years) => {
        setBirthDate(next);
        if (years !== null) setAge(String(years));
      }} className="h-10" />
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
          onChange={(event) => {
            setAge(event.target.value);
            setBirthDate("");
          }}
          required
        />
      </label>
      <label className={cn(labelClass, "col-span-full")}>
        Patient address (optional)
        <Input className="h-10 text-sm" value={address} onChange={e => setAddress(e.target.value)} maxLength={240} placeholder="House, street, area, city and PIN code" />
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
            <span className="text-sm font-bold leading-none tabular-nums">#{nextTokenNo}</span>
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
            {canAddDoctor ? "Add today in weekly hours" : "Book a later day, or ask the owner to add today in weekly hours"}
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
          <DoctorSelect
            label="Doctor for this visit"
            value={selectedDoctorId || null}
            onChange={selectDoctor}
            options={bookableDoctors.map((doctor: Doctor) => ({
              id: doctor.id,
              name: doctor.name,
              meta: doctorMetaLine(doctor) || "Available today",
              photoUrl: doctor.photoUrl,
            }))}
          />

          {currentDoctor?.onDuty === false ? (
            <p className="rounded-lg bg-warning/10 px-3 py-2 text-[12px] text-warning">
              <span className="font-semibold">{currentDoctor.name} is off duty.</span> Online booking is closed. A walk-in joins the queue and is called in once they go on duty.
            </p>
          ) : null}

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
              <p className="mt-0.5 text-[13px] font-semibold tabular-nums text-foreground">{waitingPatients.length}</p>
            </div>
            <div className="rounded-xl border border-border/60 bg-muted/30 px-2.5 py-2 text-center">
              <p className="inline-flex items-center justify-center gap-1 text-[10px] font-medium text-muted-foreground">
                <Clock className="size-3" />
                {priority === "normal" ? "Wait" : "Priority"}
              </p>
              <p className="mt-0.5 text-[13px] font-semibold tabular-nums text-foreground">{emergency ? "Emergency" : priority === "high" ? "High" : `~${estWait} min`}</p>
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
              ? `is with the doctor now (queue number #${duplicateWaiting.tokenNo}).`
              : `already has queue number #${duplicateWaiting.tokenNo} today.`}
            {duplicateWaiting.status === "booked" && !seeNow && !duplicateWaiting.isHold ? (
              selectedPatientId === duplicateWaiting.patientId ? (
                <Button type="button" className="mt-2 block" disabled={mutation.isPending || checkIn.isPending}
                  onClick={() => checkIn.mutate(duplicateWaiting)}>
                  Check in existing token #{duplicateWaiting.tokenNo}
                </Button>
              ) : " Select the matching patient to check in."
            ) : null}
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
            className="h-12 w-full rounded-xl border border-border bg-card pr-3 pl-9 text-[17px] font-semibold tabular-nums text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
            type="number"
            min={0}
            inputMode="numeric"
            placeholder="Fee amount"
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
                  <p className="text-lg font-bold tabular-nums">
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

  const priorityPicker = (
    <fieldset className="min-w-0 space-y-2" disabled={mutation.isPending}>
      <legend className="text-xs font-semibold">Queue priority</legend>
      <div className="grid grid-cols-3 gap-1 rounded-xl bg-muted/70 p-1">
        {(["normal", "high", "emergency"] as const).map(level => (
          <label key={level} className={cn(
            "flex min-h-10 cursor-pointer items-center justify-center gap-1 rounded-lg px-1 text-center text-xs font-semibold has-[:focus-visible]:ring-2",
            priority !== level ? "text-muted-foreground hover:bg-card/70" :
              level === "emergency" ? "bg-destructive text-white" : level === "high" ? "bg-warning/20 text-foreground" : "bg-card text-primary shadow-sm",
          )}>
            <input className="sr-only" type="radio" name="walk-in-priority" value={level}
              checked={priority === level} onChange={() => setPriority(level)} />
            {level === "emergency" && <Siren aria-hidden className="hidden size-4 sm:block" />}
            {level === "normal" ? "Normal" : level === "high" ? "High" : "Emergency"}
          </label>
        ))}
      </div>
      {priority !== "normal" && (
        <p role="status" className={cn("rounded-lg px-3 py-2 text-xs font-medium",
          emergency ? "bg-destructive/10 text-destructive" : "bg-warning/10 text-foreground")}>
          {emergency ? "Alert the doctor directly. This patient goes ahead of normal and high-priority visits."
            : "Ahead of normal visits, after emergencies."}
          {nowServing && !seeNow ? " The current consultation continues." : ""}
        </p>
      )}
    </fieldset>
  );

  const optionsBlock = (
    <section className="flex flex-col divide-y divide-border/70 rounded-2xl border border-border/80">
      <Toggle
        icon={<MessageCircle className={cn("size-4", consent ? "text-success" : "text-muted-foreground")} />}
        title="Send queue number on WhatsApp"
        detail="With a live link to follow the line"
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
                <Input className="h-9 text-center text-xs tabular-nums" placeholder="120" type="number" aria-label="Systolic blood pressure" value={bpSystolic} onChange={(e) => setBpSystolic(e.target.value)} />
                <span className="text-muted-foreground">/</span>
                <Input className="h-9 text-center text-xs tabular-nums" placeholder="80" type="number" aria-label="Diastolic blood pressure" value={bpDiastolic} onChange={(e) => setBpDiastolic(e.target.value)} />
              </div>
            </label>
            <label className={labelClass}>
              Pulse
              <Input className="h-9 text-center text-xs tabular-nums" placeholder="72" type="number" aria-label="Pulse" value={pulse} onChange={(e) => setPulse(e.target.value)} />
            </label>
            <label className={labelClass}>
              Weight kg
              <Input className="h-9 text-center text-xs tabular-nums" placeholder="65" type="number" step="0.1" aria-label="Weight in kilograms" value={weightKg} onChange={(e) => setWeightKg(e.target.value)} />
            </label>
            <label className={labelClass}>
              Temp °F
              <Input className="h-9 text-center text-xs tabular-nums" placeholder="98.6" type="number" step="0.1" aria-label="Temperature in Fahrenheit" value={tempF} onChange={(e) => setTempF(e.target.value)} />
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
        {wide && currentDoctor ? <strong className="text-foreground">{currentDoctor.name} · </strong> : null}
        {roomBusy ? "The doctor is with a patient. Finish that visit first." : collectingNow
          ? "Issuing the token records the payment as received."
          : emergency ? "Emergency priority" : `Queue number #${nextTokenNo} · about ${estWait} min wait`}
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
          className={cn("h-11 px-4 text-sm font-semibold", emergency && "bg-destructive text-white hover:bg-destructive/90", wide ? "w-full min-w-0 sm:w-auto sm:min-w-[14rem]" : "min-w-0 flex-1 sm:min-w-[12rem] sm:flex-none")}
        >
          {issueLabel}
        </Button>
      </div>
    </div>
  );

  const phoneField = (
    <div className="relative">
      <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-xs font-semibold text-muted-foreground sm:text-sm">
        {phoneCountryCode}
      </span>
      <input
        id="walk-in-phone"
        className="h-11 w-full rounded-xl border border-border bg-background pr-3 pl-12 text-sm font-semibold tracking-wide tabular-nums text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 sm:h-12 sm:pl-14 sm:text-base"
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
          <section className="flex flex-col gap-4 lg:min-h-0 border-b border-border/60 p-3 sm:p-3.5 lg:overflow-y-auto lg:border-r lg:border-b-0">
            <div>
              <h2 className="text-[15px] font-semibold text-foreground">{seeNow ? "Start a consultation" : "New walk-in"}</h2>
              <p className="mt-0.5 text-[12.5px] text-muted-foreground">Enter a mobile number to find a returning patient.</p>
            </div>

            {priorityPicker}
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
              <BirthDateField value={birthDate} onChange={(next, years) => {
                setBirthDate(next);
                if (years !== null) setAge(String(years));
              }} className="h-11" />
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
                  onChange={(event) => {
            setAge(event.target.value);
            setBirthDate("");
          }}
                  required
                />
              </label>
              <label className={cn(labelClass, "col-span-full")}>
                Patient address (optional)
                <Input className="h-11 text-sm" value={address} onChange={e => setAddress(e.target.value)} maxLength={240} placeholder="House, street, area, city and PIN code" />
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
            <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3 sm:p-3.5">
              {doctorBlock}
              {paymentBlock}
            </div>
          </aside>
        </div>
        <div className="shrink-0 border-t border-border bg-card px-4 py-2 sm:px-5 sm:py-3">{issueBar}</div>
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
        {priorityPicker}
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
