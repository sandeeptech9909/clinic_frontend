"use client";

import { Input, labelClass } from "@/components/ui/field";
import { BirthDateField, ageFromBirthDate } from "@/features/patients/birth-date-field";
import { Select } from "@/components/ui/select";
import { sessionQuery } from "@/api/auth/auth.api";
import {
  doctorsAvailableOnDate,
  type Doctor,
} from "@/api/doctors/doctors.api";
import { appointmentsQuery, bookAppointment } from "@/api/appointments/appointments.api";
import { type PatientByPhone } from "@/api/patients/patients.api";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { PhonePatientLookup, prefillFromPatient } from "@/features/patients/phone-patient-lookup";
import { WhatsAppTicketStatus } from "@/features/settings/whatsapp-ticket-status";
import { GUARDIAN_REQUIRED_MESSAGE, isMinorAge, needsGuardianName, parseAgeYears } from "@/features/patients/guardian";
import { findOpenVisitDuplicate, typedNameMatchesPatient } from "@/features/patients/patient-match";
import { isClinicClosedOnDate } from "@/lib/clinic-hours";
import { formatDateLabel, getClinicToday } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { useMutation, useQuery } from "@tanstack/react-query";
import { AlertCircle, CheckCircle2, MessageCircle, Stethoscope } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { SlotPicker } from "./slot-picker";
import {
  parseSlotRange,
  parseTimeMinutes,
} from "../appointment-helpers";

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
  const clinicClosed = useMemo(
    () =>
      isClinicClosedOnDate(
        clinic?.clinicWeeklyHours,
        clinic?.clinicHolidays,
        visitDate,
        clinic?.clinicOpenTime || "09:00",
        clinic?.clinicCloseTime || "21:00",
      ),
    [clinic, visitDate],
  );
  // Every active doctor can be chosen; the calendar then shows the days they work.
  const availableDoctors = useMemo(() => doctors.filter((doctor) => doctor.isActive), [doctors]);
  const [selectedDoctorId, setSelectedDoctorId] = useState(
    initialDoctorId && doctors.some((d) => d.id === initialDoctorId && d.isActive)
      ? initialDoctorId
      : doctorsAvailableOnDate(doctors, initialDate || today)[0]?.id || doctors.find((d) => d.isActive)?.id || "",
  );
  // A free time on the chosen day, from the picker; taken and past times never show.
  const [slot, setSlot] = useState<string | null>(null);
  const [startTime, endTime] = slot ? (slot.split(" - ") as [string, string]) : ["", ""];
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [gender, setGender] = useState<"male" | "female" | "other">("male");
  const [age, setAge] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [phone, setPhone] = useState("");
  const [guardianName, setGuardianName] = useState("");
  const [selectedPatient, setSelectedPatient] = useState<PatientByPhone | null>(null);
  const selectedPatientId = selectedPatient?.id ?? null;
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const wasOpenRef = useRef(false);

  // Initialize only when the modal transitions closed → open (do not reset while open)
  useEffect(() => {
    const justOpened = open && !wasOpenRef.current;
    wasOpenRef.current = open;
    if (!justOpened) return;

    const nextDate = initialDate || today;
    setVisitDate(nextDate);
    const closedOnOpen = isClinicClosedOnDate(
      clinic?.clinicWeeklyHours,
      clinic?.clinicHolidays,
      nextDate,
      clinic?.clinicOpenTime || "09:00",
      clinic?.clinicCloseTime || "21:00",
    );
    const bookable = closedOnOpen ? [] : doctorsAvailableOnDate(doctors, nextDate);
    if (initialDoctorId && doctors.some((d) => d.id === initialDoctorId && d.isActive)) {
      setSelectedDoctorId(initialDoctorId);
    } else {
      setSelectedDoctorId(bookable[0]?.id || doctors.find((d) => d.isActive)?.id || "");
    }
    setSlot(null);
    setFirstName("");
    setLastName("");
    setGender("male");
    setAge("");
    setBirthDate("");
    setPhone("");
    setGuardianName("");
    setSelectedPatient(null);
    setConsent(false);
    setError(null);
  }, [open, initialDoctorId, initialDate, doctors, today, clinic]);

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
      if (clinicClosed) {
        throw new Error("Clinic is closed on this date. All doctors are unavailable.");
      }
      if (!slot) throw new Error("Choose a free time on the chosen day.");
      const cleanPhone = phone.replace(/\D/g, "");
      if (cleanPhone.length < 10) {
        throw new Error("Please enter a valid 10-digit WhatsApp number");
      }
      if (!selectedPatientId || !selectedPatient) {
        throw new Error(
          "Pick the patient from the list under the mobile number first.",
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
          `Conflict detected: Time ${startTime} to ${endTime} overlaps with an existing booking (${conflictInfo.timeSlot} · #${conflictInfo.tokenNo} ${conflictInfo.patientName}). Pick another time.`,
        );
      }

      const finalTimeSlot = `${startTime} - ${endTime}`;

      if (!consent) {
        throw new Error("Confirm the patient agreed to store their visit details before booking.");
      }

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
        birthDate: birthDate && ageFromBirthDate(birthDate) ? birthDate : null,
        source: "web",
        consent,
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
      setBirthDate("");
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
      setBirthDate("");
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
        setBirthDate("");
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
    setBirthDate(fields.birthDate);
    setGuardianName(fields.guardianName);
  }

  const canSubmit =
    !mutation.isPending &&
    !conflictInfo &&
    consent &&
    Boolean(slot) &&
    Boolean(selectedDoctorId) &&
    Boolean(selectedPatientId) &&
    availableDoctors.length > 0;

  return (
    <Modal
      open={open}
      title="Book appointment"
      description="Pick the patient, then a doctor and a free time. They get the booking on WhatsApp."
      onClose={onClose}
      size="lg"
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-center text-[11px] text-muted-foreground sm:text-left">
            {slot ? `${formatDateLabel(visitDate, dateFormat)} · ${startTime} – ${endTime}` : "Choose a day and a free time"}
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
              Book appointment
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

        <section className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <StepTitle n={1} title="Patient" hint="Type their mobile; pick the person on file. New patients are added from Patients or Walk-in first." />

          <label className={cn(labelClass, "sm:col-span-2")}>
            <span className="flex items-center gap-1.5">
              <MessageCircle className="size-3 text-success" />
              {"WhatsApp mobile *"}
            </span>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[13px] font-semibold text-muted-foreground">
                {phoneCountryCode}
              </span>
              <Input
                type="tel"
                required
                maxLength={10}
                className="h-10 pl-11 text-[13px] tabular-nums"
                autoFocus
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
                No patient picked yet. Choose one from the list above; a new person is added from Patients or Walk-in first.
              </span>
            </div>
          ) : null}

          <label className={labelClass}>
            First name *
            <Input
              type="text"
              required
              className="h-10 text-xs"
              placeholder="e.g. Ramesh"
              value={firstName}
              onChange={(e) => handleNameChange("first", e.target.value)}
              readOnly={Boolean(selectedPatientId)}
            />
          </label>
          <label className={labelClass}>
            Last name
            <Input
              type="text"
              className="h-10 text-xs"
              placeholder="e.g. Patel"
              value={lastName}
              onChange={(e) => handleNameChange("last", e.target.value)}
              readOnly={Boolean(selectedPatientId)}
            />
          </label>

          <div className="sm:col-span-2">
            <span className={cn(labelClass, "mb-1.5 block")}>Gender *</span>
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

          <BirthDateField
            value={birthDate}
            onChange={(next, years) => {
              setBirthDate(next);
              if (years !== null) setAge(String(years));
            }}
            className="h-10"
          />

          <label className={labelClass}>
            Age (years) *
            <Input
              type="number"
              min="0"
              max="125"
              required
              className="h-10 text-xs"
              placeholder="e.g. 35"
              value={age}
              onChange={(e) => {
                setAge(e.target.value);
                setBirthDate("");
              }}
            />
          </label>

          {isMinorAge(age) ? (
            <label className={cn(labelClass, "sm:col-span-2")}>
              Parent or guardian (required under 18) *
              <Input
                type="text"
                className="h-10 text-xs"
                placeholder="Parent or guardian name"
                value={guardianName}
                onChange={(e) => setGuardianName(e.target.value)}
                required
                aria-required
              />
            </label>
          ) : (
            <label className={cn(labelClass, "sm:col-span-2")}>
              Guardian / caregiver (optional)
              <Input
                type="text"
                className="h-10 text-xs"
                placeholder="If elderly or needs a caregiver"
                value={guardianName}
                onChange={(e) => setGuardianName(e.target.value)}
              />
            </label>
          )}

          <label className="sm:col-span-2 flex items-start gap-2.5 rounded-xl border border-border/70 bg-muted/20 px-3 py-2.5 text-xs text-foreground">
            <input
              type="checkbox"
              className="mt-0.5 size-4 shrink-0 rounded border-border"
              checked={consent}
              onChange={(event) => setConsent(event.target.checked)}
            />
            <span>
              Patient agreed that the clinic may store this visit and WhatsApp contact details for care and reminders
              (DPDP).
            </span>
          </label>
        </section>
        {duplicateVisit ? (
          <div className="flex items-start gap-2 rounded-xl border border-warning/30 bg-warning/10 p-3 text-xs text-warning">
            <AlertCircle className="mt-0.5 size-4 shrink-0 text-warning" />
            <span>
              <span className="font-semibold">{duplicateVisit.patientName}</span> already has an open visit with this
              doctor on this date (queue #{duplicateVisit.tokenNo}). Finish or cancel that one before booking again.
            </span>
          </div>
        ) : null}

        <StepTitle n={2} title="Doctor and time" />
        <section className="-mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 flex items-center justify-between text-xs font-semibold text-foreground">
              <span className="flex items-center gap-1.5">
                <Stethoscope className="size-3.5 text-primary" />
                Doctor *
              </span>
              <span className="text-[10px] font-normal text-muted-foreground">
                {availableDoctors.length === 0
                  ? "No active doctor"
                  : availableDoctors.length === 1
                    ? "Assigned"
                    : `${availableDoctors.length} doctors`}
              </span>
            </label>

            {availableDoctors.length === 0 ? (
              <div className="flex h-10 items-center gap-2 rounded-xl border border-warning/30 bg-warning/10 px-3 text-xs font-semibold text-warning">
                <AlertCircle className="size-3.5 shrink-0" />
                Add a doctor first
              </div>
            ) : availableDoctors.length === 1 ? (
              <div className="flex h-10 items-center justify-between gap-2 rounded-xl border border-primary/25 bg-primary/5 px-3">
                <div className="flex min-w-0 items-center gap-2">
                  <div className="grid size-7 shrink-0 place-items-center rounded-lg bg-primary text-[10px] font-bold text-primary-foreground">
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
              <Select
                value={selectedDoctorId}
                onChange={(e) => setSelectedDoctorId(e.target.value)}
                className="h-10 text-xs font-semibold text-foreground"
                aria-label="Select doctor"
              >
                {availableDoctors.map((doc) => (
                  <option key={doc.id} value={doc.id}>
                    {doc.name} — {doc.specialty || "OPD"}
                    {doc.roomNumber ? ` (Room ${doc.roomNumber})` : ""}
                  </option>
                ))}
              </Select>
            )}
          </div>

        </section>

        <SlotPicker
          doctor={currentDoctor}
          date={visitDate}
          onDateChange={setVisitDate}
          value={slot}
          onChange={setSlot}
        />

      </form>
    </Modal>
  );
}

function StepTitle({ n, title, hint }: { n: number; title: string; hint?: string }) {
  return (
    <div className="sm:col-span-2">
      <p className="flex items-center gap-2 text-[14px] font-semibold text-foreground">
        <span className="grid size-5 place-items-center rounded-full bg-primary/12 text-[11px] font-bold text-primary">{n}</span>
        {title}
      </p>
      {hint ? <p className="mt-0.5 pl-7 text-[12px] text-muted-foreground">{hint}</p> : null}
    </div>
  );
}
