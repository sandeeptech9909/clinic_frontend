"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { ApiError } from "@/api/client";
import type { Doctor } from "@/api/doctors/doctors.api";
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
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, MessageCircle } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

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
  const session = useQuery(sessionQuery);
  const clinic = session.data?.clinic;
  const country = clinic?.country || "IN";
  const currencySymbol = clinic?.currencySymbol || (clinic?.currency === "USD" ? "$" : "₹");
  const timezone = clinic?.timezone || "Asia/Kolkata";
  const phoneCountryCode = clinic?.phoneCountryCode || (country === "US" ? "+1" : "+91");
  const defaultFee = country === "US" ? "50" : "500";
  const deskModes = allowedDeskModes({
    country,
    allowDeskUpi: clinic?.allowDeskUpi,
    allowDeskCard: clinic?.allowDeskCard,
  });
  const today = getClinicToday(timezone);

  // Active doctors list
  const activeDoctors: Doctor[] = useMemo(() => doctors.filter((d: Doctor) => d.isActive), [doctors]);

  // Doctor selection state: defaults to 1 doctor if only 1 exists, or defaultDoctorId
  const [selectedDoctorId, setSelectedDoctorId] = useState(() => {
    if (activeDoctors.length === 1) return activeDoctors[0].id;
    if (defaultDoctorId && activeDoctors.some((d: Doctor) => d.id === defaultDoctorId)) return defaultDoctorId;
    return activeDoctors[0]?.id || "";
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
  const [showVitals, setShowVitals] = useState(false);
  const [bpSystolic, setBpSystolic] = useState("");
  const [bpDiastolic, setBpDiastolic] = useState("");
  const [pulse, setPulse] = useState("");
  const [weightKg, setWeightKg] = useState("");
  const [tempF, setTempF] = useState("");
  const [spo2, setSpo2] = useState("");
  const [error, setError] = useState("");

  // Sync doctor when modal opens
  useEffect(() => {
    if (open) {
      if (activeDoctors.length === 1) {
        setSelectedDoctorId(activeDoctors[0].id);
      } else if (defaultDoctorId && activeDoctors.some((d: Doctor) => d.id === defaultDoctorId)) {
        setSelectedDoctorId(defaultDoctorId);
      } else if (activeDoctors.length > 0 && !activeDoctors.some((d: Doctor) => d.id === selectedDoctorId)) {
        setSelectedDoctorId(activeDoctors[0].id);
      }
      setError("");
    }
  }, [open, defaultDoctorId, activeDoctors, selectedDoctorId]);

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
        status: "waiting",
        phoneMasked: phone
          ? (country === "US"
              ? `+1 (•••) •••-${phone.slice(-4)}`
              : `+91 ${phone.slice(0, 2)}******${phone.slice(-2)}`)
          : null,
        patientId: res.id,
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
      
      await queryClient.invalidateQueries({ queryKey: ["queue"] });
      await queryClient.invalidateQueries({ queryKey: ["appointments"] });
      
      onClose();
      if (onCreated) {
        onCreated(createdCard, currentDoctor?.name || "Doctor");
      }
    },
    onError: (reason) => setError(messageOf(reason)),
  });

  return (
    <Modal
      open={open}
      title="Register Walk-in Patient"
      description="Add walk-in patient with automated live queue coordination and WhatsApp ticket."
      onClose={onClose}
      size="lg"
      scrollable={false}
    >
      <form
        className="flex flex-col gap-3"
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
                : "Please enter a valid 10-digit WhatsApp mobile number"
            );
            return;
          }
          if (!selectedDoctorId) {
            setError("Please select a doctor for this consultation");
            return;
          }
          setError("");
          mutation.mutate();
        }}
      >
        {/* COMPACT DOCTOR & QUEUE ENGINE STRIP */}
        <div className="max-md:flex-col max-md:items-stretch max-md:[&>div]:w-full max-md:[&>div:last-child]:justify-between max-md:[&_.text-right]:text-left [&_select]:w-full max-md:[&_select]:min-h-[42px] rounded-2xl border border-teal-500/30 bg-teal-500/10 p-2.5 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <div className="grid size-8 place-items-center rounded-xl bg-teal-600 text-white font-bold font-mono text-xs shadow-xs shrink-0">
              Dr
            </div>
            {activeDoctors.length <= 1 ? (
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold text-foreground">
                    {currentDoctor?.name || "Dr. Mehta"}
                  </span>
                  <span className="rounded-md bg-teal-500/20 text-teal-900 dark:text-teal-200 px-1.5 py-0.5 text-[9px] font-bold">
                    {currentDoctor?.roomNumber ? `Chamber ${currentDoctor.roomNumber}` : "Room 1"}
                  </span>
                </div>
                <p className="text-[10px] text-muted-foreground">
                  {currentDoctor?.specialty || "General OPD"} · ~{currentDoctor?.avgConsultMinutes || 8} min/patient
                </p>
              </div>
            ) : (
              <div className="min-w-0 flex-1">
                <select
                  value={selectedDoctorId}
                  onChange={(e) => setSelectedDoctorId(e.target.value)}
                  className="field h-8 text-xs bg-card font-bold text-foreground cursor-pointer"
                  aria-label="Select Doctor for Walk-in"
                >
                  {activeDoctors.map((doc: Doctor) => (
                    <option key={doc.id} value={doc.id}>
                      {doc.name} — {doc.specialty || "OPD"} {doc.roomNumber ? `(Chamber ${doc.roomNumber})` : ""}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="text-right text-[11px]">
              <p className="text-muted-foreground">
                In Chamber: <span className="font-bold text-foreground font-mono">{nowServing ? `#${nowServing.tokenNo}` : "None"}</span> · Waiting: <span className="font-bold text-foreground font-mono">{waitingPatients.length}</span>
              </p>
              <p className="text-[10px] text-teal-800/90 dark:text-teal-300 font-medium">
                Est. wait ~{(waitingPatients.length + 1) * (currentDoctor?.avgConsultMinutes || 8)} mins · No conflict
              </p>
            </div>

            <div className="rounded-xl bg-teal-600 text-white px-3 py-1.5 text-center shadow-xs">
              <p className="text-[9px] uppercase tracking-wider font-semibold opacity-85">Token</p>
              <p className="text-base font-black font-mono leading-none">#{nextTokenNo}</p>
            </div>
          </div>
        </div>

        {/* DUPLICATE PATIENT WARNING */}
        {duplicateWaiting && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-2 text-xs text-amber-800 dark:text-amber-300 flex items-center gap-2">
            <AlertCircle className="size-4 shrink-0 text-amber-600" />
            <span>
              <strong>Duplicate Notice:</strong> Phone matching {cleanPhone.slice(-4)} is already in queue with <strong>Token #{duplicateWaiting.tokenNo}</strong> ({duplicateWaiting.patientName}).
            </span>
          </div>
        )}

        {/* PATIENT DETAILS FORM */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {/* Row 1: First Name & Last Name */}
          <label className="label">
            First Name *
            <input
              className="field h-9 text-xs"
              placeholder="e.g. Rahul"
              value={firstName}
              onChange={(event) => setFirstName(event.target.value)}
              required
            />
          </label>

          <label className="label">
            Last Name
            <input
              className="field h-9 text-xs"
              placeholder="e.g. Sharma"
              value={lastName}
              onChange={(event) => setLastName(event.target.value)}
            />
          </label>

          {/* Row 2: Gender & Age */}
          <div>
            <span className="label mb-1 block">Patient Gender *</span>
            <div className="grid grid-cols-3 gap-1.5">
              {(["male", "female", "other"] as const).map((g) => {
                const isSelected = gender === g;
                return (
                  <button
                    key={g}
                    type="button"
                    aria-pressed={gender === g} onClick={() => setGender(g)}
                    className={cn(
                      "flex items-center justify-center gap-1 rounded-xl border py-1.5 text-xs font-semibold capitalize transition-all cursor-pointer",
                      isSelected
                        ? "border-primary bg-primary/10 text-primary shadow-2xs ring-1 ring-primary"
                        : "border-border/70 bg-card/60 text-muted-foreground hover:bg-card hover:text-foreground",
                    )}
                  >
                    <span>{g === "male" ? "👨 Male" : g === "female" ? "👩 Female" : "🧑 Other"}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <label className="label">
            Patient Age (Years) *
            <input
              className="field h-9 text-xs"
              placeholder="e.g. 28"
              type="number"
              min={1}
              max={120}
              value={age}
              onChange={(event) => setAge(event.target.value)}
              required
            />
          </label>

          {/* Row 3: Mobile & Consent */}
          <label className="label">
            <span className="flex items-center gap-1">
              <MessageCircle className="size-3 text-emerald-600 dark:text-emerald-400" />
              {country === "US" ? "Mobile Phone (10 digits) *" : "WhatsApp Mobile (10 digits) *"}
            </span>
            <div className="relative">
              <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-xs font-semibold text-muted-foreground">
                {phoneCountryCode}
              </span>
              <input
                className="field h-9 text-xs pl-11 font-mono"
                placeholder={country === "US" ? "5552345678" : "9876543210"}
                maxLength={10}
                value={phone}
                onChange={(event) => setPhone(event.target.value.replace(/\D/g, ""))}
                required
              />
            </div>
          </label>

          <label className="flex items-center gap-2.5 rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-2 text-xs cursor-pointer self-end h-9">
            <input
              className="size-4 rounded border-border text-primary focus:ring-primary"
              type="checkbox"
              checked={consent}
              onChange={(event) => setConsent(event.target.checked)}
            />
            <span className="font-semibold text-foreground text-[11px] truncate flex items-center gap-1">
              <MessageCircle className="size-3 text-emerald-600 shrink-0" />
              Send live queue ticket via WhatsApp
            </span>
          </label>

          {age && Number(age) < 18 ? (
            <label className="label sm:col-span-2">
              Parent or Guardian Name (required under 18)
              <input
                className="field h-9 text-xs"
                placeholder="Parent or Guardian"
                value={guardianName}
                onChange={(event) => setGuardianName(event.target.value)}
                required
              />
            </label>
          ) : null}
        </div>

        {/* OPD CLINICAL PRIORITY & CONSULTATION BILLING */}
        <div className="rounded-2xl border border-border/80 bg-muted/20 p-3 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-foreground">OPD Priority & Fee Collection</p>
              <p className="text-[10px] text-muted-foreground">Set emergency status and collect consultation charge</p>
            </div>
            
            {/* Priority Selector */}
            <div className="flex items-center gap-1 bg-card p-1 rounded-xl border border-border/70">
              <button
                type="button"
                aria-pressed={priority === "normal"} onClick={() => setPriority("normal")}
                className={cn(
                  "px-2.5 py-1 text-xs font-bold rounded-lg transition-all cursor-pointer",
                  priority === "normal"
                    ? "bg-muted text-foreground shadow-2xs"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                Normal
              </button>
              <button
                type="button"
                aria-pressed={priority === "emergency"} onClick={() => setPriority("emergency")}
                className={cn(
                  "px-2.5 py-1 text-xs font-bold rounded-lg transition-all cursor-pointer flex items-center gap-1",
                  priority === "emergency"
                    ? "bg-rose-500 text-white shadow-2xs"
                    : "text-rose-600 hover:text-rose-700 dark:text-rose-400",
                )}
              >
                <span>⚡</span> Emergency
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {/* Consultation Fee */}
            <div>
              <span className="label mb-1 block">Consultation Fee ({currencySymbol})</span>
              <div className="flex items-center gap-1.5">
                <div className="relative flex-1">
                  <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-xs font-bold text-muted-foreground">
                    {currencySymbol}
                  </span>
                  <input
                    className="field h-8 text-xs pl-7 font-mono font-bold"
                    type="number"
                    min={0}
                    aria-label="Consultation fee" value={consultationFee}
                    onChange={(e) => setConsultationFee(e.target.value)}
                  />
                </div>
                <div className="flex items-center gap-1">
                  {(country === "US" ? ["0", "30", "50", "100"] : ["0", "300", "500", "800"]).map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => {
                        setConsultationFee(amt);
                        if (amt === "0") setPaymentStatus("free");
                      }}
                      className={cn(
                        "px-1.5 py-1 text-[10px] font-bold rounded-md border transition-all cursor-pointer",
                        consultationFee === amt
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border/70 bg-card hover:bg-muted text-muted-foreground",
                      )}
                    >
                      {amt === "0" ? "Free" : `${currencySymbol}${amt}`}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Payment Status & Mode */}
            <div>
              <span className="label mb-1 block">Payment Status</span>
              <div className="flex items-center gap-1.5">
                <select
                  aria-label="Payment status" value={paymentStatus}
                  onChange={(e) => setPaymentStatus(e.target.value as PaymentStatus)}
                  className="field h-8 text-xs bg-card font-semibold text-foreground cursor-pointer flex-1"
                >
                  <option value="paid">✅ Paid (Collected)</option>
                  <option value="pending">⏳ Pending (Pay later)</option>
                  <option value="free">🎁 Complimentary (Free)</option>
                </select>

                {paymentStatus === "paid" && (
                  <div className="flex items-center gap-1 bg-card p-0.5 rounded-lg border border-border/70">
                    <button
                      type="button"
                      onClick={() => setPaymentMode("cash")}
                      className={cn(
                        "px-2 py-1 text-[11px] font-bold rounded-md transition-all cursor-pointer",
                        paymentMode === "cash"
                          ? "bg-emerald-600 text-white"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      Cash
                    </button>
                    {country === "US" ? (
                      <>
                        <button
                          type="button"
                          disabled={!deskModes.includes("zelle")}
                          title={!deskModes.includes("zelle") ? "Zelle is on Pro" : "Zelle"}
                          onClick={() => setPaymentMode("zelle")}
                          className={cn(
                            "px-2 py-1 text-[11px] font-bold rounded-md transition-all",
                            !deskModes.includes("zelle")
                              ? "cursor-not-allowed text-muted-foreground/50"
                              : "cursor-pointer",
                            paymentMode === "zelle"
                              ? "bg-purple-600 text-white"
                              : "text-muted-foreground hover:text-foreground",
                          )}
                        >
                          Zelle
                        </button>
                        <button
                          type="button"
                          disabled={!deskModes.includes("card")}
                          title={!deskModes.includes("card") ? "Card is on Enterprise" : "Card"}
                          onClick={() => setPaymentMode("card")}
                          className={cn(
                            "px-2 py-1 text-[11px] font-bold rounded-md transition-all",
                            !deskModes.includes("card")
                              ? "cursor-not-allowed text-muted-foreground/50"
                              : "cursor-pointer",
                            paymentMode === "card"
                              ? "bg-indigo-600 text-white"
                              : "text-muted-foreground hover:text-foreground",
                          )}
                        >
                          Card
                        </button>
                        <button
                          type="button"
                          disabled={!deskModes.includes("insurance")}
                          title={!deskModes.includes("insurance") ? "Insurance is on Enterprise" : "Insurance"}
                          onClick={() => setPaymentMode("insurance")}
                          className={cn(
                            "px-2 py-1 text-[11px] font-bold rounded-md transition-all",
                            !deskModes.includes("insurance")
                              ? "cursor-not-allowed text-muted-foreground/50"
                              : "cursor-pointer",
                            paymentMode === "insurance"
                              ? "bg-sky-600 text-white"
                              : "text-muted-foreground hover:text-foreground",
                          )}
                        >
                          Insurance
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={!deskModes.includes("upi")}
                          title={!deskModes.includes("upi") ? "UPI is on Pro" : "UPI"}
                          onClick={() => setPaymentMode("upi")}
                          className={cn(
                            "px-2 py-1 text-[11px] font-bold rounded-md transition-all",
                            !deskModes.includes("upi")
                              ? "cursor-not-allowed text-muted-foreground/50"
                              : "cursor-pointer",
                            paymentMode === "upi"
                              ? "bg-violet-600 text-white"
                              : "text-muted-foreground hover:text-foreground",
                          )}
                        >
                          UPI
                        </button>
                        <button
                          type="button"
                          disabled={!deskModes.includes("card")}
                          title={!deskModes.includes("card") ? "Card is on Enterprise" : "Card"}
                          onClick={() => setPaymentMode("card")}
                          className={cn(
                            "px-2 py-1 text-[11px] font-bold rounded-md transition-all",
                            !deskModes.includes("card")
                              ? "cursor-not-allowed text-muted-foreground/50"
                              : "cursor-pointer",
                            paymentMode === "card"
                              ? "bg-indigo-600 text-white"
                              : "text-muted-foreground hover:text-foreground",
                          )}
                        >
                          Card
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* QUICK NURSE VITALS TRIAGE (EXPANDABLE) */}
        <div className="rounded-2xl border border-border/80 bg-card p-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-sm">🩺</span>
              <div>
                <p className="text-xs font-bold text-foreground">Nurse Vitals Triage</p>
                <p className="text-[10px] text-muted-foreground">Optional: BP, Pulse, Weight & Temp before chamber entry</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowVitals(!showVitals)}
              className="text-xs font-bold text-primary hover:underline cursor-pointer"
            >
              {showVitals ? "− Hide Vitals" : "+ Record Vitals Now"}
            </button>
          </div>

          {showVitals && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2.5 mt-2 border-t border-border/50">
              <label className="label">
                BP (Systolic / Diastolic)
                <div className="flex items-center gap-1">
                  <input
                    className="field h-8 text-xs text-center font-mono"
                    placeholder="120"
                    type="number"
                    aria-label="Systolic blood pressure" value={bpSystolic}
                    onChange={(e) => setBpSystolic(e.target.value)}
                  />
                  <span className="text-muted-foreground font-bold">/</span>
                  <input
                    className="field h-8 text-xs text-center font-mono"
                    placeholder="80"
                    type="number"
                    aria-label="Diastolic blood pressure" value={bpDiastolic}
                    onChange={(e) => setBpDiastolic(e.target.value)}
                  />
                </div>
              </label>

              <label className="label">
                Pulse (bpm)
                <input
                  className="field h-8 text-xs text-center font-mono"
                  placeholder="72"
                  type="number"
                  aria-label="Pulse" value={pulse}
                  onChange={(e) => setPulse(e.target.value)}
                />
              </label>

              <label className="label">
                Weight (kg)
                <input
                  className="field h-8 text-xs text-center font-mono"
                  placeholder="65"
                  type="number"
                  step="0.1"
                  aria-label="Weight in kilograms" value={weightKg}
                  onChange={(e) => setWeightKg(e.target.value)}
                />
              </label>

              <label className="label">
                Temp (°F)
                <input
                  className="field h-8 text-xs text-center font-mono"
                  placeholder="98.6"
                  type="number"
                  step="0.1"
                  aria-label="Temperature in Fahrenheit" value={tempF}
                  onChange={(e) => setTempF(e.target.value)}
                />
              </label>
            </div>
          )}
        </div>

        {error ? <p className="text-xs font-medium text-destructive">{error}</p> : null}

        <div className="flex flex-col gap-2 sm:flex-row sm:justify-end border-t border-border/50 pt-2.5">
          <Button className="action w-full sm:w-fit h-9 text-xs" type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            className="action w-full sm:w-fit h-9 text-xs font-semibold bg-primary hover:bg-primary/90 text-primary-foreground shadow-sm cursor-pointer"
            type="submit"
            disabled={mutation.isPending || !selectedDoctorId}
          >
            {mutation.isPending ? (
              <span className="flex items-center gap-2">
                <span className="size-3 animate-spin rounded-full border-2 border-white border-t-transparent" />
                Issuing Token #{nextTokenNo}…
              </span>
            ) : (
              `Issue Token #${nextTokenNo} & Add to Queue`
            )}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
