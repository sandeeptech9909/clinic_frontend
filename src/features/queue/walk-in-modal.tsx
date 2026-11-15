"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { useDesk } from "@/api/desk/desk";
import { invalidateDeskQueries } from "@/api/desk/invalidate";
import { ApiError } from "@/api/client";
import { doctorsAvailableOnDate, doctorsOnLeaveOnDate, type Doctor } from "@/api/doctors/doctors.api";
import {
  addWalkIn,
  queueQuery,
  type ApptPriority,
  type PaymentMode,
  type PaymentStatus,
  type QueueCard,
} from "@/api/queue/queue.api";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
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
import { getClinicToday } from "@/lib/dates";
import { WhatsAppTicketStatus } from "@/features/settings/whatsapp-ticket-status";
import { UpiQrCode } from "@/components/queue/upi-qr-code";
import { buildUpiPayUrl } from "@/lib/upi-pay";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, CheckCircle2, CreditCard, Lock, MessageCircle, QrCode } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";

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
 */
function feeStateFromDoctor(
  doctor: Doctor | undefined,
  returning: boolean,
): {
  hasFee: boolean;
  fee: string;
  paymentStatus: PaymentStatus;
  kind: "first" | "follow_up" | null;
} {
  if (!doctor) {
    return { hasFee: false, fee: "", paymentStatus: "pending", kind: null };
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
    return { hasFee: false, fee: "", paymentStatus: "pending", kind: null };
  }
  if (amount <= 0) {
    return { hasFee: true, fee: "0", paymentStatus: "free", kind };
  }
  // Start as pending — desk chooses Paid only after (or while) collecting. Token is not created until Issue Token.
  return { hasFee: true, fee: String(amount), paymentStatus: "pending", kind };
}

function doctorHasFeeSchedule(doctor: Doctor | undefined): boolean {
  if (!doctor) return false;
  return (
    (doctor.consultationFee != null && Number.isFinite(doctor.consultationFee)) ||
    (doctor.followUpFee != null && Number.isFinite(doctor.followUpFee))
  );
}

export function WalkInModal({
  open,
  doctors,
  defaultDoctorId,
  onClose,
  onCreated,
}: {
  open: boolean;
  doctors: Doctor[];
  defaultDoctorId?: string;
  onClose: () => void;
  onCreated?: (card: QueueCard, doctorName: string) => void;
}) {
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
    allowDeskCard: clinic?.allowDeskCard,
  });
  const today = getClinicToday(timezone);

  // Active doctors who are not on leave today
  const activeDoctors: Doctor[] = useMemo(
    () => doctorsAvailableOnDate(doctors, today),
    [doctors, today],
  );
  const leaveDoctors: Doctor[] = useMemo(
    () => doctorsOnLeaveOnDate(doctors, today),
    [doctors, today],
  );

  // Doctor selection state: defaults to 1 doctor if only 1 exists, or defaultDoctorId
  const [selectedDoctorId, setSelectedDoctorId] = useState(() => {
    const bookable = doctorsAvailableOnDate(doctors, today);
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
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>("pending");
  const [paymentMode, setPaymentMode] = useState<PaymentMode>("cash");
  const [paymentConfirmed, setPaymentConfirmed] = useState(false);
  /** 1 = patient details, 2 = priority + fee + payment QR */
  const [step, setStep] = useState<1 | 2>(1);
  const [showVitals, setShowVitals] = useState(false);
  const [bpSystolic, setBpSystolic] = useState("");
  const [bpDiastolic, setBpDiastolic] = useState("");
  const [pulse, setPulse] = useState("");
  const [weightKg, setWeightKg] = useState("");
  const [tempF, setTempF] = useState("");
  const [spo2, setSpo2] = useState("");
  const [error, setError] = useState("");
  const clinicId = clinic?.id || "";

  const wasOpenRef = useRef(false);

  // Reset form + payment gates only when the modal opens — not on doctors refetch mid-UPI.
  useEffect(() => {
    const justOpened = open && !wasOpenRef.current;
    wasOpenRef.current = open;
    if (!justOpened) return;
    setError("");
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
    setShowVitals(false);
    setBpSystolic("");
    setBpDiastolic("");
    setPulse("");
    setWeightKg("");
    setTempF("");
    setSpo2("");
    setPaymentConfirmed(false);
    setPaymentMode("cash");
    setStep(1);
    let nextDoctorId = "";
    if (activeDoctors.length === 0) {
      nextDoctorId = "";
    } else if (defaultDoctorId && activeDoctors.some((d: Doctor) => d.id === defaultDoctorId)) {
      nextDoctorId = defaultDoctorId;
    } else {
      nextDoctorId = activeDoctors[0]?.id || "";
    }
    setSelectedDoctorId(nextDoctorId);
    const fee = feeStateFromDoctor(activeDoctors.find((d) => d.id === nextDoctorId), false);
    setConsultationFee(fee.fee);
    setPaymentStatus(fee.paymentStatus);
  }, [open, clinicId, defaultDoctorId, activeDoctors]);

  // Keep selection valid while open — do not force defaultDoctorId on every render (blocks switching).
  useEffect(() => {
    if (!open) return;
    setSelectedDoctorId((current) => {
      if (activeDoctors.length === 0) return "";
      if (current && activeDoctors.some((d: Doctor) => d.id === current)) return current;
      if (defaultDoctorId && activeDoctors.some((d: Doctor) => d.id === defaultDoctorId)) {
        return defaultDoctorId;
      }
      return activeDoctors[0]?.id || "";
    });
  }, [open, defaultDoctorId, activeDoctors]);

  const currentDoctor = useMemo(
    () => activeDoctors.find((d: Doctor) => d.id === selectedDoctorId) || activeDoctors[0],
    [activeDoctors, selectedDoctorId],
  );
  const returningVisit = isReturningVisit(selectedPatient, forceNewPatient);
  /** The doctor has a fee on file (shown in the doctor picker). */
  const feeOnFile = doctorHasFeeSchedule(currentDoctor);
  // Payment is always asked before the token: pay later, paid (cash / UPI / card), or free.
  // A doctor without a fee on file still gets the step, with the amount typed in.
  const hasConsultFee = true;
  const feeKind = feeStateFromDoctor(currentDoctor, returningVisit).kind;

  function applyFeeFor(doctor: Doctor | undefined, returning: boolean) {
    const fee = feeStateFromDoctor(doctor, returning);
    setConsultationFee(fee.fee);
    setPaymentStatus(fee.paymentStatus);
    setPaymentConfirmed(false);
  }

  function selectDoctor(doctorId: string) {
    setSelectedDoctorId(doctorId);
    applyFeeFor(
      activeDoctors.find((d) => d.id === doctorId),
      isReturningVisit(selectedPatient, forceNewPatient),
    );
    setPaymentMode("cash");
    setError("");
  }

  // When number lookup picks / clears a patient, switch first-visit ↔ follow-up rate.
  useEffect(() => {
    if (!open) return;
    applyFeeFor(currentDoctor, returningVisit);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when visit type or doctor fee schedule changes
  }, [
    open,
    selectedDoctorId,
    returningVisit,
    currentDoctor?.id,
    currentDoctor?.consultationFee,
    currentDoctor?.followUpFee,
  ]);

  // Fetch live queue for the selected doctor to coordinate slots and avoid conflicts
  const todayQueue = useQuery({
    ...queueQuery(selectedDoctorId, today),
    enabled: open && Boolean(selectedDoctorId && today),
    refetchInterval: false,
  });
  const waitingPatients = useMemo(() => todayQueue.data?.waiting ?? [], [todayQueue.data?.waiting]);
  const nowServing = todayQueue.data?.nowServing ?? null;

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
            ? deskModes.includes(paymentMode)
              ? paymentMode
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
      setPaymentMode("cash");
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

      onClose();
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
  const digitalCollect =
    collectingNow && (paymentMode === "upi" || paymentMode === "card");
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
  // Paid (any mode) needs an explicit "Payment received" tap before the visit is created.
  const canIssue =
    Boolean(selectedDoctorId) &&
    activeDoctors.length > 0 &&
    (!collectingNow || paymentConfirmed);

  function validatePatientStep(): boolean {
    if (!firstName.trim()) {
      setError("First name is required");
      return false;
    }
    if (cleanPhone.length !== 10) {
      setError("Please enter a valid 10-digit WhatsApp mobile number");
      return false;
    }
    if (!selectedDoctorId) {
      setError("Please select a doctor for this consultation");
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

  function selectPaymentMode(mode: PaymentMode) {
    if (!deskModes.includes(mode)) {
      if (mode === "card") {
        setError("Card / POS records need the Pro plan.");
      } else if (mode === "upi") {
        setError("UPI needs the Pro plan.");
      } else {
        setError("That payment mode is not on this clinic plan.");
      }
      return;
    }
    setError("");
    setPaymentMode(mode);
    setPaymentConfirmed(false);
  }

  const patientSummaryName = `${firstName.trim()} ${lastName.trim()}`.trim() || "Patient";

  return (
    <Modal
      open={open}
      title={step === 1 ? "Register Walk-in" : "Collect payment"}
      description={
        step === 1
          ? "Step 1 of 2 — doctor and patient details"
          : hasConsultFee
            ? "Step 2 of 2 — collect consult charge, then issue the token"
            : "Step 2 of 2 — confirm priority, then issue the token"
      }
      onClose={onClose}
      size="lg"
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-center text-[11px] text-muted-foreground sm:text-left">
            {step === 2 && collectingNow && paymentConfirmed
              ? "Payment received — tap Issue Token to create the visit"
              : step === 2 && collectingNow && !paymentConfirmed
                ? paymentMode === "upi"
                  ? "Patient pays on QR → Payment received → then Issue Token (creates visit)"
                  : paymentMode === "card"
                    ? "Card on POS → Payment received → then Issue Token (creates visit)"
                    : "Collect cash → Payment received → then Issue Token (creates visit)"
                : step === 2 && paymentStatus === "pending" && hasConsultFee
                  ? `Pay later · next token will be #${nextTokenNo} · ~${estWait} mins`
                  : `Next token #${nextTokenNo} · Est. wait ~${estWait} mins`}
          </p>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            {step === 2 ? (
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setStep(1);
                  setError("");
                }}
                className="h-10 text-xs font-semibold"
              >
                Back
              </Button>
            ) : (
              <Button type="button" variant="ghost" onClick={onClose} className="h-10 text-xs font-semibold">
                Cancel
              </Button>
            )}
            {step === 1 ? (
              <Button
                type="button"
                onClick={() => {
                  if (!validatePatientStep()) return;
                  setStep(2);
                }}
                disabled={!selectedDoctorId || activeDoctors.length === 0}
                className="h-10 min-w-[11rem] px-5 text-xs font-semibold"
              >
                {hasConsultFee ? "Continue to payment" : "Continue"}
              </Button>
            ) : (
              <Button
                type="submit"
                form="walk-in-form"
                disabled={mutation.isPending || !canIssue}
                loading={mutation.isPending}
                loadingText={`Issuing #${nextTokenNo}…`}
                className="h-10 min-w-[11rem] px-5 text-xs font-semibold"
              >
                Issue Token #{nextTokenNo}
              </Button>
            )}
          </div>
        </div>
      }
    >
      <form
        id="walk-in-form"
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (step === 1) {
            if (!validatePatientStep()) return;
            setStep(2);
            return;
          }
          if (!validatePatientStep()) return;
          if (collectingNow && !paymentConfirmed) {
            setError(
              paymentMode === "upi"
                ? "Ask the patient to pay on the UPI QR, then tap Payment received — token is created after that."
                : paymentMode === "card"
                  ? "Complete the card swipe on your POS, then tap Payment received — token is created after that."
                  : "Collect cash, then tap Payment received — token is created after that.",
            );
            return;
          }
          if (paymentStatus === "paid" && (!Number.isFinite(feeAmount) || feeAmount <= 0)) {
            setError("Enter the fee collected, or choose Pay later or Free.");
            return;
          }
          if (paymentMode === "upi" && paymentStatus === "paid" && !upiVpa) {
            setError("Set the clinic UPI ID in Settings before collecting UPI.");
            return;
          }
          setError("");
          mutation.mutate();
        }}
      >
        <div className="flex items-center gap-2" aria-label="Walk-in steps">
          <span
            className={cn(
              "inline-flex h-7 items-center rounded-full px-2.5 text-[11px] font-bold",
              step === 1 ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground",
            )}
          >
            1 · Patient
          </span>
          <span className="h-px flex-1 bg-border" aria-hidden />
          <span
            className={cn(
              "inline-flex h-7 items-center rounded-full px-2.5 text-[11px] font-bold",
              step === 2 ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground",
            )}
          >
            2 · Payment
          </span>
        </div>
        {step === 1 ? (
          <>
        {leaveDoctors.length > 0 && activeDoctors.length > 0 ? (
          <div className="flex items-start gap-2 rounded-xl border border-warning/30 bg-warning/10 p-3 text-xs text-warning">
            <AlertCircle className="mt-0.5 size-4 shrink-0 text-warning" />
            <p>
              <span className="font-semibold">
                {leaveDoctors.length === 1
                  ? `${leaveDoctors[0].name} is on leave today`
                  : `${leaveDoctors.map((d) => d.name).join(", ")} are on leave today`}
              </span>
              <span className="text-[11px] text-warning/80">
                {" "}
                — hidden from the walk-in doctor list.
              </span>
            </p>
          </div>
        ) : null}

        <section className="flex flex-col gap-3 rounded-2xl border border-primary/30 bg-primary/10 p-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <label className="text-[11px] font-semibold uppercase tracking-wide text-primary" htmlFor="walk-in-doctor">
              Doctor for this visit *
            </label>
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary font-mono text-xs font-bold text-white">
                Dr
              </div>
              {activeDoctors.length === 0 ? (
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-warning">No doctor on duty today</p>
                  <p className="truncate text-[11px] text-muted-foreground">
                    Mark a doctor on duty, or clear leave, to issue a token
                  </p>
                </div>
              ) : (
                <div className="min-w-0 flex-1">
                  <select
                    id="walk-in-doctor"
                    value={selectedDoctorId}
                    onChange={(e) => selectDoctor(e.target.value)}
                    className="field h-10 w-full text-xs font-semibold text-foreground"
                    aria-label="Select doctor for walk-in"
                    required
                  >
                    {activeDoctors.length > 1 ? (
                      <option value="" disabled>
                        Select doctor…
                      </option>
                    ) : null}
                    {activeDoctors.map((doc: Doctor) => {
                      const feeBits: string[] = [];
                      if (doc.consultationFee != null) feeBits.push(`first ₹${doc.consultationFee}`);
                      if (doc.followUpFee != null) feeBits.push(`follow-up ₹${doc.followUpFee}`);
                      return (
                        <option key={doc.id} value={doc.id}>
                          {doc.name} — {doc.specialty || "OPD"}
                          {doc.roomNumber ? ` · Chamber ${doc.roomNumber}` : ""}
                          {feeBits.length ? ` · ${feeBits.join(" · ")}` : " · fee not set"}
                        </option>
                      );
                    })}
                  </select>
                  <p className="mt-1 truncate text-[11px] text-muted-foreground">
                    {currentDoctor?.specialty || "General OPD"} · ~{currentDoctor?.avgConsultMinutes || 8} min/patient
                    {feeOnFile
                      ? [
                          currentDoctor?.consultationFee != null
                            ? ` · first ₹${currentDoctor.consultationFee}`
                            : "",
                          currentDoctor?.followUpFee != null
                            ? ` · follow-up ₹${currentDoctor.followUpFee}`
                            : "",
                        ].join("")
                      : " · no fee set (collect later)"}
                  </p>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 sm:justify-end">
            <div className="min-w-0 text-[11px] sm:text-right">
              <p className="text-muted-foreground">
                In room{" "}
                <span className="font-mono font-semibold text-foreground">
                  {nowServing ? `#${nowServing.tokenNo}` : "None"}
                </span>
                {" · "}
                Waiting{" "}
                <span className="font-mono font-semibold text-foreground">{waitingPatients.length}</span>
              </p>
              <p className="font-medium text-primary/90">Est. wait ~{estWait} mins</p>
            </div>
            <div className="shrink-0 rounded-xl bg-primary px-3 py-1.5 text-center text-white shadow-xs">
              <p className="text-[9px] font-semibold uppercase tracking-wider opacity-85">Token</p>
              <p className="font-mono text-base font-black leading-none">#{nextTokenNo}</p>
            </div>
          </div>
        </section>

        {duplicateWaiting ? (
          <div className="flex items-start gap-2 rounded-xl border border-warning/30 bg-warning/10 p-3 text-xs text-warning">
            <AlertCircle className="mt-0.5 size-4 shrink-0 text-warning" />
            <span>
              <span className="font-semibold">{duplicateWaiting.patientName}</span>{" "}
              {duplicateWaiting.status === "in_consultation"
                ? `is with the doctor now (Token #${duplicateWaiting.tokenNo}).`
                : `is already waiting today as Token #${duplicateWaiting.tokenNo}.`}{" "}
              Issuing another token for this patient will be rejected — finish or cancel that visit first.
            </span>
          </div>
        ) : null}

        <section className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <p className="text-xs font-semibold text-foreground sm:col-span-2">Patient details</p>

          <label className="label">
            First name *
            <input
              className="field h-10 text-xs"
              placeholder="e.g. Rahul"
              value={firstName}
              onChange={(event) => handleNameChange("first", event.target.value)}
              required
            />
          </label>

          <label className="label">
            Last name
            <input
              className="field h-10 text-xs"
              placeholder="e.g. Sharma"
              value={lastName}
              onChange={(event) => handleNameChange("last", event.target.value)}
            />
          </label>

          <div>
            <span className="label mb-1.5 block">Gender *</span>
            <div className="grid grid-cols-3 gap-1.5">
              {(["male", "female", "other"] as const).map((g) => {
                const isSelected = gender === g;
                return (
                  <button
                    key={g}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setGender(g)}
                    className={cn(
                      "h-10 rounded-xl border text-xs font-semibold capitalize transition-colors",
                      isSelected
                        ? "border-primary bg-primary/10 text-primary ring-1 ring-primary"
                        : "border-border/70 bg-card text-muted-foreground hover:bg-muted hover:text-foreground",
                    )}
                  >
                    {g}
                  </button>
                );
              })}
            </div>
          </div>

          <label className="label">
            Age (years) *
            <input
              className="field h-10 text-xs"
              placeholder="e.g. 28"
              type="number"
              min={1}
              max={120}
              value={age}
              onChange={(event) => setAge(event.target.value)}
              required
            />
          </label>

          <label className="label">
            <span className="flex items-center gap-1.5">
              <MessageCircle className="size-3 text-success" />
              {"WhatsApp (10 digits) *"}
            </span>
            <div className="relative">
              <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 font-mono text-xs font-semibold text-muted-foreground">
                {phoneCountryCode}
              </span>
              <input
                className="field h-10 pl-11 font-mono text-xs"
                placeholder={"9876543210"}
                maxLength={10}
                value={phone}
                inputMode="numeric"
                onChange={(event) => handlePhoneChange(event.target.value)}
                required
              />
            </div>
          </label>

          <label className="flex h-10 cursor-pointer items-center gap-2.5 self-end rounded-xl border border-success/20 bg-success/5 px-3 text-xs">
            <input
              className="size-4 shrink-0 rounded border-border text-primary focus:ring-primary"
              type="checkbox"
              checked={consent}
              onChange={(event) => setConsent(event.target.checked)}
            />
            <span className="min-w-0 truncate font-semibold text-foreground">Send WhatsApp ticket</span>
          </label>

          {consent ? <WhatsAppTicketStatus className="sm:col-span-2" /> : null}

          <PhonePatientLookup
            className="sm:col-span-2"
            phone={phone}
            phoneCountryCode={phoneCountryCode}
            selectedPatientId={selectedPatientId}
            onSelect={handleLookupSelect}
            disabled={mutation.isPending}
            autoSelectSingle={!firstName.trim() && !lastName.trim()}
          />

          {isMinorAge(age) ? (
            <label className="label sm:col-span-2">
              Parent or guardian (required under 18) *
              <input
                className="field h-10 text-xs"
                placeholder="Parent or guardian name"
                value={guardianName}
                onChange={(event) => setGuardianName(event.target.value)}
                required
                aria-required
              />
            </label>
          ) : null}
        </section>

        <section className="rounded-2xl border border-border/80 bg-card p-3.5">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-foreground">Nurse vitals</p>
              <p className="text-[11px] text-muted-foreground">Optional BP, pulse, weight, and temperature</p>
            </div>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setShowVitals(!showVitals)}
              className="h-9 shrink-0 justify-start px-0 text-xs font-semibold text-primary hover:bg-transparent sm:justify-center sm:px-3"
            >
              {showVitals ? "Hide vitals" : "+ Record vitals"}
            </Button>
          </div>

          {showVitals ? (
            <div className="mt-3 grid grid-cols-1 gap-3 border-t border-border/50 pt-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="label">
                BP (sys / dia)
                <div className="flex items-center gap-1.5">
                  <input
                    className="field h-10 text-center font-mono text-xs"
                    placeholder="120"
                    type="number"
                    aria-label="Systolic blood pressure"
                    value={bpSystolic}
                    onChange={(e) => setBpSystolic(e.target.value)}
                  />
                  <span className="font-bold text-muted-foreground">/</span>
                  <input
                    className="field h-10 text-center font-mono text-xs"
                    placeholder="80"
                    type="number"
                    aria-label="Diastolic blood pressure"
                    value={bpDiastolic}
                    onChange={(e) => setBpDiastolic(e.target.value)}
                  />
                </div>
              </label>

              <label className="label">
                Pulse (bpm)
                <input
                  className="field h-10 text-center font-mono text-xs"
                  placeholder="72"
                  type="number"
                  aria-label="Pulse"
                  value={pulse}
                  onChange={(e) => setPulse(e.target.value)}
                />
              </label>

              <label className="label">
                Weight (kg)
                <input
                  className="field h-10 text-center font-mono text-xs"
                  placeholder="65"
                  type="number"
                  step="0.1"
                  aria-label="Weight in kilograms"
                  value={weightKg}
                  onChange={(e) => setWeightKg(e.target.value)}
                />
              </label>

              <label className="label">
                Temp (°F)
                <input
                  className="field h-10 text-center font-mono text-xs"
                  placeholder="98.6"
                  type="number"
                  step="0.1"
                  aria-label="Temperature in Fahrenheit"
                  value={tempF}
                  onChange={(e) => setTempF(e.target.value)}
                />
              </label>
            </div>
          ) : null}
        </section>
          </>
        ) : null}

        {step === 2 ? (
          <>
        <section className="rounded-2xl border border-primary/25 bg-primary/5 p-3.5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-foreground">{patientSummaryName}</p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                {currentDoctor?.name || "Doctor"}
                {returningVisit ? " · returning visit" : " · first visit"}
                {" · "}
                Next token #{nextTokenNo} after Issue Token
              </p>
            </div>
            <p className="font-mono text-sm font-bold text-primary">
              {hasConsultFee && Number.isFinite(feeAmount)
                ? `${currencySymbol}${feeAmount}`
                : "No fee"}
            </p>
          </div>
        </section>

        <section className="flex flex-col gap-3 rounded-2xl border border-border/80 bg-muted/15 p-3.5">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-semibold text-foreground">Priority{hasConsultFee ? " & fee" : ""}</p>
              <p className="text-[11px] text-muted-foreground">
                {hasConsultFee
                  ? returningVisit
                    ? "Returning patient on this number — follow-up rate applied when set"
                    : "New / first visit on this number — first-visit rate applied"
                  : "Mark emergency. No consult fee is set for this doctor — token without collection."}
              </p>
            </div>
            <div className="flex w-full items-center gap-1 rounded-xl border border-border/70 bg-card p-1 sm:w-auto">
              <button
                type="button"
                aria-pressed={priority === "normal"}
                onClick={() => setPriority("normal")}
                className={cn(
                  "h-8 flex-1 rounded-lg px-3 text-xs font-semibold transition-colors sm:flex-none",
                  priority === "normal"
                    ? "bg-muted text-foreground shadow-2xs"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                Normal
              </button>
              <button
                type="button"
                aria-pressed={priority === "emergency"}
                onClick={() => setPriority("emergency")}
                className={cn(
                  "h-8 flex-1 rounded-lg px-3 text-xs font-semibold transition-colors sm:flex-none",
                  priority === "emergency"
                    ? "bg-destructive text-white shadow-2xs"
                    : "text-destructive hover:text-destructive",
                )}
              >
                Emergency
              </button>
            </div>
          </div>

          {hasConsultFee ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="min-w-0">
              <span className="label mb-1.5 block">
                {feeKind === "follow_up" ? "Follow-up fee" : "First-visit fee"} ({currencySymbol})
              </span>
              <p className="mb-1.5 text-[11px] text-muted-foreground">
                {returningVisit
                  ? selectedPatient
                    ? `${selectedPatient.visitCount} past visit${selectedPatient.visitCount === 1 ? "" : "s"} on this number`
                    : "Returning patient"
                  : "No past visits on this number yet"}
              </p>
              <div className="flex flex-col gap-2">
                <div className="relative">
                  <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-xs font-bold text-muted-foreground">
                    {currencySymbol}
                  </span>
                  <input
                    className="field h-10 pl-7 font-mono text-xs font-semibold"
                    type="number"
                    min={0}
                    aria-label={feeKind === "follow_up" ? "Follow-up fee" : "First-visit fee"}
                    value={consultationFee}
                    onChange={(e) => {
                      setConsultationFee(e.target.value);
                      setPaymentConfirmed(false);
                    }}
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { amt: "0", label: "Free" },
                      ...(currentDoctor?.consultationFee != null && currentDoctor.consultationFee > 0
                        ? [
                            {
                              amt: String(currentDoctor.consultationFee),
                              label: `First ${currencySymbol}${currentDoctor.consultationFee}`,
                            },
                          ]
                        : []),
                      ...(currentDoctor?.followUpFee != null &&
                      currentDoctor.followUpFee > 0 &&
                      String(currentDoctor.followUpFee) !== String(currentDoctor.consultationFee ?? "")
                        ? [
                            {
                              amt: String(currentDoctor.followUpFee),
                              label: `Follow-up ${currencySymbol}${currentDoctor.followUpFee}`,
                            },
                          ]
                        : []),
                    ] as Array<{ amt: string; label: string }>
                  )
                    .filter((item, i, arr) => arr.findIndex((x) => x.amt === item.amt) === i)
                    .map((item) => (
                    <button
                      key={item.amt}
                      type="button"
                      onClick={() => {
                        setConsultationFee(item.amt);
                        setPaymentConfirmed(false);
                        if (item.amt === "0") setPaymentStatus("free");
                        // Keep pending until desk explicitly chooses Paid / collects.
                        else if (paymentStatus === "free") setPaymentStatus("pending");
                      }}
                      className={cn(
                        "h-8 rounded-lg border px-2.5 text-[11px] font-semibold transition-colors",
                        consultationFee === item.amt
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border/70 bg-card text-muted-foreground hover:bg-muted hover:text-foreground",
                      )}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="min-w-0">
              <span className="label mb-1.5 block">Payment</span>
              <div className="flex flex-col gap-2">
                <div className="grid grid-cols-3 gap-1.5" role="radiogroup" aria-label="Payment status">
                  {(
                    [
                      { value: "pending", label: "Pay later" },
                      { value: "paid", label: "Paid now" },
                      { value: "free", label: "Free" },
                    ] as const
                  ).map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      role="radio"
                      aria-checked={paymentStatus === option.value}
                      onClick={() => {
                        setPaymentStatus(option.value);
                        setPaymentConfirmed(false);
                        if (option.value === "free") setConsultationFee("0");
                        else if (consultationFee === "0") setConsultationFee(currentDoctor?.consultationFee != null ? String(currentDoctor.consultationFee) : "");
                      }}
                      className={cn(
                        "h-10 rounded-lg border text-xs font-semibold transition-colors",
                        paymentStatus === option.value
                          ? option.value === "pending"
                            ? "border-warning bg-warning/15 text-warning"
                            : "border-primary bg-primary text-primary-foreground"
                          : "border-border/70 bg-card text-muted-foreground hover:bg-muted hover:text-foreground",
                      )}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>

                {paymentStatus === "paid" ? (
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={() => selectPaymentMode("cash")}
                      className={cn(
                        "h-9 rounded-lg border text-[11px] font-semibold transition-colors",
                        paymentMode === "cash"
                          ? "border-success bg-success text-white"
                          : "border-border/70 bg-card text-muted-foreground hover:bg-muted hover:text-foreground",
                      )}
                    >
                      Cash
                    </button>
                    <>
                        <button
                          type="button"
                          title={deskModes.includes("upi") ? "UPI QR" : "UPI needs Pro"}
                          onClick={() => selectPaymentMode("upi")}
                          className={cn(
                            "relative h-9 rounded-lg border text-[11px] font-semibold transition-colors",
                            !deskModes.includes("upi") && "border-dashed text-muted-foreground/70",
                            paymentMode === "upi"
                              ? "border-violet-600 bg-violet-600 text-white"
                              : "border-border/70 bg-card text-muted-foreground hover:bg-muted hover:text-foreground",
                          )}
                        >
                          {!deskModes.includes("upi") ? (
                            <span className="inline-flex items-center gap-1">
                              <Lock className="size-3" /> UPI
                            </span>
                          ) : (
                            "UPI"
                          )}
                        </button>
                        <button
                          type="button"
                          title={deskModes.includes("card") ? "Card / POS" : "Card needs Pro"}
                          onClick={() => selectPaymentMode("card")}
                          className={cn(
                            "relative h-9 rounded-lg border text-[11px] font-semibold transition-colors",
                            !deskModes.includes("card") && "border-dashed text-muted-foreground/70",
                            paymentMode === "card"
                              ? "border-indigo-600 bg-indigo-600 text-white"
                              : "border-border/70 bg-card text-muted-foreground hover:bg-muted hover:text-foreground",
                          )}
                        >
                          {!deskModes.includes("card") ? (
                            <span className="inline-flex items-center gap-1">
                              <Lock className="size-3" /> Card
                            </span>
                          ) : (
                            "Card"
                          )}
                        </button>
                      </>
                  </div>
                ) : null}
              </div>
            </div>
          </div>
          ) : (
            <p className="rounded-xl border border-dashed border-border/80 bg-card px-3 py-2 text-[11px] text-muted-foreground">
              Set a consult fee on the doctor’s profile to collect cash / UPI / card at walk-in. Until then the token is issued as pending.
            </p>
          )}

          {hasConsultFee && paymentStatus === "paid" && paymentMode === "upi" && deskModes.includes("upi") ? (
            <div className="mt-3 rounded-xl border border-violet-500/30 bg-violet-500/5 p-3.5">
              <div className="flex items-start gap-2">
                <QrCode className="mt-0.5 size-4 shrink-0 text-violet-600" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-foreground">UPI payment QR</p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    Patient scans and pays {currencySymbol}
                    {Number.isFinite(feeAmount) ? feeAmount : 0}. Token opens only after you confirm.
                  </p>
                </div>
              </div>

              {upiVpa ? (
                <div className="mt-3 flex flex-col items-center gap-3 sm:flex-row sm:items-start">
                  <UpiQrCode
                    upiPayUrl={upiPayUrl}
                    size={180}
                    emptyHint="Fee must be greater than 0 to build the QR"
                  />
                  <div className="min-w-0 flex-1 space-y-2 text-xs">
                    <p className="rounded-lg bg-card px-3 py-2 font-mono text-sm font-semibold tabular-nums text-foreground">
                      {currencySymbol}
                      {Number.isFinite(feeAmount) ? feeAmount.toFixed(2) : "0.00"}
                    </p>
                    <p className="truncate font-mono text-[11px] text-muted-foreground">{upiVpa}</p>
                    <p className="text-muted-foreground">
                      From Settings · Clinic UPI ID. Patient scans in GPay / PhonePe / Paytm.
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      Wrong ID?{" "}
                      <Link href="/app/settings" className="font-semibold text-primary underline-offset-2 hover:underline" onClick={onClose}>
                        Change in Settings
                      </Link>
                    </p>
                    {paymentConfirmed ? (
                      <div className="flex items-start gap-2 rounded-xl border border-success/30 bg-success/10 px-3 py-2.5 text-xs text-success">
                        <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
                        <div>
                          <p className="font-bold">Payment marked received</p>
                          <p className="mt-0.5 font-medium text-success/90">
                            Now tap Issue Token — that creates the visit (not before).
                          </p>
                        </div>
                      </div>
                    ) : (
                      <Button
                        type="button"
                        disabled={!upiPayUrl}
                        onClick={() => {
                          if (!upiPayUrl) {
                            setError("Fee must be greater than 0 to generate the UPI QR.");
                            return;
                          }
                          setPaymentConfirmed(true);
                          setError("");
                        }}
                        className="h-10 w-full text-xs font-semibold sm:w-auto"
                      >
                        Patient paid — mark Payment received
                      </Button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="mt-3 rounded-xl border border-dashed border-violet-500/40 bg-card p-3 text-xs">
                  <p className="font-semibold text-foreground">No clinic UPI ID saved</p>
                  <p className="mt-1 text-muted-foreground">
                    Save the clinic UPI ID once in Settings — walk-in QR uses that default. Do not type it here every time.
                  </p>
                  <Link
                    href="/app/settings"
                    onClick={onClose}
                    className="mt-2 inline-flex h-9 items-center rounded-lg bg-violet-600 px-3 text-[11px] font-semibold text-white"
                  >
                    Open Settings · set UPI ID
                  </Link>
                </div>
              )}
            </div>
          ) : null}

          {hasConsultFee && paymentStatus === "paid" && paymentMode === "card" && deskModes.includes("card") ? (
            <div className="mt-3 rounded-xl border border-indigo-500/30 bg-indigo-500/5 p-3.5">
              <div className="flex items-start gap-2">
                <CreditCard className="mt-0.5 size-4 shrink-0 text-indigo-600" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-foreground">Card / POS collection</p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    Charge {currencySymbol}
                    {Number.isFinite(feeAmount) ? feeAmount : 0} on your card machine, then confirm below.
                  </p>
                </div>
              </div>
              {paymentConfirmed ? (
                <div className="mt-3 flex items-start gap-2 rounded-xl border border-success/30 bg-success/10 px-3 py-2.5 text-xs text-success">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
                  <div>
                    <p className="font-bold">Card payment marked received</p>
                    <p className="mt-0.5 font-medium text-success/90">
                      Now tap Issue Token — that creates the visit (not before).
                    </p>
                  </div>
                </div>
              ) : (
                <Button
                  type="button"
                  onClick={() => {
                    setPaymentConfirmed(true);
                    setError("");
                  }}
                  className="mt-3 h-10 w-full text-xs font-semibold sm:w-auto"
                >
                  Card paid — mark Payment received
                </Button>
              )}
            </div>
          ) : null}

          {hasConsultFee && paymentStatus === "paid" && paymentMode === "cash" ? (
            <div className="mt-3 rounded-xl border border-success/30 bg-success/5 p-3.5">
              <p className="text-xs font-semibold text-foreground">Cash collection</p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                Collect {currencySymbol}
                {Number.isFinite(feeAmount) ? feeAmount : 0} in cash, then confirm. Visit is created only on Issue Token.
              </p>
              {paymentConfirmed ? (
                <div className="mt-3 flex items-start gap-2 rounded-xl border border-success/30 bg-success/10 px-3 py-2.5 text-xs text-success">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
                  <div>
                    <p className="font-bold">Cash marked received</p>
                    <p className="mt-0.5 font-medium text-success/90">
                      Now tap Issue Token — that creates the visit (not before).
                    </p>
                  </div>
                </div>
              ) : (
                <Button
                  type="button"
                  onClick={() => {
                    setPaymentConfirmed(true);
                    setError("");
                  }}
                  className="mt-3 h-10 w-full text-xs font-semibold sm:w-auto"
                >
                  Cash received — mark Payment received
                </Button>
              )}
            </div>
          ) : null}

          {hasConsultFee && paymentStatus === "pending" ? (
            <p className="mt-3 rounded-xl border border-dashed border-border/80 bg-card px-3 py-2.5 text-[11px] text-muted-foreground">
              <span className="font-semibold text-foreground">Pay later:</span> the token is issued with payment{" "}
              <span className="font-semibold text-warning">pending</span>. The doctor sees it on their desk and can mark it paid
              (cash or UPI) during the visit.
            </p>
          ) : null}

        </section>
          </>
        ) : null}

        {error ? <p className="text-xs font-medium text-destructive">{error}</p> : null}
      </form>
    </Modal>
  );
}
