"use client";

import { ApiError } from "@/api/client";
import {
  ID_PROOF_LABEL,
  createReceptionist,
  receptionistsQuery,
  updateReceptionist,
  uploadStaffPhoto,
  type IdProofType,
  type Receptionist,
  type StaffProfileInput,
} from "@/api/staff/staff.api";
import { LocationFields } from "@/components/forms/location-fields";
import { Button } from "@/components/ui/button";
import { Input, labelClass } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { PasswordRules, passwordIssue } from "@/components/ui/password-rules";
import { emptyLocation, type ClinicLocationValue } from "@/lib/india";
import { emailProblem, nameProblem } from "@/lib/signup-checks";
import { cn } from "@/lib/utils";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Camera, Eye, EyeOff, Loader2, Wand2 } from "lucide-react";
import { useState, type ReactNode } from "react";

const WEEK = [
  { value: 1, label: "Mon" },
  { value: 2, label: "Tue" },
  { value: 3, label: "Wed" },
  { value: 4, label: "Thu" },
  { value: 5, label: "Fri" },
  { value: 6, label: "Sat" },
  { value: 0, label: "Sun" },
];

/** "Mon–Sat, 9:00 am – 6:00 pm": the line shown on the card. */
function shiftText(start: string, end: string, days: number[]) {
  const ampm = (value: string) => {
    const [h, m] = value.split(":").map(Number) as [number, number];
    return `${((h + 11) % 12) + 1}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "am" : "pm"}`;
  };
  const order = [1, 2, 3, 4, 5, 6, 0];
  const picked = order.filter((day) => days.includes(day));
  const name = (day: number) => WEEK.find((row) => row.value === day)!.label;
  const contiguous = picked.length > 1 && picked.every((day, index) => index === 0 || order.indexOf(day) === order.indexOf(picked[index - 1]!) + 1);
  const dayPart = picked.length === 7 ? "Every day" : contiguous ? `${name(picked[0]!)}–${name(picked.at(-1)!)}` : picked.map(name).join(", ");
  return `${dayPart}, ${ampm(start)} – ${ampm(end)}`;
}

const selectClass = "h-11 w-full rounded-xl border border-input bg-card px-3 text-[14px] text-foreground outline-none focus-visible:border-primary";

/** A strong password the owner can read out: letters, digits and a symbol, from the browser's secure random. */
function generatePassword() {
  const pick = (set: string) => set[crypto.getRandomValues(new Uint32Array(1))[0]! % set.length]!;
  const lower = "abcdefghjkmnpqrstuvwxyz";
  const upper = "ABCDEFGHJKMNPQRSTUVWXYZ";
  const digits = "23456789";
  return [pick(upper), ...Array.from({ length: 6 }, () => pick(lower)), pick(digits), pick(digits), pick("!@#$%")].join("");
}

/** "+919876543210" → "98765 43210"; what the field shows. */
const localMobile = (value: string | null | undefined) => {
  const digits = (value ?? "").replace(/\D/g, "").replace(/^91(?=\d{10}$)/, "");
  return digits.length === 10 ? `${digits.slice(0, 5)} ${digits.slice(5)}` : digits;
};
const mobileOk = (value: string) => /^[6-9]\d{9}$/.test(value.replace(/\D/g, "").replace(/^91(?=\d{10}$)/, ""));

function Group({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <fieldset className="space-y-3 rounded-2xl border border-border/70 p-4">
      <legend className="px-1 text-[12px] font-semibold tracking-[0.06em] text-muted-foreground uppercase">{title}</legend>
      {hint ? <p className="-mt-1 text-[12px] text-muted-foreground">{hint}</p> : null}
      {children}
    </fieldset>
  );
}

function PhoneInput({ id, value, onChange, required }: { id: string; value: string; onChange: (value: string) => void; required?: boolean }) {
  return (
    <div className="flex h-11 items-stretch overflow-hidden rounded-xl border border-input bg-card focus-within:border-primary">
      <span className="grid place-items-center border-r border-input bg-muted/50 px-3 text-[13px] font-medium text-muted-foreground">+91</span>
      <input
        id={id}
        inputMode="numeric"
        autoComplete="off"
        required={required}
        value={value}
        onChange={(event) => onChange(event.target.value.replace(/[^\d\s]/g, "").slice(0, 11))}
        placeholder="98765 43210"
        className="min-w-0 flex-1 bg-transparent px-3 text-[14px] outline-none"
      />
    </div>
  );
}

type Created = { name: string; email: string; password: string };

/**
 * Add or edit a reception login with everything the clinic keeps about the person: how to reach
 * them and an emergency contact, birthday, address, joining date, shift, pay and an ID proof.
 * Required: name, email, mobile and joining date (and a password when adding).
 */
export function ReceptionForm({
  open,
  onClose,
  person,
  role = "receptionist",
  today,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  /** Editing this login; adding when absent. */
  person?: Receptionist | null;
  role?: "receptionist" | "collector";
  today: string;
  onCreated?: (created: Created) => void;
}) {
  const queryClient = useQueryClient();
  const profile = person?.profile ?? null;
  const editing = Boolean(person);
  const [name, setName] = useState(person?.name ?? "");
  const [email, setEmail] = useState(person?.email ?? "");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [mobile, setMobile] = useState(localMobile(profile?.mobile));
  const [altName, setAltName] = useState(profile?.altContactName ?? "");
  const [altPhone, setAltPhone] = useState(localMobile(profile?.altContactPhone));
  const [dob, setDob] = useState(profile?.dob ?? "");
  const [gender, setGender] = useState<"" | "female" | "male" | "other">(profile?.gender ?? "");
  const [location, setLocation] = useState<ClinicLocationValue>(
    profile?.location ? { addressLine: profile.location.addressLine, city: profile.location.city, state: profile.location.state, pincode: profile.location.pincode } : emptyLocation,
  );
  const [joinedOn, setJoinedOn] = useState(profile?.joinedOn ?? today);
  const [shiftStart, setShiftStart] = useState(profile?.shiftStart ?? "09:00");
  const [shiftEnd, setShiftEnd] = useState(profile?.shiftEnd ?? "18:00");
  const [workDays, setWorkDays] = useState<number[]>(profile?.workDays ?? [1, 2, 3, 4, 5, 6]);
  const [salary, setSalary] = useState(profile?.salary != null ? String(profile.salary) : "");
  const [idType, setIdType] = useState<"" | IdProofType>(profile?.idProofType ?? "");
  const [idNumber, setIdNumber] = useState(profile?.idProofNumber ?? "");
  const [photoUrl, setPhotoUrl] = useState(profile?.photoUrl ?? null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [touched, setTouched] = useState(false);

  const issues = {
    name: nameProblem(name, "person"),
    email: email.trim() ? emailProblem(email) : "Enter their work email.",
    password: editing ? null : passwordIssue(password),
    mobile: mobileOk(mobile) ? null : "Enter their 10-digit mobile number, starting with 6, 7, 8 or 9.",
    altPhone: altPhone.trim() && !mobileOk(altPhone) ? "Enter a 10-digit mobile number." : null,
    altName: altPhone.trim() && !altName.trim() ? "Add the contact's name." : null,
    joinedOn: joinedOn ? null : "Enter the joining date.",
    idNumber: idType && !idNumber.trim() ? "Enter the ID number." : null,
    shift: !shiftStart || !shiftEnd || shiftEnd <= shiftStart ? "The shift must end after it starts." : workDays.length === 0 ? "Choose at least one working day." : null,
  };
  const firstIssue = Object.values(issues).find(Boolean) ?? null;

  function body(): StaffProfileInput {
    const anyAddress = location.addressLine.trim() || location.city.trim() || location.pincode.trim();
    return {
      mobile,
      altContactName: altName.trim() || null,
      altContactPhone: altPhone.trim() || null,
      dob: dob || null,
      gender: gender || null,
      location: anyAddress ? location : null,
      joinedOn,
      idProofType: idType || null,
      idProofNumber: idType ? idNumber.trim() : null,
      shift: shiftText(shiftStart, shiftEnd, workDays),
      shiftStart,
      shiftEnd,
      workDays,
      salary: salary.trim() ? Number(salary) : null,
    };
  }

  const save = useMutation({
    mutationFn: async () => {
      if (person) return updateReceptionist(person.id, { name: name.trim(), email: email.trim(), profile: body() });
      return createReceptionist({ name: name.trim(), email: email.trim(), password, role, profile: body() });
    },
    onSuccess: async (result) => {
      await queryClient.invalidateQueries({ queryKey: receptionistsQuery.queryKey });
      await queryClient.invalidateQueries({ queryKey: ["staff-access"] });
      if (!person) onCreated?.({ name: name.trim(), email: email.trim(), password });
      else if ("emailChanged" in result && result.emailChanged) onCreated?.({ name: name.trim(), email: email.trim(), password: "" });
      onClose();
    },
    onError: (reason) => setError(reason instanceof ApiError ? reason.message : "Could not save"),
  });

  function pickPhoto(file: File | undefined) {
    if (!file || !person) return;
    if (file.size > 4 * 1024 * 1024) {
      setError("Choose a photo under 4 MB.");
      return;
    }
    setUploading(true);
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const result = await uploadStaffPhoto(person.id, String(reader.result), file.type);
        setPhotoUrl(result.url);
        await queryClient.invalidateQueries({ queryKey: receptionistsQuery.queryKey });
      } catch (reason) {
        setError(reason instanceof ApiError ? reason.message : "Could not upload the photo");
      } finally {
        setUploading(false);
      }
    };
    reader.onerror = () => setUploading(false);
    reader.readAsDataURL(file);
  }

  const show = (key: keyof typeof issues) => (touched && issues[key] ? <span className="text-[11.5px] font-normal text-destructive">{issues[key]}</span> : null);
  const who = role === "collector" ? "collector" : "receptionist";

  return (
    <Modal
      open={open}
      placement="right"
      title={editing ? `Edit ${person?.name}` : `Add a ${who}`}
      description={editing ? "Changes apply at once. A new email signs them out." : "They sign in with this email and password. Their details stay with the clinic."}
      onClose={onClose}
    >
      <form
        className="flex flex-col gap-4"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          setTouched(true);
          setError("");
          if (firstIssue) return;
          save.mutate();
        }}
      >
        {editing ? (
          <div className="flex items-center gap-4">
            <span className="relative grid size-16 shrink-0 place-items-center overflow-hidden rounded-2xl bg-primary/10 text-[18px] font-semibold text-primary">
              {photoUrl ? <img src={photoUrl} alt="" className="size-full object-cover" /> : (person?.name ?? "?").slice(0, 1).toUpperCase()}
              {uploading ? (
                <span className="absolute inset-0 grid place-items-center bg-background/70">
                  <Loader2 className="size-5 animate-spin" />
                </span>
              ) : null}
            </span>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-2 text-[13px] font-medium ring-1 ring-border hover:bg-muted">
              <Camera className="size-4" />
              {photoUrl ? "Change photo" : "Add photo"}
              <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(event) => pickPhoto(event.target.files?.[0])} />
            </label>
          </div>
        ) : null}

        <Group title="Login">
          <label className={labelClass}>
            <span className="flex justify-between gap-2">Full name *{show("name")}</span>
            <Input value={name} onChange={(event) => setName(event.target.value)} placeholder="Priya Shah" autoComplete="off" />
          </label>
          <label className={labelClass}>
            <span className="flex justify-between gap-2">Work email *{show("email")}</span>
            <Input type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="priya@clinic.com" autoComplete="off" />
          </label>
          {!editing ? (
            <div className={labelClass}>
              <span className="flex items-center justify-between">
                <label htmlFor="reception-password">Password *</label>
                <button
                  type="button"
                  onClick={() => {
                    setPassword(generatePassword());
                    setShowPassword(true);
                  }}
                  className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-primary hover:underline"
                >
                  <Wand2 className="size-3.5" />
                  Make one for me
                </button>
              </span>
              <div className="relative">
                <Input id="reception-password" className="pr-10 font-mono" type={showPassword ? "text" : "password"} value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" />
                <button
                  type="button"
                  onClick={() => setShowPassword((value) => !value)}
                  className="absolute top-1/2 right-2 grid size-7 -translate-y-1/2 place-items-center rounded-md text-muted-foreground hover:bg-muted"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
              {password ? <PasswordRules password={password} className="mt-1 grid grid-cols-1 gap-x-3 sm:grid-cols-2" /> : null}
            </div>
          ) : null}
        </Group>

        <Group title="Contact">
          <div className={labelClass}>
            <label htmlFor="reception-mobile" className="flex justify-between gap-2">
              Mobile number *{show("mobile")}
            </label>
            <PhoneInput id="reception-mobile" value={mobile} onChange={setMobile} required />
          </div>
          <div className="grid gap-3">
            <label className={labelClass}>
              <span className="flex justify-between gap-2">Emergency contact{show("altName")}</span>
              <Input value={altName} onChange={(event) => setAltName(event.target.value)} placeholder="Name and relation, e.g. Ramesh (father)" autoComplete="off" />
            </label>
            <div className={labelClass}>
              <label htmlFor="reception-alt" className="flex justify-between gap-2">
                Emergency contact&apos;s number{show("altPhone")}
              </label>
              <PhoneInput id="reception-alt" value={altPhone} onChange={setAltPhone} />
            </div>
          </div>
        </Group>

        <Group title="Personal">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className={labelClass}>
              Date of birth
              <Input type="date" value={dob} max={today} onChange={(event) => setDob(event.target.value)} />
            </label>
            <label className={labelClass}>
              Gender
              <select className={selectClass} value={gender} onChange={(event) => setGender(event.target.value as typeof gender)}>
                <option value="">Not given</option>
                <option value="female">Female</option>
                <option value="male">Male</option>
                <option value="other">Other</option>
              </select>
            </label>
          </div>
        </Group>

        <Group title="Address" hint="Type the PIN code first: city and state fill in.">
          <LocationFields idPrefix="reception-location" value={location} onChange={setLocation} search={false} />
        </Group>

        <Group title="Work">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className={labelClass}>
              <span className="flex justify-between gap-2">Joining date *{show("joinedOn")}</span>
              <Input type="date" value={joinedOn} onChange={(event) => setJoinedOn(event.target.value)} />
            </label>
            <label className={labelClass}>
              Monthly salary (₹)
              <Input inputMode="numeric" value={salary} onChange={(event) => setSalary(event.target.value.replace(/\D/g, "").slice(0, 8))} placeholder="Only you see this" />
            </label>
          </div>
          <div className={labelClass}>
            <span className="flex justify-between gap-2">Shift{show("shift")}</span>
            <div className="flex items-center gap-2">
              <Input type="time" aria-label="Shift starts" value={shiftStart} onChange={(event) => setShiftStart(event.target.value)} className="flex-1" />
              <span className="text-muted-foreground">to</span>
              <Input type="time" aria-label="Shift ends" value={shiftEnd} onChange={(event) => setShiftEnd(event.target.value)} className="flex-1" />
            </div>
            <span className="text-[11.5px] font-normal text-muted-foreground">Marked late when they punch in more than 10 minutes after the start.</span>
          </div>
          <div className={labelClass}>
            Working days
            <div className="flex flex-wrap gap-1.5">
              {WEEK.map((day) => {
                const on = workDays.includes(day.value);
                return (
                  <button
                    key={day.value}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setWorkDays((current) => (on ? current.filter((value) => value !== day.value) : [...current, day.value].sort()))}
                    className={cn("h-9 min-w-11 rounded-lg px-2 text-[12.5px] font-semibold ring-1 transition-colors", on ? "bg-primary text-primary-foreground ring-primary" : "ring-border text-muted-foreground hover:bg-muted")}
                  >
                    {day.label}
                  </button>
                );
              })}
            </div>
          </div>
        </Group>

        <Group title="ID proof" hint="Aadhaar is kept masked: only the last 4 digits are stored.">
          <div className="grid gap-3 sm:grid-cols-[11rem_minmax(0,1fr)]">
            <label className={labelClass}>
              Type
              <select
                className={selectClass}
                value={idType}
                onChange={(event) => {
                  setIdType(event.target.value as typeof idType);
                  setIdNumber("");
                }}
              >
                <option value="">None</option>
                {(Object.keys(ID_PROOF_LABEL) as IdProofType[]).map((key) => (
                  <option key={key} value={key}>
                    {ID_PROOF_LABEL[key]}
                  </option>
                ))}
              </select>
            </label>
            <label className={cn(labelClass, !idType && "opacity-50")}>
              <span className="flex justify-between gap-2">Number{show("idNumber")}</span>
              <Input
                value={idNumber}
                disabled={!idType}
                onChange={(event) => setIdNumber(event.target.value.toUpperCase())}
                placeholder={idType === "aadhaar" ? "1234 5678 9012" : idType === "pan" ? "ABCDE1234F" : idType === "voter" ? "ABC1234567" : idType === "driving" ? "GJ0120190012345" : ""}
                autoComplete="off"
              />
            </label>
          </div>
        </Group>

        {touched && firstIssue ? <p className="rounded-xl bg-destructive/8 px-3 py-2 text-[12.5px] font-medium text-destructive">{firstIssue}</p> : null}
        {error ? <p role="alert" className="rounded-xl bg-destructive/8 px-3 py-2 text-[12.5px] font-medium text-destructive">{error}</p> : null}
        <div className="sticky bottom-0 -mx-1 flex gap-2 border-t border-border/70 bg-card px-1 pt-3 pb-1 shadow-[0_32px_0_0_var(--card)]">
          <Button type="button" variant="outline" className="h-11 flex-1 rounded-xl" onClick={onClose} disabled={save.isPending}>
            Cancel
          </Button>
          <Button type="submit" className="h-11 flex-[2] rounded-xl font-semibold" loading={save.isPending}>
            {editing ? "Save changes" : `Add ${who}`}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
