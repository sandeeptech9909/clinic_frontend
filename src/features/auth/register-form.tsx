"use client";

import { registerClinic, registrationStatus, resendVerification, type RegisterClinicInput } from "@/api/auth/auth.api";
import { ApiError } from "@/api/client";
import { Modal } from "@/components/ui/modal";
import { useMutation } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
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

type ClinicPlanChoice = "starter" | "pro" | "enterprise";

const PLAN_CHOICES: { id: ClinicPlanChoice; title: string; line: string; note: string }[] = [
  { id: "starter", title: "Starter", line: "1 doctor", note: "Shared WhatsApp line. Receptionist logins stay off." },
  { id: "pro", title: "Pro", line: "2 months free", note: "Up to 5 doctors, receptionist logins, and the clinic inbox." },
  { id: "enterprise", title: "Enterprise", line: "Up to 50 doctors", note: "Everything in Pro, plus priority support." },
];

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
  const [accountReady, setAccountReady] = useState(false);
  const [checkingEmail, setCheckingEmail] = useState(false);
  const resumed = useRef(false);
  const [linkNote, setLinkNote] = useState("");
  const [resending, setResending] = useState(false);
  const [verifyModal, setVerifyModal] = useState<{
    email: string;
    clinicName: string;
    emailSent: boolean;
    sendOnOpen: boolean;
  } | null>(null);

  const handleClinicNameChange = (val: string) => {
    setClinicName(val);
    if (!isSlugManual) setSlug(slugify(val));
  };

  useEffect(() => {
    const resume = search.get("resume")?.trim().toLowerCase() || "";
    if (!resume.includes("@") || resumed.current) return;
    resumed.current = true;
    setOwnerEmail(resume);
    setVerifyModal({ email: resume, clinicName: "your clinic", emailSent: false, sendOnOpen: true });
  }, [search]);

  useEffect(() => {
    if (!verifyModal?.sendOnOpen) return;
    const email = verifyModal.email;
    setVerifyModal((current) => current ? { ...current, sendOnOpen: false } : current);
    setResending(true);
    void resendVerification(email)
      .then((result) => {
        setLinkNote(result.sent === false
          ? "That inbox did not accept the link. Check the clinic email. If the password is already set, sign in."
          : "A new verification link is on its way.");
      })
      .catch(() => setLinkNote("The verification link could not be sent. Try again in a moment."))
      .finally(() => setResending(false));
  }, [verifyModal]);

  function openVerification(email: string, clinicName: string, emailSent: boolean) {
    setAccountReady(false);
    setError("");
    setLinkNote("");
    setVerifyModal({
      email,
      clinicName: clinicName || "your clinic",
      emailSent,
      sendOnOpen: !emailSent,
    });
  }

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
    setError("");
    const trimmed = val.trim();
    let digits = trimmed.replace(/\D/g, "");
    if (trimmed.startsWith("+1") || (digits.length === 11 && digits.startsWith("1"))) {
      setCountry("US");
      digits = digits.replace(/^1/, "");
    } else if (trimmed.startsWith("+91") || (digits.length >= 12 && digits.startsWith("91"))) {
      setCountry("IN");
      digits = digits.replace(/^91/, "");
    } else if (digits.length === 11 && digits.startsWith("0")) {
      digits = digits.slice(1);
    }
    setPhone(digits.slice(0, 10));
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
      openVerification(res.email, res.clinicName, res.verificationEmailSent);
    },
    onError: (reason) => {
      const pending = reason instanceof ApiError && (reason.code === "verification_pending" || reason.message.includes("verification link") || reason.message.includes("verification code") || reason.message.includes("Send the code again"));
      if (pending) {
        openVerification(ownerEmail.trim().toLowerCase(), clinicName.trim(), false);
        return;
      }
      const ready = reason instanceof ApiError && (reason.code === "account_ready" || reason.message.includes("already set up") || reason.message.includes("Please log in"));
      setAccountReady(ready);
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
    if (phone.replace(/\D/g, "").length !== 10) return setError("Enter a 10-digit clinic mobile number.");
    if (!ownerEmail.trim() || !ownerEmail.includes("@")) return setError("Enter the clinic email.");
    if (step === 0) {
      const email = ownerEmail.trim().toLowerCase();
      setCheckingEmail(true);
      void registrationStatus(email)
        .then((status) => {
          if (status.state === "pending") {
            openVerification(email, clinicName.trim(), false);
            return;
          }
          if (status.state === "ready") {
            setAccountReady(true);
            setError("This clinic email is already set up. Sign in with it.");
            return;
          }
          if (status.state === "archived") {
            setError(
              "This email already opened a ClinicTurn clinic. One trial per email — contact support to reopen it.",
            );
            return;
          }
          setStep(1);
        })
        .catch(() => setStep(1))
        .finally(() => setCheckingEmail(false));
      return;
    }
    if (!ownerName.trim()) return setError("Enter the clinic owner's name.");
    if (step === 1) { setStep(2); return; }
    if (phone.replace(/\D/g, "").length !== 10) return setError("Enter a 10-digit clinic mobile number.");

    mutation.mutate();
  };

  return (
    <AuthFrame mode="register">
      <h1>Create your clinic workspace.</h1>
      <p className="mt-3">The clinic email is the owner login. The password is chosen after you open the email link. Doctors are added later, each with their own email. One free trial per clinic email and mobile number.</p>
      <div className="auth-stepper" aria-label={`Step ${step + 1} of 3`}><span className={step===0?"is-active":""}><b>{step===0?"1":"✓"}</b>Practice</span><i/><span className={step===1?"is-active":""}><b>{step<=1?"2":"✓"}</b>Account</span><i/><span className={step===2?"is-active":""}><b>3</b>Plan</span></div>
      <form onSubmit={handleSubmit}>
        <fieldset className="auth-fieldset" hidden={step!==0} disabled={step!==0}>
          <legend className="sr-only">Your practice details</legend>
          <div><label htmlFor="reg-clinic">Clinic name</label><input id="reg-clinic" className={AUTH_FIELD} value={clinicName} type="text" placeholder="e.g. Greenfield Clinic" autoComplete="organization" onChange={e=>handleClinicNameChange(e.target.value)} required/></div>
          <div className="auth-field-grid"><div><label htmlFor="reg-slug">Clinic booking code</label><input id="reg-slug" className={AUTH_FIELD} value={slug} type="text" placeholder="greenfield-clinic" onChange={e=>{setIsSlugManual(true);setSlug(slugify(e.target.value));}} required/><p className="auth-register-hint">Used with BOOK on WhatsApp.</p></div><div><label htmlFor="reg-specialty">Specialty</label><select id="reg-specialty" className={AUTH_FIELD} value={specialty} onChange={e=>setSpecialty(e.target.value)}>{SPECIALTIES.map(s=><option key={s} value={s}>{s}</option>)}</select></div></div>
          <div><label htmlFor="reg-address">City / area <span className="text-muted-foreground">(optional)</span></label><input id="reg-address" className={AUTH_FIELD} value={address} type="text" placeholder="e.g. Ahmedabad, Gujarat" autoComplete="address-level2" onChange={e=>setAddress(e.target.value)}/></div>
          <div><label htmlFor="reg-phone">Clinic mobile number</label><div className="flex gap-2"><button className="h-12 shrink-0 rounded-lg border border-border bg-muted/50 px-3 text-xs font-medium" type="button" onClick={()=>setCountry(isIndia?"US":"IN")} aria-label={`Country ${isIndia?"India":"United States"}. Switch country.`}>{isIndia?"🇮🇳 +91":"🇺🇸 +1"}</button><input id="reg-phone" className={AUTH_FIELD} value={phone} type="tel" inputMode="numeric" autoComplete="tel-national" placeholder={isIndia?"9876543210":"5552345678"} onChange={e=>handlePhoneChange(e.target.value)} required/></div><p className="auth-register-hint">10 digits only. The country code is already set.</p></div>
          <div><label htmlFor="reg-email">Clinic email</label><input id="reg-email" className={AUTH_FIELD} value={ownerEmail} type="email" autoComplete="email" placeholder="clinic@example.com" onChange={e=>setOwnerEmail(e.target.value)} required/><p className="auth-register-hint">This signs the clinic in. It is not a doctor login.</p></div>
        </fieldset>
        <fieldset className="auth-fieldset" hidden={step!==1} disabled={step!==1}>
          <legend className="sr-only">Owner account details</legend>
          <div><label htmlFor="reg-owner">Clinic owner name</label><input id="reg-owner" className={AUTH_FIELD} value={ownerName} type="text" autoComplete="name" placeholder="Sandeep Prajapati" onChange={e=>setOwnerName(e.target.value)} required/><p className="auth-register-hint">The password is set after you open the email link. The plan comes next.</p></div>
        </fieldset>
        <fieldset className="auth-fieldset" hidden={step!==2} disabled={step!==2}>
          <legend className="sr-only">Choose a plan</legend>
          <div className="grid gap-2" role="radiogroup" aria-label="Plan">
            {PLAN_CHOICES.map((item) => {
              const selected = plan === item.id;
              return (
                <button
                  key={item.id}
                  className={`rounded-xl border px-4 py-3 text-left ${selected ? "border-[#0f766e] bg-[#0f766e]/8" : "border-border bg-background"}`}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => selectPlan(item.id)}
                >
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="text-sm font-semibold">{item.title}</span>
                    <span className="text-xs font-medium text-[#0f766e]">{item.line}</span>
                  </span>
                  <span className="mt-1 block text-sm text-muted-foreground">{item.note}</span>
                </button>
              );
            })}
          </div>
          <p className="auth-register-hint">The booking code {slug.trim() || "you chose"} stays the clinic URL on every plan.</p>
        </fieldset>
        {error?<div role="alert" className="mt-4">{error}{accountReady ? <Link className="mt-2 block font-semibold underline" href="/login">Sign in</Link> : null}</div>:null}
        <div className="auth-register-actions">{step>0&&<button className="auth-back" type="button" disabled={mutation.isPending || checkingEmail} onClick={()=>{setStep(step-1);setError("");setAccountReady(false);}}>← Back</button>}<button className={AUTH_BTN} type="submit" disabled={mutation.isPending || checkingEmail}>{mutation.isPending?"Sending the link…":checkingEmail?"Checking the clinic email…":step===0?"Continue to your account →":step===1?"Choose a plan →":"Send verification link"}</button></div>
      </form>
      <p className="auth-switch">Already have a workspace? <Link href="/login">Sign in</Link></p>
      <DevCredentialsHelper onFillDemoRegister={handleDevFillRegister} mode="register"/>
      <Modal
        open={Boolean(verifyModal)}
        title="Check your email"
        description={`A verification link is on its way to ${verifyModal?.email || "the clinic email"}${verifyModal?.clinicName ? ` for ${verifyModal.clinicName}` : ""}. Open it to verify the clinic and choose a password. The link expires in 15 minutes.`}
        onClose={() => setVerifyModal(null)}
        size="md"
      >
        {verifyModal ? (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              {verifyModal.emailSent
                ? "There is no code to type. The link opens the page where the password is set."
                : "If the last link did not arrive, send a new one. The password is chosen on that page."}
            </p>
            {linkNote ? <p className="text-sm text-muted-foreground">{linkNote}</p> : null}
            <button
              className={AUTH_BTN}
              type="button"
              disabled={resending}
              onClick={() => {
                setResending(true);
                setLinkNote("");
                void resendVerification(verifyModal.email)
                  .then((result) => {
                    setLinkNote(result.sent === false
                      ? "That inbox did not accept the link. Check the clinic email. If the password is already set, sign in."
                      : "A new verification link is on its way.");
                  })
                  .catch(() => setLinkNote("The verification link could not be sent. Try again in a moment."))
                  .finally(() => setResending(false));
              }}
            >
              {resending ? "Sending the link…" : "Send the link again"}
            </button>
          </div>
        ) : null}
      </Modal>
    </AuthFrame>
  );
}
