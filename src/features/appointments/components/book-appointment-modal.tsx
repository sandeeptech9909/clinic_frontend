"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { doctorsAvailableOnDate, doctorsOnLeaveOnDate, type Doctor } from "@/api/doctors/doctors.api";
import { appointmentsQuery, bookAppointment } from "@/api/appointments/appointments.api";
import { type PatientByPhone } from "@/api/patients/patients.api";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { PhonePatientLookup, prefillFromPatient } from "@/features/patients/phone-patient-lookup";
import { WhatsAppTicketStatus } from "@/features/settings/whatsapp-ticket-status";
import { GUARDIAN_REQUIRED_MESSAGE, isMinorAge, needsGuardianName, parseAgeYears } from "@/features/patients/guardian";
import { findOpenVisitDuplicate, typedNameMatchesPatient } from "@/features/patients/patient-match";
import { formatDateLabel, getClinicToday } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { useMutation, useQuery } from "@tanstack/react-query";
import { AlertCircle, Calendar, CheckCircle2, Clock, MessageCircle, Stethoscope } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { TIME_OPTIONS, formatMinutesToTime, parseSlotRange, parseTimeMinutes } from "../appointment-helpers";

// ------------------------------------------------------------------------------------------------
// MODAL 1: Book New Appointment Modal (Start Time to End Time + Automated Conflict Engine)
// ------------------------------------------------------------------------------------------------
export function BookAppointmentModal({
  open,
  initialDate,
  initialDoctorId,
  doctors,
  onClose,
  onSuccess,
}: {
  open: boolean;
  initialDate: string;
  initialDoctorId?: string;
  doctors: Doctor[];
  onClose: () => void;
  onSuccess: (tokenNo: number, doctorName: string, date: string, doctorId: string) => void;
}) {
  const session = useQuery(sessionQuery);
  const clinic = session.data?.clinic;
  const timezone = clinic?.timezone || "Asia/Kolkata";
  const phoneCountryCode = clinic?.phoneCountryCode || "+91";
  const dateFormat = clinic?.dateFormat || "DD/MM/YYYY";
  const today = getClinicToday(timezone);

  const [visitDate, setVisitDate] = useState(initialDate || today);
  const availableDoctors = useMemo(
    () => doctorsAvailableOnDate(doctors, visitDate),
    [doctors, visitDate],
  );
  const leaveDoctors = useMemo(
    () => doctorsOnLeaveOnDate(doctors, visitDate),
    [doctors, visitDate],
  );

  const [selectedDoctorId, setSelectedDoctorId] = useState(
    initialDoctorId && doctorsAvailableOnDate(doctors, initialDate || today).some((d) => d.id === initialDoctorId)
      ? initialDoctorId
      : doctorsAvailableOnDate(doctors, initialDate || today)[0]?.id || "",
  );
  const [startTime, setStartTime] = useState<string>("10:00 AM");
  const [endTime, setEndTime] = useState<string>("10:15 AM");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [gender, setGender] = useState<"male" | "female" | "other">("male");
  const [age, setAge] = useState("");
  const [phone, setPhone] = useState("");
  const [guardianName, setGuardianName] = useState("");
  const [selectedPatient, setSelectedPatient] = useState<PatientByPhone | null>(null);
  const selectedPatientId = selectedPatient?.id ?? null;
  const [error, setError] = useState<string | null>(null);
  const wasOpenRef = useRef(false);

  // Initialize only when the modal transitions closed → open (do not reset while open)
  useEffect(() => {
    const justOpened = open && !wasOpenRef.current;
    wasOpenRef.current = open;
    if (!justOpened) return;

    const nextDate = initialDate || today;
    setVisitDate(nextDate);
    const bookable = doctorsAvailableOnDate(doctors, nextDate);
    if (initialDoctorId && bookable.some((d) => d.id === initialDoctorId)) {
      setSelectedDoctorId(initialDoctorId);
    } else {
      setSelectedDoctorId(bookable[0]?.id || "");
    }
    setStartTime("10:00 AM");
    setEndTime("10:15 AM");
    setFirstName("");
    setLastName("");
    setGender("male");
    setAge("");
    setPhone("");
    setGuardianName("");
    setSelectedPatient(null);
    setError(null);
  }, [open, initialDoctorId, initialDate, doctors, today]);

  // Keep selection valid when leave filter / date changes — never force first doctor on user pick
  useEffect(() => {
    if (!open) return;
    setSelectedDoctorId((current) => {
      if (availableDoctors.length === 0) return "";
      if (current && availableDoctors.some((d) => d.id === current)) return current;
      return availableDoctors[0]?.id || "";
    });
  }, [open, availableDoctors]);

  // Current bookable doctor for selected visit date
  const currentDoctor = useMemo(
    () => availableDoctors.find((d) => d.id === selectedDoctorId) || availableDoctors[0],
    [availableDoctors, selectedDoctorId],
  );

  // Fetch all existing booked appointments for this doctor on visitDate (Conflict Engine)
  const dayAppointments = useQuery(
    appointmentsQuery({
      doctorId: selectedDoctorId,
      visitDate,
    }),
  );

  // Calculate parsed time range
  const startMin = useMemo(() => parseTimeMinutes(startTime) ?? 600, [startTime]);
  const endMin = useMemo(() => parseTimeMinutes(endTime) ?? 615, [endTime]);
  const durationMins = Math.max(0, endMin - startMin);

  // Real-time Automated Conflict Detection (Guarantees zero double-booking)
  const conflictInfo = useMemo(() => {
    if (!startTime || !endTime || endMin <= startMin) return null;
    const targetRange: [number, number] = [startMin, endMin];

    for (const appt of dayAppointments.data ?? []) {
      if (
        appt.status === "cancelled" ||
        appt.status === "rescheduled" ||
        appt.status === "no_show" ||
        !appt.timeSlot
      ) {
        continue;
      }
      const apptRange = parseSlotRange(appt.timeSlot);
      if (apptRange) {
        if (Math.max(targetRange[0], apptRange[0]) < Math.min(targetRange[1], apptRange[1])) {
          return {
            patientName: appt.patientName,
            tokenNo: appt.tokenNo,
            timeSlot: appt.timeSlot,
          };
        }
      }
    }
    return null;
  }, [startTime, endTime, startMin, endMin, dayAppointments.data]);

  // Same person already holding an open visit with this doctor on this date (matched by id when selected).
  const duplicateVisit = useMemo(() => {
    const open = (dayAppointments.data ?? [])
      .filter((appt) => appt.status === "booked" || appt.status === "arrived" || appt.status === "in_consultation")
      .map((appt) => ({ ...appt, phoneMasked: appt.patientPhoneMasked ?? null }));
    return findOpenVisitDuplicate(open, {
      selectedPatientId,
      cleanPhone: phone.replace(/\D/g, ""),
      firstName,
      lastName,
    });
  }, [dayAppointments.data, selectedPatientId, phone, firstName, lastName]);

  const mutation = useMutation({
    mutationFn: async () => {
      setError(null);
      const cleanPhone = phone.replace(/\D/g, "");
      if (cleanPhone.length < 10) {
        throw new Error("Please enter a valid 10-digit WhatsApp number");
      }
      if (!selectedPatientId || !selectedPatient) {
        throw new Error(
          "Only registered patients can book. Register the patient first, then select them here.",
        );
      }
      if (!firstName.trim()) throw new Error("First name is required");
      if (!selectedDoctorId) throw new Error("Please select a doctor to assign the appointment");
      if (!visitDate) throw new Error("Please select a visit date");
      if (endMin <= startMin) throw new Error("End time must be after start time");
      if (
        needsGuardianName({
          age,
          guardianName,
          onFileGuardianName: selectedPatient.guardianName,
        })
      ) {
        throw new Error(GUARDIAN_REQUIRED_MESSAGE);
      }

      // Strict Conflict Check: Same date and time cannot overlap for multiple patients
      if (conflictInfo) {
        throw new Error(
          `Conflict detected: Time ${startTime} to ${endTime} overlaps with an existing appointment (${conflictInfo.timeSlot} · Token #${conflictInfo.tokenNo} ${conflictInfo.patientName}). Same date and time cannot be double-booked.`,
        );
      }

      const finalTimeSlot = `${startTime} - ${endTime}`;

      const res = await bookAppointment({
        doctorId: selectedDoctorId,
        patientId: selectedPatientId,
        visitDate,
        timeSlot: finalTimeSlot,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        gender,
        age: parseAgeYears(age),
        phone: cleanPhone,
        guardianName: guardianName.trim() || null,
        source: "web",
        consent: true,
      });

      return res;
    },
    onSuccess: (res) => {
      onSuccess(res.tokenNo, res.doctorName, res.visitDate, selectedDoctorId);
    },
    onError: (err: any) => {
      setError(err?.message || "Failed to book appointment. Check slot availability.");
    },
  });

  function handlePhoneChange(value: string) {
    const next = value.replace(/\D/g, "");
    setPhone(next);
    // A different number means a different family — drop any person picked from the old one.
    if (selectedPatient && next !== phone) {
      setSelectedPatient(null);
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
      setAge("");
      setGuardianName("");
      setGender("male");
    }
  }

  function handleLookupSelect(patient: PatientByPhone | null, opts?: { clearForm?: boolean }) {
    setError(null);
    if (!patient) {
      if (opts?.clearForm !== false && selectedPatient) {
        setFirstName("");
        setLastName("");
        setGender("male");
        setAge("");
        setGuardianName("");
      }
      setSelectedPatient(null);
      return;
    }
    const fields = prefillFromPatient(patient);
    setSelectedPatient(patient);
    setFirstName(fields.firstName);
    setLastName(fields.lastName);
    setGender(fields.gender);
    setAge(fields.age);
    setGuardianName(fields.guardianName);
  }

  const canSubmit =
    !mutation.isPending &&
    !conflictInfo &&
    endMin > startMin &&
    Boolean(selectedDoctorId) &&
    Boolean(selectedPatientId) &&
    availableDoctors.length > 0;

  return (
    <Modal
      open={open}
      title="Book Appointment"
      description="Select a registered patient, then pick doctor and slot. WhatsApp ticket goes out after booking."
      onClose={onClose}
      size="lg"
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-center text-[11px] text-muted-foreground sm:text-left">
            {conflictInfo
              ? "Choose a free slot to continue"
              : `${formatDateLabel(visitDate, dateFormat)} · ${startTime} – ${endTime}`}
          </p>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="ghost" onClick={onClose} className="h-10 text-xs font-semibold">
              Cancel
            </Button>
            <Button
              type="submit"
              form="book-appointment-form"
              disabled={!canSubmit}
              loading={mutation.isPending}
              loadingText="Booking…"
              className="h-10 min-w-[10.5rem] px-5 text-xs font-semibold"
            >
              Book Appointment
            </Button>
          </div>
        </div>
      }
    >
      <form
        id="book-appointment-form"
        onSubmit={(e) => {
          e.preventDefault();
          mutation.mutate();
        }}
        className="flex flex-col gap-4"
      >
        {error ? (
          <div className="flex items-start gap-2 rounded-xl border border-destructive/20 bg-destructive/10 p-3 text-xs text-destructive">
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}

        {leaveDoctors.length > 0 ? (
          <div className="flex items-start gap-2 rounded-xl border border-warning/30 bg-warning/10 p-3 text-xs text-warning">
            <AlertCircle className="mt-0.5 size-4 shrink-0 text-warning" />
            <div className="min-w-0">
              <p className="font-semibold">
                {leaveDoctors.length === 1
                  ? `${leaveDoctors[0].name} is on leave for this date`
                  : `${leaveDoctors.length} doctors are on leave for this date`}
              </p>
              <p className="mt-0.5 text-[11px] text-warning/80">
                {leaveDoctors.length === 1
                  ? "They are hidden from the doctor list. Pick another doctor or date."
                  : `${leaveDoctors.map((d) => d.name).join(", ")} — hidden from the doctor list. Pick another doctor or date.`}
              </p>
            </div>
          </div>
        ) : null}

        <section className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 flex items-center justify-between text-xs font-semibold text-foreground">
              <span className="flex items-center gap-1.5">
                <Stethoscope className="size-3.5 text-primary" />
                Doctor *
              </span>
              <span className="text-[10px] font-normal text-muted-foreground">
                {availableDoctors.length === 0
                  ? "None on this date"
                  : availableDoctors.length === 1
                    ? "Assigned"
                    : `${availableDoctors.length} available`}
              </span>
            </label>

            {availableDoctors.length === 0 ? (
              <div className="flex h-10 items-center gap-2 rounded-xl border border-warning/30 bg-warning/10 px-3 text-xs font-semibold text-warning">
                <AlertCircle className="size-3.5 shrink-0" />
                All doctors are on leave for this date
              </div>
            ) : availableDoctors.length === 1 ? (
              <div className="flex h-10 items-center justify-between gap-2 rounded-xl border border-primary/25 bg-primary/5 px-3">
                <div className="flex min-w-0 items-center gap-2">
                  <div className="grid size-7 shrink-0 place-items-center rounded-lg bg-primary font-mono text-[10px] font-bold text-primary-foreground">
                    Dr
                  </div>
                  <div className="min-w-0 truncate">
                    <span className="text-xs font-semibold text-foreground">
                      {currentDoctor?.name || "Doctor"}
                    </span>
                    <span className="ml-1.5 rounded-md bg-primary/15 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                      {currentDoctor?.roomNumber ? `Chamber ${currentDoctor.roomNumber}` : "OPD"}
                    </span>
                  </div>
                </div>
                <CheckCircle2 className="size-4 shrink-0 text-primary" />
              </div>
            ) : (
              <select
                value={selectedDoctorId}
                onChange={(e) => setSelectedDoctorId(e.target.value)}
                className="field h-10 text-xs font-semibold text-foreground"
                aria-label="Select doctor"
              >
                {availableDoctors.map((doc) => (
                  <option key={doc.id} value={doc.id}>
                    {doc.name} — {doc.specialty || "OPD"}
                    {doc.roomNumber ? ` (Room ${doc.roomNumber})` : ""}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div>
            <label className="mb-1.5 flex items-center justify-between text-xs font-semibold text-foreground">
              <span className="flex items-center gap-1.5">
                <Calendar className="size-3.5 text-primary" />
                Visit date *
              </span>
              <span className="text-[10px] font-normal text-muted-foreground">
                {formatDateLabel(visitDate, dateFormat)}
              </span>
            </label>
            <input
              type="date"
              required
              min={today}
              aria-label="Visit date"
              value={visitDate}
              onChange={(e) => setVisitDate(e.target.value)}
              className="field h-10 text-xs font-semibold text-foreground"
            />
          </div>
        </section>

        <section className="flex flex-col gap-3 rounded-2xl border border-border/80 bg-muted/15 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Clock className="size-3.5 text-primary" />
              <span className="text-xs font-semibold text-foreground">Consultation time *</span>
            </div>
            <div className="flex items-center gap-1">
              {[15, 30, 45, 60].map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => setEndTime(formatMinutesToTime(startMin + mins))}
                  className={cn(
                    "h-7 rounded-lg border px-2 text-[11px] font-semibold transition-colors",
                    durationMins === mins
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  {mins}m
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1.5 block text-[11px] font-semibold text-muted-foreground">Start</span>
              <select
                value={startTime}
                onChange={(e) => {
                  const newStart = e.target.value;
                  setStartTime(newStart);
                  const newStartMin = parseTimeMinutes(newStart) ?? 600;
                  const currentEndMin = parseTimeMinutes(endTime) ?? 615;
                  if (currentEndMin <= newStartMin) {
                    setEndTime(formatMinutesToTime(newStartMin + 15));
                  }
                }}
                className="field h-10 font-mono text-xs font-semibold text-foreground"
                aria-label="Start time"
              >
                {TIME_OPTIONS.map((time) => (
                  <option key={`start-${time}`} value={time}>
                    {time}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="mb-1.5 block text-[11px] font-semibold text-muted-foreground">End</span>
              <select
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="field h-10 font-mono text-xs font-semibold text-foreground"
                aria-label="End time"
              >
                {TIME_OPTIONS.filter((time) => (parseTimeMinutes(time) ?? 0) > startMin).map((time) => (
                  <option key={`end-${time}`} value={time}>
                    {time}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {endMin <= startMin ? (
            <div className="flex items-center gap-2 rounded-xl border border-warning/30 bg-warning/10 px-3 py-2 text-xs text-warning">
              <AlertCircle className="size-4 shrink-0 text-warning" />
              <span>End time must be after start time.</span>
            </div>
          ) : conflictInfo ? (
            <div className="flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              <AlertCircle className="mt-0.5 size-4 shrink-0 text-destructive" />
              <span>
                Slot overlaps <strong>{conflictInfo.timeSlot}</strong> ({conflictInfo.patientName} · Token #
                {conflictInfo.tokenNo}). Pick another time.
              </span>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-success/30 bg-success/10 px-3 py-2 text-xs text-success">
              <div className="flex items-center gap-1.5 font-medium">
                <CheckCircle2 className="size-3.5 shrink-0 text-success" />
                <span>
                  Available · <strong>{startTime} – {endTime}</strong> · {durationMins} mins
                </span>
              </div>
              <span className="rounded-md bg-success/20 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-success">
                Free slot
              </span>
            </div>
          )}
        </section>

        {duplicateVisit ? (
          <div className="flex items-start gap-2 rounded-xl border border-warning/30 bg-warning/10 p-3 text-xs text-warning">
            <AlertCircle className="mt-0.5 size-4 shrink-0 text-warning" />
            <span>
              <span className="font-semibold">{duplicateVisit.patientName}</span> already has an open visit with this
              doctor on this date (Token #{duplicateVisit.tokenNo}). Booking again will be rejected — finish or cancel
              it first.
            </span>
          </div>
        ) : null}

        <section className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <p className="sm:col-span-2 text-xs font-semibold text-foreground">Registered patient</p>
          <p className="sm:col-span-2 text-[11px] text-muted-foreground">
            Enter WhatsApp number, select the patient on file, then confirm details. New patients must be registered
            first (Patients → Register Patient or Walk-in).
          </p>

          <label className="label sm:col-span-2">
            <span className="flex items-center gap-1.5">
              <MessageCircle className="size-3 text-success" />
              {"WhatsApp (10 digits) *"}
            </span>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-xs font-semibold text-muted-foreground">
                {phoneCountryCode}
              </span>
              <input
                type="tel"
                required
                maxLength={10}
                className="field h-10 pl-11 font-mono text-xs"
                placeholder={"9876543210"}
                inputMode="numeric"
                value={phone}
                onChange={(e) => handlePhoneChange(e.target.value)}
              />
            </div>
          </label>

          <WhatsAppTicketStatus className="sm:col-span-2" />

          <PhonePatientLookup
            className="sm:col-span-2"
            phone={phone}
            phoneCountryCode={phoneCountryCode}
            selectedPatientId={selectedPatientId}
            onSelect={handleLookupSelect}
            disabled={mutation.isPending}
            autoSelectSingle
            allowNewPerson={false}
          />

          {!selectedPatientId && phone.replace(/\D/g, "").length >= 10 ? (
            <div className="sm:col-span-2 flex items-start gap-2 rounded-xl border border-warning/30 bg-warning/10 px-3 py-2 text-xs text-warning">
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <span>
                Select a registered patient above to book. Random details will not create a patient from this screen.
              </span>
            </div>
          ) : null}

          <label className="label">
            First name *
            <input
              type="text"
              required
              className="field h-10 text-xs"
              placeholder="e.g. Ramesh"
              value={firstName}
              onChange={(e) => handleNameChange("first", e.target.value)}
              readOnly={Boolean(selectedPatientId)}
            />
          </label>
          <label className="label">
            Last name
            <input
              type="text"
              className="field h-10 text-xs"
              placeholder="e.g. Patel"
              value={lastName}
              onChange={(e) => handleNameChange("last", e.target.value)}
              readOnly={Boolean(selectedPatientId)}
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
                    onClick={() => setGender(g)}
                    disabled={Boolean(selectedPatientId)}
                    className={cn(
                      "h-10 rounded-xl border text-xs font-semibold capitalize transition-colors disabled:opacity-70",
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
              type="number"
              min="0"
              max="125"
              required
              className="field h-10 text-xs"
              placeholder="e.g. 35"
              value={age}
              onChange={(e) => setAge(e.target.value)}
            />
          </label>

          {isMinorAge(age) ? (
            <label className="label sm:col-span-2">
              Parent or guardian (required under 18) *
              <input
                type="text"
                className="field h-10 text-xs"
                placeholder="Parent or guardian name"
                value={guardianName}
                onChange={(e) => setGuardianName(e.target.value)}
                required
                aria-required
              />
            </label>
          ) : (
            <label className="label sm:col-span-2">
              Guardian / caregiver (optional)
              <input
                type="text"
                className="field h-10 text-xs"
                placeholder="If elderly or needs a caregiver"
                value={guardianName}
                onChange={(e) => setGuardianName(e.target.value)}
              />
            </label>
          )}
        </section>
      </form>
    </Modal>
  );
}
