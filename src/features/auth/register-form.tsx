"use client";

import { registerClinic, registrationStatus, resendVerification, type RegisterClinicInput } from "@/api/auth/auth.api";
import { ApiError } from "@/api/client";
import { Modal } from "@/components/ui/modal";
import { landingUrl } from "@/lib/apps";
import { useMutation } from "@tanstack/react-query";
import { Check, MessageCircle } from "lucide-react";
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

const PRO_INCLUDES = [
  "Up to 5 doctors + receptionist logins",
  "WhatsApp tokens, live queue & booking QR",
  "Smart TV display, inbox & desk payments",
  "No credit card for the 2-month trial",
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
  const search = useSearchParams();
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

  const contactHref = `${landingUrl().replace(/\/$/, "")}/#contact`;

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
    setVerifyModal((current) => (current ? { ...current, sendOnOpen: false } : current));
    setResending(true);
    void resendVerification(email)
      .then((result) => {
        setLinkNote(
          result.sent === false
            ? "That inbox did not accept the link. Check the clinic email. If the password is already set, sign in."
            : "A new verification link is on its way.",
        );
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

  // Landing may deep-link with ?plan=starter|enterprise — normalize to Pro (only self-serve path).
  useEffect(() => {
    const raw = search.get("plan");
    if (raw === "pro") return;
    const next = new URLSearchParams(search.toString());
    next.set("plan", "pro");
    router.replace(`/register?${next.toString()}`, { scroll: false });
  }, [router, search]);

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
      // Always Pro — server also rejects starter/enterprise self-serve.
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
        plan: "pro",
      };
      return registerClinic(payload);
    },
    onSuccess: (res) => {
      openVerification(res.email, res.clinicName, res.verificationEmailSent);
    },
    onError: (reason) => {
      const pending =
        reason instanceof ApiError &&
        (reason.code === "verification_pending" ||
          reason.message.includes("verification link") ||
          reason.message.includes("verification code") ||
          reason.message.includes("Send the code again"));
      if (pending) {
        openVerification(ownerEmail.trim().toLowerCase(), clinicName.trim(), false);
        return;
      }
      const ready =
        reason instanceof ApiError &&
        (reason.code === "account_ready" ||
          reason.message.includes("already set up") ||
          reason.message.includes("Please log in"));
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
    if (step === 1) {
      setStep(2);
      return;
    }
    if (phone.replace(/\D/g, "").length !== 10) return setError("Enter a 10-digit clinic mobile number.");

    mutation.mutate();
  };

  return (
    <AuthFrame mode="register">
      <h1>Create your clinic workspace.</h1>
      <p className="mt-3">
        Open a <strong>2-month Pro trial</strong> — no card. Starter and Enterprise need a quick message to ClinicTurn
        admin first.
      </p>
      <div className="auth-stepper" aria-label={`Step ${step + 1} of 3`}>
        <span className={step === 0 ? "is-active" : ""}>
          <b>{step === 0 ? "1" : "✓"}</b>Practice
        </span>
        <i />
        <span className={step === 1 ? "is-active" : ""}>
          <b>{step <= 1 ? "2" : "✓"}</b>Account
        </span>
        <i />
        <span className={step === 2 ? "is-active" : ""}>
          <b>3</b>Trial
        </span>
      </div>
      <form onSubmit={handleSubmit}>
        <fieldset className="auth-fieldset" hidden={step !== 0} disabled={step !== 0}>
          <legend className="sr-only">Your practice details</legend>
          <div>
            <label htmlFor="reg-clinic">Clinic name</label>
            <input
              id="reg-clinic"
              className={AUTH_FIELD}
              value={clinicName}
              type="text"
              placeholder="e.g. Greenfield Clinic"
              autoComplete="organization"
              onChange={(e) => handleClinicNameChange(e.target.value)}
              required
            />
          </div>
          <div className="auth-field-grid">
            <div>
              <label htmlFor="reg-slug">Clinic booking code</label>
              <input
                id="reg-slug"
                className={AUTH_FIELD}
                value={slug}
                type="text"
                placeholder="greenfield-clinic"
                onChange={(e) => {
                  setIsSlugManual(true);
                  setSlug(slugify(e.target.value));
                }}
                required
              />
              <p className="auth-register-hint">Used with BOOK on WhatsApp.</p>
            </div>
            <div>
              <label htmlFor="reg-specialty">Specialty</label>
              <select
                id="reg-specialty"
                className={AUTH_FIELD}
                value={specialty}
                onChange={(e) => setSpecialty(e.target.value)}
              >
                {SPECIALTIES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label htmlFor="reg-address">
              City / area <span className="text-muted-foreground">(optional)</span>
            </label>
            <input
              id="reg-address"
              className={AUTH_FIELD}
              value={address}
              type="text"
              placeholder="e.g. Ahmedabad, Gujarat"
              autoComplete="address-level2"
              onChange={(e) => setAddress(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="reg-phone">Clinic mobile number</label>
            <div className="flex gap-2">
              <button
                className="h-12 shrink-0 rounded-lg border border-border bg-muted/50 px-3 text-xs font-medium"
                type="button"
                onClick={() => setCountry(isIndia ? "US" : "IN")}
                aria-label={`Country ${isIndia ? "India" : "United States"}. Switch country.`}
              >
                {isIndia ? "🇮🇳 +91" : "🇺🇸 +1"}
              </button>
              <input
                id="reg-phone"
                className={AUTH_FIELD}
                value={phone}
                type="tel"
                inputMode="numeric"
                autoComplete="tel-national"
                placeholder={isIndia ? "9876543210" : "5552345678"}
                onChange={(e) => handlePhoneChange(e.target.value)}
                required
              />
            </div>
            <p className="auth-register-hint">10 digits only. One free trial per mobile.</p>
          </div>
          <div>
            <label htmlFor="reg-email">Clinic email</label>
            <input
              id="reg-email"
              className={AUTH_FIELD}
              value={ownerEmail}
              type="email"
              autoComplete="email"
              placeholder="clinic@example.com"
              onChange={(e) => setOwnerEmail(e.target.value)}
              required
            />
            <p className="auth-register-hint">Owner login. Not a doctor login. One trial per email.</p>
          </div>
        </fieldset>

        <fieldset className="auth-fieldset" hidden={step !== 1} disabled={step !== 1}>
          <legend className="sr-only">Owner account details</legend>
          <div>
            <label htmlFor="reg-owner">Clinic owner name</label>
            <input
              id="reg-owner"
              className={AUTH_FIELD}
              value={ownerName}
              type="text"
              autoComplete="name"
              placeholder="Sandeep Prajapati"
              onChange={(e) => setOwnerName(e.target.value)}
              required
            />
            <p className="auth-register-hint">Password is set after you open the email verification link.</p>
          </div>
        </fieldset>

        <fieldset className="auth-fieldset" hidden={step !== 2} disabled={step !== 2}>
          <legend className="sr-only">Confirm Pro trial</legend>

          <div className="rounded-2xl border border-[#0f766e]/35 bg-[#0f766e]/[0.07] p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-[11px] font-bold tracking-[0.1em] text-[#0f766e] uppercase">You&apos;re starting</p>
                <h2 className="mt-1 text-lg font-semibold tracking-tight">Pro · 2 months free</h2>
              </div>
              <span className="rounded-full bg-[#0f766e] px-2.5 py-1 text-[11px] font-bold text-white">No card</span>
            </div>
            <ul className="mt-3 grid list-none gap-2 p-0">
              {PRO_INCLUDES.map((item) => (
                <li key={item} className="flex items-start gap-2 text-sm text-muted-foreground">
                  <Check className="mt-0.5 size-4 shrink-0 text-[#0f766e]" aria-hidden />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-muted-foreground">
              Booking code <span className="font-semibold text-foreground">{slug.trim() || "your-code"}</span> stays with
              the clinic. After the trial, admin approves 1 month or 1 year before login continues.
            </p>
          </div>

          <div className="mt-3 rounded-xl border border-dashed border-border bg-muted/20 px-4 py-3">
            <p className="text-xs font-semibold text-foreground">Need Starter or Enterprise instead?</p>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              Those plans are not self-serve. Message ClinicTurn — admin sets 1 month or 1 year, then you can sign in.
            </p>
            <a
              className="mt-2.5 inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-semibold text-[#0f766e] hover:bg-[#0f766e]/5"
              href={contactHref}
              target="_blank"
              rel="noreferrer"
            >
              <MessageCircle className="size-3.5" aria-hidden />
              Contact ClinicTurn
            </a>
          </div>
        </fieldset>

        {error ? (
          <div role="alert" className="mt-4 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
            {error}
            {accountReady ? (
              <Link className="mt-2 block font-semibold underline" href="/login">
                Sign in
              </Link>
            ) : null}
          </div>
        ) : null}

        <div className="auth-register-actions">
          {step > 0 && (
            <button
              className="auth-back"
              type="button"
              disabled={mutation.isPending || checkingEmail}
              onClick={() => {
                setStep(step - 1);
                setError("");
                setAccountReady(false);
              }}
            >
              ← Back
            </button>
          )}
          <button className={AUTH_BTN} type="submit" disabled={mutation.isPending || checkingEmail}>
            {mutation.isPending
              ? "Sending the link…"
              : checkingEmail
                ? "Checking the clinic email…"
                : step === 0
                  ? "Continue to your account →"
                  : step === 1
                    ? "Review Pro trial →"
                    : "Start Pro trial · send link"}
          </button>
        </div>
      </form>
      <p className="auth-switch">
        Already have a workspace? <Link href="/login">Sign in</Link>
      </p>
      <DevCredentialsHelper onFillDemoRegister={handleDevFillRegister} mode="register" />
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
                    setLinkNote(
                      result.sent === false
                        ? "That inbox did not accept the link. Check the clinic email. If the password is already set, sign in."
                        : "A new verification link is on its way.",
                    );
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
