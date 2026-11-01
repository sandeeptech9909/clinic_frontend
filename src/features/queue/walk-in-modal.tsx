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
import { allowedDeskModes } from "@/lib/desk-payment";
import { getClinicToday } from "@/lib/dates";
import { UpiQrCode } from "@/components/queue/upi-qr-code";
import { buildUpiPayUrl, isValidUpiVpa, readDeskUpiVpa, writeDeskUpiVpa } from "@/lib/upi-pay";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, CreditCard, Lock, MessageCircle, QrCode } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

function messageOf(error: unknown) {
  return error instanceof ApiError ? error.message : error instanceof Error ? error.message : "Something went wrong";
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
  const currencySymbol = clinic?.currencySymbol || (clinic?.currency === "USD" ? "$" : "₹");
  const timezone = clinic?.timezone || "Asia/Kolkata";
  const phoneCountryCode = clinic?.phoneCountryCode || (country === "US" ? "+1" : "+91");
  const defaultFee = country === "US" ? "50" : "500";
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
  const [consent, setConsent] = useState(true);
  const [priority, setPriority] = useState<ApptPriority>("normal");
  const [consultationFee, setConsultationFee] = useState(defaultFee);
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>("paid");
  const [paymentMode, setPaymentMode] = useState<PaymentMode>("cash");
  const [paymentConfirmed, setPaymentConfirmed] = useState(false);
  const [upiVpa, setUpiVpa] = useState("");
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
    setConsent(true);
    setPriority("normal");
    setConsultationFee(defaultFee);
    setShowVitals(false);
    setBpSystolic("");
    setBpDiastolic("");
    setPulse("");
    setWeightKg("");
    setTempF("");
    setSpo2("");
    setPaymentConfirmed(false);
    setPaymentMode("cash");
    setPaymentStatus("paid");
    setUpiVpa(clinic?.deskUpiVpa?.trim() || readDeskUpiVpa(clinicId));
    if (activeDoctors.length === 0) {
      setSelectedDoctorId("");
    } else if (defaultDoctorId && activeDoctors.some((d: Doctor) => d.id === defaultDoctorId)) {
      setSelectedDoctorId(defaultDoctorId);
    } else {
      setSelectedDoctorId(activeDoctors[0]?.id || "");
    }
  }, [open, clinicId, clinic?.deskUpiVpa, defaultDoctorId, activeDoctors, defaultFee]);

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

  // Duplicate Check: Check if phone already in active queue today for this doctor
  const cleanPhone = phone.replace(/\D/g, "");
  const duplicateWaiting = useMemo(() => {
    if (cleanPhone.length < 8) return null;
    const lastFour = cleanPhone.slice(-4);
    return waitingPatients.find((c) => c.phoneMasked && c.phoneMasked.includes(lastFour));
  }, [waitingPatients, cleanPhone]);

  const mutation = useMutation({
    mutationFn: () => {
      const clean = phone.replace(/\D/g, "");
      const fullName = `${firstName.trim()} ${lastName.trim()}`.trim();
      if (!selectedDoctorId) throw new Error("Please select a doctor to register the walk-in patient");
      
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
      return addWalkIn({
        doctorId: selectedDoctorId,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        name: fullName,
        gender,
        phone: clean,
        age: age ? Number.parseInt(age, 10) : null,
        guardianName: guardianName.trim() || null,
        consent,
        priority,
        consultationFee: consultationFee.trim() !== "" && Number.isFinite(fee) ? fee : undefined,
        paymentStatus,
        paymentMode: paymentStatus === "paid" ? (deskModes.includes(paymentMode) ? paymentMode : "cash") : undefined,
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
          ? (country === "US"
              ? `+1 (•••) •••-${phone.slice(-4)}`
              : `+91 ${phone.slice(0, 2)}******${phone.slice(-2)}`)
          : null,
        patientId: res.patientId,
        position: waitingPatients.length + 1,
        waitLabel: priority === "emergency" ? "⚡ Emergency" : null,
        priority,
        isHold: false,
        holdReason: null,
        consultationFee: consultationFee ? Number(consultationFee) : 0,
        paymentStatus,
        paymentMode: paymentStatus === "paid" ? paymentMode : null,
        vitals: vitalsData,
        digitalRx: null,
      };

      setFirstName("");
      setLastName("");
      setGender("male");
      setPhone("");
      setAge("");
      setGuardianName("");
      setConsent(true);
      setPriority("normal");
      setConsultationFee(defaultFee);
      setPaymentStatus("paid");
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
  const digitalCollect =
    paymentStatus === "paid" &&
    Number.isFinite(feeAmount) &&
    feeAmount > 0 &&
    (paymentMode === "upi" || paymentMode === "card" || paymentMode === "zelle");
  const upiPayUrl =
    paymentMode === "upi"
      ? buildUpiPayUrl({
          vpa: upiVpa,
          payeeName: clinic?.name || "Clinic",
          amount: feeAmount,
          note: `OPD Token ${nextTokenNo}`,
        })
      : null;
  const canIssue =
    Boolean(selectedDoctorId) && activeDoctors.length > 0 && (!digitalCollect || paymentConfirmed);

  function selectPaymentMode(mode: PaymentMode) {
    if (!deskModes.includes(mode)) {
      if (mode === "insurance") {
        setError("Insurance records need the Enterprise plan.");
      } else if (mode === "card") {
        setError("Card / POS records need the Pro plan.");
      } else if (mode === "upi" || mode === "zelle") {
        setError(country === "US" ? "Zelle needs the Pro plan." : "UPI needs the Pro plan.");
      } else {
        setError("That payment mode is not on this clinic plan.");
      }
      return;
    }
    setError("");
    setPaymentMode(mode);
    setPaymentConfirmed(false);
  }

  return (
    <Modal
      open={open}
      title="Register Walk-in"
      description="Collect payment first for UPI or card, then issue the token."
      onClose={onClose}
      size="lg"
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-center text-[11px] text-muted-foreground sm:text-left">
            {digitalCollect && !paymentConfirmed
              ? paymentMode === "upi"
                ? "Scan UPI QR and confirm payment before issuing the token"
                : "Confirm card payment at POS before issuing the token"
              : `Token #${nextTokenNo} · Est. wait ~${estWait} mins`}
          </p>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="ghost" onClick={onClose} className="h-10 text-xs font-semibold">
              Cancel
            </Button>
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
          </div>
        </div>
      }
    >
      <form
        id="walk-in-form"
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (!firstName.trim()) {
            setError("First name is required");
            return;
          }
          if (cleanPhone.length !== 10) {
            setError(
              country === "US"
                ? "Please enter a valid 10-digit US mobile number"
                : "Please enter a valid 10-digit WhatsApp mobile number",
            );
            return;
          }
          if (!selectedDoctorId) {
            setError("Please select a doctor for this consultation");
            return;
          }
          if (digitalCollect && !paymentConfirmed) {
            setError(
              paymentMode === "upi"
                ? "Ask the patient to pay on the UPI QR, then tap Payment received."
                : "Complete the card swipe on your POS, then tap Payment received.",
            );
            return;
          }
          if (paymentMode === "upi" && upiVpa.trim()) writeDeskUpiVpa(clinicId, upiVpa);
          setError("");
          mutation.mutate();
        }}
      >
        {leaveDoctors.length > 0 && activeDoctors.length > 0 ? (
          <div className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-950 dark:text-amber-100">
            <AlertCircle className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-300" />
            <p>
              <span className="font-semibold">
                {leaveDoctors.length === 1
                  ? `${leaveDoctors[0].name} is on leave today`
                  : `${leaveDoctors.map((d) => d.name).join(", ")} are on leave today`}
              </span>
              <span className="text-[11px] text-amber-900/80 dark:text-amber-200/80">
                {" "}
                — hidden from the walk-in doctor list.
              </span>
            </p>
          </div>
        ) : null}

        <section className="flex flex-col gap-3 rounded-2xl border border-teal-500/30 bg-teal-500/10 p-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <div className="grid size-9 shrink-0 place-items-center rounded-xl bg-teal-600 font-mono text-xs font-bold text-white">
              Dr
            </div>
            {activeDoctors.length === 0 ? (
              <div className="min-w-0">
                <p className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                  All doctors are on leave today
                </p>
                <p className="truncate text-[11px] text-muted-foreground">
                  Pick another day or clear leave to issue a token
                </p>
              </div>
            ) : activeDoctors.length === 1 ? (
              <div className="min-w-0">
                <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                  <span className="truncate text-xs font-semibold text-foreground">
                    {currentDoctor?.name || "Doctor"}
                  </span>
                  <span className="rounded-md bg-teal-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-teal-900 dark:text-teal-200">
                    {currentDoctor?.roomNumber ? `Chamber ${currentDoctor.roomNumber}` : "OPD"}
                  </span>
                </div>
                <p className="truncate text-[11px] text-muted-foreground">
                  {currentDoctor?.specialty || "General OPD"} · ~{currentDoctor?.avgConsultMinutes || 8} min/patient
                </p>
              </div>
            ) : (
              <select
                value={selectedDoctorId}
                onChange={(e) => setSelectedDoctorId(e.target.value)}
                className="field h-10 min-w-0 flex-1 text-xs font-semibold text-foreground"
                aria-label="Select doctor for walk-in"
              >
                {activeDoctors.map((doc: Doctor) => (
                  <option key={doc.id} value={doc.id}>
                    {doc.name} — {doc.specialty || "OPD"}
                    {doc.roomNumber ? ` (${doc.roomNumber})` : ""}
                  </option>
                ))}
              </select>
            )}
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
              <p className="font-medium text-teal-800/90 dark:text-teal-300">Est. wait ~{estWait} mins</p>
            </div>
            <div className="shrink-0 rounded-xl bg-teal-600 px-3 py-1.5 text-center text-white shadow-xs">
              <p className="text-[9px] font-semibold uppercase tracking-wider opacity-85">Token</p>
              <p className="font-mono text-base font-black leading-none">#{nextTokenNo}</p>
            </div>
          </div>
        </section>

        {duplicateWaiting ? (
          <div className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-300">
            <AlertCircle className="mt-0.5 size-4 shrink-0 text-amber-600" />
            <span>
              Phone ending {cleanPhone.slice(-4)} is already waiting as Token #{duplicateWaiting.tokenNo} (
              {duplicateWaiting.patientName}).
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
              onChange={(event) => setFirstName(event.target.value)}
              required
            />
          </label>

          <label className="label">
            Last name
            <input
              className="field h-10 text-xs"
              placeholder="e.g. Sharma"
              value={lastName}
              onChange={(event) => setLastName(event.target.value)}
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
              <MessageCircle className="size-3 text-emerald-600 dark:text-emerald-400" />
              {country === "US" ? "Mobile (10 digits) *" : "WhatsApp (10 digits) *"}
            </span>
            <div className="relative">
              <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 font-mono text-xs font-semibold text-muted-foreground">
                {phoneCountryCode}
              </span>
              <input
                className="field h-10 pl-11 font-mono text-xs"
                placeholder={country === "US" ? "5552345678" : "9876543210"}
                maxLength={10}
                value={phone}
                onChange={(event) => setPhone(event.target.value.replace(/\D/g, ""))}
                required
              />
            </div>
          </label>

          <label className="flex h-10 cursor-pointer items-center gap-2.5 self-end rounded-xl border border-emerald-500/20 bg-emerald-500/5 px-3 text-xs">
            <input
              className="size-4 shrink-0 rounded border-border text-primary focus:ring-primary"
              type="checkbox"
              checked={consent}
              onChange={(event) => setConsent(event.target.checked)}
            />
            <span className="min-w-0 truncate font-semibold text-foreground">Send WhatsApp ticket</span>
          </label>

          {age && Number(age) < 18 ? (
            <label className="label sm:col-span-2">
              Parent or guardian (required under 18)
              <input
                className="field h-10 text-xs"
                placeholder="Parent or guardian name"
                value={guardianName}
                onChange={(event) => setGuardianName(event.target.value)}
                required
              />
            </label>
          ) : null}
        </section>

        <section className="flex flex-col gap-3 rounded-2xl border border-border/80 bg-muted/15 p-3.5">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-semibold text-foreground">Priority & fee</p>
              <p className="text-[11px] text-muted-foreground">Mark emergency and collect the consult charge</p>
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
                    ? "bg-rose-500 text-white shadow-2xs"
                    : "text-rose-600 hover:text-rose-700 dark:text-rose-400",
                )}
              >
                Emergency
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="min-w-0">
              <span className="label mb-1.5 block">Consultation fee ({currencySymbol})</span>
              <div className="flex flex-col gap-2">
                <div className="relative">
                  <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-xs font-bold text-muted-foreground">
                    {currencySymbol}
                  </span>
                  <input
                    className="field h-10 pl-7 font-mono text-xs font-semibold"
                    type="number"
                    min={0}
                    aria-label="Consultation fee"
                    value={consultationFee}
                    onChange={(e) => {
                      setConsultationFee(e.target.value);
                      setPaymentConfirmed(false);
                    }}
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(country === "US" ? ["0", "30", "50", "100"] : ["0", "300", "500", "800"]).map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => {
                        setConsultationFee(amt);
                        setPaymentConfirmed(false);
                        if (amt === "0") setPaymentStatus("free");
                      }}
                      className={cn(
                        "h-8 rounded-lg border px-2.5 text-[11px] font-semibold transition-colors",
                        consultationFee === amt
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border/70 bg-card text-muted-foreground hover:bg-muted hover:text-foreground",
                      )}
                    >
                      {amt === "0" ? "Free" : `${currencySymbol}${amt}`}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="min-w-0">
              <span className="label mb-1.5 block">Payment</span>
              <div className="flex flex-col gap-2">
                <select
                  aria-label="Payment status"
                  value={paymentStatus}
                  onChange={(e) => {
                    const next = e.target.value as PaymentStatus;
                    setPaymentStatus(next);
                    setPaymentConfirmed(false);
                    if (next === "free") setConsultationFee("0");
                  }}
                  className="field h-10 text-xs font-semibold text-foreground"
                >
                  <option value="paid">Paid (collected)</option>
                  <option value="pending">Pending (pay later)</option>
                  <option value="free">Complimentary (free)</option>
                </select>

                {paymentStatus === "paid" ? (
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={() => selectPaymentMode("cash")}
                      className={cn(
                        "h-9 rounded-lg border text-[11px] font-semibold transition-colors",
                        paymentMode === "cash"
                          ? "border-emerald-600 bg-emerald-600 text-white"
                          : "border-border/70 bg-card text-muted-foreground hover:bg-muted hover:text-foreground",
                      )}
                    >
                      Cash
                    </button>
                    {country === "US" ? (
                      <>
                        <button
                          type="button"
                          title={deskModes.includes("zelle") ? "Zelle" : "Zelle needs Pro"}
                          onClick={() => selectPaymentMode("zelle")}
                          className={cn(
                            "relative h-9 rounded-lg border text-[11px] font-semibold transition-colors",
                            !deskModes.includes("zelle") && "border-dashed text-muted-foreground/70",
                            paymentMode === "zelle"
                              ? "border-purple-600 bg-purple-600 text-white"
                              : "border-border/70 bg-card text-muted-foreground hover:bg-muted hover:text-foreground",
                          )}
                        >
                          {!deskModes.includes("zelle") ? (
                            <span className="inline-flex items-center gap-1">
                              <Lock className="size-3" /> Zelle
                            </span>
                          ) : (
                            "Zelle"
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
                        <button
                          type="button"
                          title={deskModes.includes("insurance") ? "Insurance" : "Insurance needs Enterprise"}
                          onClick={() => selectPaymentMode("insurance")}
                          className={cn(
                            "col-span-3 relative h-9 rounded-lg border text-[11px] font-semibold transition-colors",
                            !deskModes.includes("insurance") && "border-dashed text-muted-foreground/70",
                            paymentMode === "insurance"
                              ? "border-sky-600 bg-sky-600 text-white"
                              : "border-border/70 bg-card text-muted-foreground hover:bg-muted hover:text-foreground",
                          )}
                        >
                          {!deskModes.includes("insurance") ? (
                            <span className="inline-flex items-center gap-1">
                              <Lock className="size-3" /> Insurance · Enterprise
                            </span>
                          ) : (
                            "Insurance"
                          )}
                        </button>
                      </>
                    ) : (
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
                    )}
                  </div>
                ) : null}
              </div>
            </div>
          </div>

          {paymentStatus === "paid" && paymentMode === "upi" && deskModes.includes("upi") ? (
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

              <label className="label mt-3">
                Clinic UPI ID
                <input
                  className="field h-10 font-mono text-xs"
                  placeholder="yourclinic@oksbi"
                  value={upiVpa}
                  onChange={(e) => {
                    setUpiVpa(e.target.value);
                    setPaymentConfirmed(false);
                  }}
                />
                {upiVpa.trim() && !isValidUpiVpa(upiVpa) ? (
                  <span className="mt-1 block text-[11px] font-medium text-destructive">
                    Use a real UPI ID like yourclinic@oksbi or name@paytm
                  </span>
                ) : (
                  <span className="mt-1 block text-[11px] text-muted-foreground">
                    QR is built from this UPI ID + fee. Save it once in Settings for every desk.
                  </span>
                )}
              </label>

              <div className="mt-3 flex flex-col items-center gap-3 sm:flex-row sm:items-start">
                <UpiQrCode upiPayUrl={upiPayUrl} size={160} />
                <div className="min-w-0 flex-1 space-y-2 text-xs">
                  <p className="rounded-lg bg-card px-3 py-2 font-mono text-sm font-semibold tabular-nums text-foreground">
                    {currencySymbol}
                    {Number.isFinite(feeAmount) ? feeAmount.toFixed(2) : "0.00"}
                  </p>
                  {upiPayUrl ? (
                    <p className="truncate font-mono text-[11px] text-muted-foreground">{upiVpa.trim()}</p>
                  ) : null}
                  <p className="text-muted-foreground">
                    Patient scans this QR in GPay / PhonePe / Paytm. After success, tap Payment received.
                  </p>
                  <Button
                    type="button"
                    disabled={!upiPayUrl || paymentConfirmed}
                    onClick={() => {
                      if (!upiPayUrl) {
                        setError("Enter a valid clinic UPI ID (example: yourclinic@oksbi) to generate the QR.");
                        return;
                      }
                      writeDeskUpiVpa(clinicId, upiVpa);
                      setPaymentConfirmed(true);
                      setError("");
                    }}
                    className="h-10 w-full text-xs font-semibold sm:w-auto"
                  >
                    {paymentConfirmed ? "Payment received" : "Payment received — unlock token"}
                  </Button>
                </div>
              </div>
            </div>
          ) : null}

          {paymentStatus === "paid" && paymentMode === "card" && deskModes.includes("card") ? (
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
              <Button
                type="button"
                disabled={paymentConfirmed}
                onClick={() => {
                  setPaymentConfirmed(true);
                  setError("");
                }}
                className="mt-3 h-10 w-full text-xs font-semibold sm:w-auto"
              >
                {paymentConfirmed ? "Card payment received" : "Payment received — unlock token"}
              </Button>
            </div>
          ) : null}

          {paymentStatus === "paid" && paymentMode === "zelle" && deskModes.includes("zelle") ? (
            <div className="mt-3 rounded-xl border border-purple-500/30 bg-purple-500/5 p-3.5">
              <p className="text-xs font-semibold text-foreground">Zelle collection</p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                Confirm the Zelle transfer of {currencySymbol}
                {Number.isFinite(feeAmount) ? feeAmount : 0} before issuing the token.
              </p>
              <Button
                type="button"
                disabled={paymentConfirmed}
                onClick={() => {
                  setPaymentConfirmed(true);
                  setError("");
                }}
                className="mt-3 h-10 w-full text-xs font-semibold sm:w-auto"
              >
                {paymentConfirmed ? "Zelle received" : "Payment received — unlock token"}
              </Button>
            </div>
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

        {error ? <p className="text-xs font-medium text-destructive">{error}</p> : null}
      </form>
    </Modal>
  );
}
