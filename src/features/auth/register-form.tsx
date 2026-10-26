"use client";

import { registerClinic, sessionQuery, type RegisterClinicInput } from "@/api/auth/auth.api";
import { ApiError, setToken } from "@/api/client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Eye, EyeOff } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AUTH_BTN, AUTH_FIELD, AuthFrame } from "./auth-frame";
import { DevCredentialsHelper } from "./dev-credentials";

const SPECIALTIES = [
  "General Physician / Internal Medicine",
  "Pediatrics & Child Care",
  "Cardiology & Heart Care",
  "Dental Surgery & Orthodontics",
  "Dermatology & Cosmetology",
  "Orthopedics & Joint Care",
  "Gynecology & Obstetrics",
  "ENT (Ear, Nose, Throat)",
  "Ophthalmology / Eye Care",
  "Homeopathy & AYUSH",
  "Physiotherapy & Rehab",
  "Multi-Specialty Polyclinic",
] as const;

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, "")
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function RegisterForm() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const queryClient = useQueryClient();

  const [country, setCountry] = useState<"IN" | "US">("IN");
  const [clinicName, setClinicName] = useState("");
  const [slug, setSlug] = useState("");
  const [isSlugManual, setIsSlugManual] = useState(false);
  const [specialty, setSpecialty] = useState(SPECIALTIES[0] as string);
  const [address, setAddress] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [ownerEmail, setOwnerEmail] = useState("");
  const [ownerPassword, setOwnerPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [phone, setPhone] = useState("");
  const [error, setError] = useState("");
  const [registeredResult, setRegisteredResult] = useState<{
    clinicName: string;
    slug: string;
    ownerEmail: string;
    trialEndsAt: string | null;
    trialDays: number;
    welcomeEmailSent: boolean;
  } | null>(null);

  const handleClinicNameChange = (val: string) => {
    setClinicName(val);
    if (!isSlugManual) setSlug(slugify(val));
  };

  useEffect(() => {
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
      if (/America|US|New_York|Chicago|Los_Angeles|Denver|Phoenix/.test(tz)) {
        setCountry("US");
      }
    } catch {
      // keep IN
    }
  }, []);

  const handlePhoneChange = (val: string) => {
    setPhone(val);
    setError("");
    const trimmed = val.trim();
    const digits = trimmed.replace(/\D/g, "");
    if (trimmed.startsWith("+1") || (digits.length === 11 && digits.startsWith("1"))) {
      setCountry("US");
    } else if (
      trimmed.startsWith("+91") ||
      (digits.length === 12 && digits.startsWith("91")) ||
      (digits.length === 10 && /^[6-9]/.test(digits))
    ) {
      setCountry("IN");
    }
  };

  const handleDevFillRegister = (demo: {
    clinicName: string;
    slug: string;
    ownerName: string;
    ownerEmail: string;
    password: string;
    phone: string;
    address: string;
  }) => {
    setClinicName(demo.clinicName);
    setSlug(demo.slug);
    setIsSlugManual(true);
    setOwnerName(demo.ownerName);
    setOwnerEmail(demo.ownerEmail);
    setOwnerPassword(demo.password);
    setConfirmPassword(demo.password);
    setPhone(demo.phone);
    setAddress(demo.address);
    setError("");
    handlePhoneChange(demo.phone);
  };

  const isIndia = country === "IN";
  const currency = isIndia ? ("INR" as const) : ("USD" as const);
  const currencySymbol = isIndia ? "₹" : "$";
  const dateFormat = isIndia ? ("DD/MM/YYYY" as const) : ("MM/DD/YYYY" as const);
  const timezone = isIndia ? "Asia/Kolkata" : "America/New_York";
  const phoneCountryCode = isIndia ? "+91" : "+1";

  const mutation = useMutation({
    mutationFn: () => {
      const payload: RegisterClinicInput = {
        clinicName: clinicName.trim(),
        slug: slug.trim().toLowerCase(),
        ownerName: ownerName.trim(),
        ownerEmail: ownerEmail.trim().toLowerCase(),
        ownerPassword,
        phone: phone.trim(),
        specialty,
        address: address.trim() || undefined,
        country,
        currency,
        currencySymbol,
        dateFormat,
        timezone,
        phoneCountryCode,
      };
      return registerClinic(payload);
    },
    onSuccess: async (res) => {
      setToken(res.token);
      await queryClient.invalidateQueries({ queryKey: sessionQuery.queryKey });
      setRegisteredResult({
        clinicName: res.clinic.name,
        slug: res.clinic.slug,
        ownerEmail: ownerEmail.trim(),
        trialEndsAt: res.clinic.trialEndsAt,
        trialDays: res.clinic.trialDays,
        welcomeEmailSent: res.welcomeEmailSent,
      });
    },
    onError: (reason) => {
      setError(
        reason instanceof ApiError
          ? reason.message
          : "Registration failed. Please check your details and try again.",
      );
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!clinicName.trim()) return setError("Enter your clinic or hospital name.");
    if (!slug.trim()) return setError("Enter a unique clinic URL handle.");
    if (!specialty.trim()) return setError("Select your primary specialty.");
    if (!phone.trim()) return setError("Enter the clinic desk mobile number.");
    if (step === 0) { setStep(1); return; }
    if (!ownerName.trim()) return setError("Enter the doctor or clinic owner name.");
    if (!ownerEmail.trim()) return setError("Enter a valid work email.");
    if (ownerPassword.length < 8) return setError("Password must be at least 8 characters.");
    if (ownerPassword !== confirmPassword) return setError("Passwords do not match.");
    if (!phone.trim()) return setError("Enter the clinic desk mobile number.");

    mutation.mutate();
  };

  if (registeredResult) {
    return (
      <AuthFrame mode="register">
        <h1 className="text-[32px] font-semibold leading-tight tracking-tight">Clinic is ready</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          <strong className="font-medium text-foreground">{registeredResult.clinicName}</strong> · Pro · 2-month trial
        </p>
        <div className="mt-8 space-y-3 rounded-xl bg-muted p-4 text-sm">
          <div className="flex items-center justify-between gap-3">
            <span className="text-muted-foreground">WhatsApp</span>
            <span className="font-mono text-xs font-medium">BOOK {registeredResult.slug}</span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-muted-foreground">Trial until</span>
            <span className="text-xs font-medium">
              {registeredResult.trialEndsAt
                ? new Date(registeredResult.trialEndsAt).toLocaleDateString()
                : "60 days"}
            </span>
          </div>
        </div>
        <button className={`${AUTH_BTN} mt-6`} type="button" onClick={() => router.replace("/app")}>
          Open clinic desk
        </button>
      </AuthFrame>
    );
  }

  return (
    <AuthFrame mode="register">
      <h1>Create your clinic workspace.</h1>
      <p className="mt-3">A connected clinic starts here. The 2-month trial is on Pro, with no card required. One trial per email and mobile number.</p>
      <div className="auth-stepper" aria-label={`Step ${step + 1} of 2`}><span className={step===0?"is-active":""}><b>{step===0?"1":"✓"}</b>Your practice</span><i/><span className={step===1?"is-active":""}><b>2</b>Your account</span></div>
      <form onSubmit={handleSubmit}>
        <fieldset className="auth-fieldset" hidden={step!==0} disabled={step!==0}>
          <legend className="sr-only">Your practice details</legend>
          <div><label htmlFor="reg-clinic">Clinic name</label><input id="reg-clinic" className={AUTH_FIELD} value={clinicName} type="text" placeholder="e.g. Greenfield Clinic" autoComplete="organization" onChange={e=>handleClinicNameChange(e.target.value)} required/></div>
          <div className="auth-field-grid"><div><label htmlFor="reg-slug">Clinic booking code</label><input id="reg-slug" className={AUTH_FIELD} value={slug} type="text" placeholder="greenfield-clinic" onChange={e=>{setIsSlugManual(true);setSlug(slugify(e.target.value));}} required/><p className="auth-register-hint">Used with BOOK on WhatsApp.</p></div><div><label htmlFor="reg-specialty">Specialty</label><select id="reg-specialty" className={AUTH_FIELD} value={specialty} onChange={e=>setSpecialty(e.target.value)}>{SPECIALTIES.map(s=><option key={s} value={s}>{s}</option>)}</select></div></div>
          <div><label htmlFor="reg-address">City / area <span className="text-muted-foreground">(optional)</span></label><input id="reg-address" className={AUTH_FIELD} value={address} type="text" placeholder="e.g. Ahmedabad, Gujarat" autoComplete="address-level2" onChange={e=>setAddress(e.target.value)}/></div>
          <div><label htmlFor="reg-phone">Clinic mobile number</label><div className="flex gap-2"><button className="h-12 shrink-0 rounded-lg border border-border bg-muted/50 px-3 text-xs font-medium" type="button" onClick={()=>setCountry(isIndia?"US":"IN")} aria-label={`Country ${isIndia?"India":"United States"}. Switch country.`}>{isIndia?"🇮🇳 +91":"🇺🇸 +1"}</button><input id="reg-phone" className={AUTH_FIELD} value={phone} type="tel" autoComplete="tel-national" placeholder={isIndia?"98765 43210":"555 234 5678"} onChange={e=>handlePhoneChange(e.target.value)} required/></div><p className="auth-register-hint">Your region sets currency and clinic date format.</p></div>
        </fieldset>
        <fieldset className="auth-fieldset" hidden={step!==1} disabled={step!==1}>
          <legend className="sr-only">Owner account details</legend>
          <div><label htmlFor="reg-owner">Your full name</label><input id="reg-owner" className={AUTH_FIELD} value={ownerName} type="text" autoComplete="name" placeholder="Dr. Arvind Sharma" onChange={e=>setOwnerName(e.target.value)} required/></div>
          <div><label htmlFor="reg-email">Work email</label><input id="reg-email" className={AUTH_FIELD} value={ownerEmail} type="email" autoComplete="email" placeholder="you@clinic.com" onChange={e=>setOwnerEmail(e.target.value)} required/></div>
          <div><label htmlFor="reg-password">Password</label><div className="relative"><input id="reg-password" className={`${AUTH_FIELD} pr-12`} type={showPassword?"text":"password"} value={ownerPassword} autoComplete="new-password" placeholder="At least 8 characters" minLength={8} onChange={e=>setOwnerPassword(e.target.value)} required/><button type="button" className="auth-password-button" onClick={()=>setShowPassword(!showPassword)} aria-label={showPassword?"Hide password":"Show password"} aria-pressed={showPassword}>{showPassword?<EyeOff size={17}/>:<Eye size={17}/>}</button></div></div>
          <div><label htmlFor="reg-confirm">Confirm password</label><input id="reg-confirm" className={AUTH_FIELD} type={showPassword?"text":"password"} value={confirmPassword} autoComplete="new-password" placeholder="Re-enter your password" onChange={e=>setConfirmPassword(e.target.value)} required/></div>
        </fieldset>
        {error?<div role="alert" className="mt-4">{error}</div>:null}
        <div className="auth-register-actions">{step===1&&<button className="auth-back" type="button" disabled={mutation.isPending} onClick={()=>{setStep(0);setError("");}}>← Back</button>}<button className={AUTH_BTN} type="submit" disabled={mutation.isPending}>{mutation.isPending?"Creating your workspace…":step===0?"Continue to your account →":"Create clinic workspace →"}</button></div>
      </form>
      <p className="auth-switch">Already have a workspace? <Link href="/login">Sign in</Link></p>
      <DevCredentialsHelper onFillDemoRegister={handleDevFillRegister} mode="register"/>
    </AuthFrame>
  );
}
