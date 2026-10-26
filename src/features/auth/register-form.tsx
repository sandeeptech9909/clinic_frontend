"use client";

import { registerClinic, type RegisterClinicInput } from "@/api/auth/auth.api";
import { ApiError } from "@/api/client";
import { useMutation } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { AUTH_BTN, AUTH_FIELD, AuthFrame } from "./auth-frame";
import { DevCredentialsHelper } from "./dev-credentials";
import { SetupFlow } from "./setup-flow";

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

type ClinicPlanChoice = "starter" | "pro" | "enterprise";

const PLAN_COPY: Record<ClinicPlanChoice, string> = {
  starter: "Starter · 1 doctor. This booking code is the clinic URL.",
  pro: "Pro · 2 months free. This booking code is the clinic URL.",
  enterprise: "Enterprise · up to 50 doctors. This booking code is the clinic URL.",
};

function planFromQuery(value: string | null): ClinicPlanChoice {
  if (value === "starter" || value === "enterprise" || value === "pro") return value;
  return "pro";
}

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
  const search = useSearchParams();
  const plan = planFromQuery(search.get("plan"));
  const [step, setStep] = useState(0);

  const [country, setCountry] = useState<"IN" | "US">("IN");
  const [clinicName, setClinicName] = useState("");
  const [slug, setSlug] = useState("");
  const [isSlugManual, setIsSlugManual] = useState(false);
  const [specialty, setSpecialty] = useState(SPECIALTIES[0] as string);
  const [address, setAddress] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [ownerEmail, setOwnerEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState("");
  const [registeredResult, setRegisteredResult] = useState<{
    clinicName: string;
    email: string;
    verificationEmailSent: boolean;
  } | null>(null);

  const handleClinicNameChange = (val: string) => {
    setClinicName(val);
    if (!isSlugManual) setSlug(slugify(val));
  };

  useEffect(() => {
    const raw = search.get("plan");
    if (raw === "starter" || raw === "pro" || raw === "enterprise") return;
    const next = new URLSearchParams(search.toString());
    next.set("plan", "pro");
    router.replace(`/register?${next.toString()}`, { scroll: false });
  }, [router, search]);

  function selectPlan(nextPlan: ClinicPlanChoice) {
    const next = new URLSearchParams(search.toString());
    next.set("plan", nextPlan);
    router.replace(`/register?${next.toString()}`, { scroll: false });
  }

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
        phone: phone.trim(),
        specialty,
        address: address.trim() || undefined,
        country,
        currency,
        currencySymbol,
        dateFormat,
        timezone,
        phoneCountryCode,
        plan,
      };
      return registerClinic(payload);
    },
    onSuccess: (res) => {
      setRegisteredResult({
        clinicName: res.clinicName,
        email: res.email,
        verificationEmailSent: res.verificationEmailSent,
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
    if (!ownerEmail.trim() || !ownerEmail.includes("@")) return setError("Enter the clinic email.");
    if (step === 0) { setStep(1); return; }
    if (!ownerName.trim()) return setError("Enter the clinic owner's name.");
    if (!phone.trim()) return setError("Enter the clinic desk mobile number.");

    mutation.mutate();
  };

  if (registeredResult) {
    return (
      <AuthFrame mode="register">
        <div className="auth-stepper" aria-label="Verify the clinic email">
          <span><b>✓</b>Your practice</span><i/>
          <span><b>✓</b>Your account</span><i/>
          <span className="is-active"><b>3</b>Verify email</span>
        </div>
        <div className="mt-6">
          <SetupFlow
            email={registeredResult.email}
            clinicName={registeredResult.clinicName}
            emailSent={registeredResult.verificationEmailSent}
            sendOnOpen={!registeredResult.verificationEmailSent}
          />
        </div>
      </AuthFrame>
    );
  }

  return (
    <AuthFrame mode="register">
      <h1>Create your clinic workspace.</h1>
      <p className="mt-3">The clinic email is the owner login. The password is chosen after the email code. Doctors are added later, each with their own email. One free trial per clinic email and mobile number.</p>
      <div className="auth-stepper" aria-label={`Step ${step + 1} of 3`}><span className={step===0?"is-active":""}><b>{step===0?"1":"✓"}</b>Your practice</span><i/><span className={step===1?"is-active":""}><b>2</b>Your account</span><i/><span><b>3</b>Verify</span></div>
      <form onSubmit={handleSubmit}>
        <fieldset className="auth-fieldset" hidden={step!==0} disabled={step!==0}>
          <legend className="sr-only">Your practice details</legend>
          <div><label htmlFor="reg-clinic">Clinic name</label><input id="reg-clinic" className={AUTH_FIELD} value={clinicName} type="text" placeholder="e.g. Greenfield Clinic" autoComplete="organization" onChange={e=>handleClinicNameChange(e.target.value)} required/></div>
          <div className="auth-field-grid"><div><label htmlFor="reg-slug">Clinic booking code</label><input id="reg-slug" className={AUTH_FIELD} value={slug} type="text" placeholder="greenfield-clinic" onChange={e=>{setIsSlugManual(true);setSlug(slugify(e.target.value));}} required/><p className="auth-register-hint">Used with BOOK on WhatsApp.</p></div><div><label htmlFor="reg-specialty">Specialty</label><select id="reg-specialty" className={AUTH_FIELD} value={specialty} onChange={e=>setSpecialty(e.target.value)}>{SPECIALTIES.map(s=><option key={s} value={s}>{s}</option>)}</select></div></div>
          <div><label htmlFor="reg-address">City / area <span className="text-muted-foreground">(optional)</span></label><input id="reg-address" className={AUTH_FIELD} value={address} type="text" placeholder="e.g. Ahmedabad, Gujarat" autoComplete="address-level2" onChange={e=>setAddress(e.target.value)}/></div>
          <div>
            <p className="mb-2 text-sm text-muted-foreground" id="reg-plan-label">Plan</p>
            <div className="grid grid-cols-3 gap-2" role="group" aria-labelledby="reg-plan-label">
              {(["starter", "pro", "enterprise"] as const).map((item) => (
                <button key={item} className={`h-11 rounded-lg border text-sm font-medium capitalize ${plan === item ? "border-[#0f766e] bg-[#0f766e] text-white" : "border-border bg-background"}`} type="button" aria-pressed={plan === item} onClick={() => selectPlan(item)}>{item}</button>
              ))}
            </div>
            <p className="auth-register-hint">{PLAN_COPY[plan]}</p>
          </div>
          <div><label htmlFor="reg-phone">Clinic mobile number</label><div className="flex gap-2"><button className="h-12 shrink-0 rounded-lg border border-border bg-muted/50 px-3 text-xs font-medium" type="button" onClick={()=>setCountry(isIndia?"US":"IN")} aria-label={`Country ${isIndia?"India":"United States"}. Switch country.`}>{isIndia?"🇮🇳 +91":"🇺🇸 +1"}</button><input id="reg-phone" className={AUTH_FIELD} value={phone} type="tel" autoComplete="tel-national" placeholder={isIndia?"98765 43210":"555 234 5678"} onChange={e=>handlePhoneChange(e.target.value)} required/></div><p className="auth-register-hint">Your region sets currency and clinic date format.</p></div>
          <div><label htmlFor="reg-email">Clinic email</label><input id="reg-email" className={AUTH_FIELD} value={ownerEmail} type="email" autoComplete="email" placeholder="clinic@example.com" onChange={e=>setOwnerEmail(e.target.value)} required/><p className="auth-register-hint">This signs the clinic in. It is not a doctor login.</p></div>
        </fieldset>
        <fieldset className="auth-fieldset" hidden={step!==1} disabled={step!==1}>
          <legend className="sr-only">Owner account details</legend>
          <div><label htmlFor="reg-owner">Clinic owner name</label><input id="reg-owner" className={AUTH_FIELD} value={ownerName} type="text" autoComplete="name" placeholder="Sandeep Prajapati" onChange={e=>setOwnerName(e.target.value)} required/><p className="auth-register-hint">The password is set after the 6-digit code arrives.</p></div>
        </fieldset>
        {error?<div role="alert" className="mt-4">{error}{error.includes("Send the code again") ? <button className="mt-2 block font-semibold underline" type="button" onClick={() => setRegisteredResult({ clinicName: clinicName.trim() || "your clinic", email: ownerEmail.trim().toLowerCase(), verificationEmailSent: false })}>Send the code again</button> : null}</div>:null}
        <div className="auth-register-actions">{step===1&&<button className="auth-back" type="button" disabled={mutation.isPending} onClick={()=>{setStep(0);setError("");}}>← Back</button>}<button className={AUTH_BTN} type="submit" disabled={mutation.isPending}>{mutation.isPending?"Sending the code…":step===0?"Continue to your account →":"Send verification code"}</button></div>
      </form>
      <p className="auth-switch">Already have a workspace? <Link href="/login">Sign in</Link></p>
      <DevCredentialsHelper onFillDemoRegister={handleDevFillRegister} mode="register"/>
    </AuthFrame>
  );
}
