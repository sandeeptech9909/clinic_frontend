"use client";

import {
  abandonPendingRegistration,
  cancelRegistration,
  deskEntryPath,
  registerClinic,
  registrationStatus,
  resendVerification,
  sessionQuery,
  setupPassword,
  verifyClinicCode,
} from "@/api/auth/auth.api";
import { ApiError, setToken } from "@/api/client";
import { passwordIssue } from "@/components/ui/password-rules";
import { landingUrl } from "@/lib/apps";
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { AUTH_BTN, AuthFrame } from "../auth-frame";
import { DevCredentialsHelper } from "../dev-credentials";
import { ClinicStep } from "./clinic-step";
import { OwnerStep } from "./owner-step";
import { PasswordStep } from "./password-step";
import {
  clinicProblem,
  emptyClinic,
  emptyOwner,
  isValidMobile,
  normalizeIndianMobile,
  ownerFullName,
  ownerProblem,
  type ClinicDetails,
  type OwnerDetails,
  type RegisterStep,
} from "./register-model";
import { RegisterStepper } from "./register-stepper";
import { useAvailability } from "./use-availability";
import { VerifyStep } from "./verify-step";

const RESEND_COOLDOWN_SECONDS = 30;

type FlowError = { message: string; action?: "signin" | "contact" };

const HEADINGS: Record<RegisterStep, { title: string; lead: string }> = {
  clinic: { title: "Set up your clinic.", lead: "Takes about two minutes. Start with your clinic's details." },
  owner: { title: "Now, about you.", lead: "You will be the clinic owner. Doctors and reception are added later from the desk." },
  verify: { title: "Check your email.", lead: "Type the code we just sent to confirm the owner login." },
  password: { title: "Choose your password.", lead: "This creates your account. Next, you pick a plan." },
};

function messageOf(reason: unknown, fallback: string) {
  return reason instanceof ApiError ? reason.message : fallback;
}

/**
 * Clinic signup: clinic → owner → emailed code → password → desk.
 * Nothing is saved until the verification email has actually been sent; if it cannot be sent the
 * owner sees why on the same screen and can fix the address.
 */
export function RegisterFlow() {
  const router = useRouter();
  const search = useSearchParams();
  const queryClient = useQueryClient();

  const [step, setStep] = useState<RegisterStep>("clinic");
  // "?kind=lab" from the landing page's lab plans opens signup as a lab.
  const [clinic, setClinic] = useState<ClinicDetails>(() => (search.get("kind") === "lab" ? { ...emptyClinic, kind: "lab" } : emptyClinic));
  const [owner, setOwner] = useState<OwnerDetails>(emptyOwner);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [setupToken, setSetupToken] = useState("");
  const [cancelToken, setCancelToken] = useState("");
  const [devCode, setDevCode] = useState<string | undefined>();
  const [notice, setNotice] = useState("");
  const [error, setError] = useState<FlowError | null>(null);
  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const resumed = useRef(false);
  const lastTriedCode = useRef("");

  const checks = {
    slug: useAvailability("slug", clinic.slug, step === "clinic" && clinic.slug.length >= 2),
    phone: useAvailability("phone", clinic.phone, step === "clinic" && isValidMobile(clinic.phone)),
  };

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown((value) => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  async function sendCodeAgain(target: string, quiet = false) {
    setResending(true);
    setError(null);
    try {
      const result = await resendVerification(target);
      if (result.sent === false) {
        setError({ message: `We could not send a code to ${target}. Check the address, or sign in if this clinic is already set up.`, action: "signin" });
        return false;
      }
      if (result.cancelToken) setCancelToken(result.cancelToken);
      setDevCode(result.devCode);
      setCooldown(RESEND_COOLDOWN_SECONDS);
      if (!quiet) setNotice("A new code is on its way. Only the newest code works.");
      return true;
    } catch (reason) {
      setError({ message: messageOf(reason, "The code could not be sent. Try again in a minute.") });
      return false;
    } finally {
      setResending(false);
    }
  }

  // The login page sends owners who never finished signup here, with their email.
  useEffect(() => {
    const resume = search.get("resume")?.trim().toLowerCase() ?? "";
    if (resumed.current || !resume.includes("@")) return;
    resumed.current = true;
    setEmail(resume);
    setOwner((value) => ({ ...value, ownerEmail: resume }));
    setStep("verify");
    void sendCodeAgain(resume, true).then((sent) => {
      if (sent) setNotice("Your signup was waiting for this step. We sent a fresh code.");
    });
  }, [search]);

  async function submitClinic() {
    const problem = clinicProblem(clinic);
    if (problem) return setError({ message: problem });
    if (checks.phone.state === "taken") {
      return setError({ message: "This mobile number already has a ClinicTurn clinic. Sign in with that account.", action: "signin" });
    }
    setStep("owner");
  }

  async function submitOwner() {
    const problem = ownerProblem(owner);
    if (problem) return setError({ message: problem });
    const target = owner.ownerEmail.trim().toLowerCase();
    setBusy(true);
    try {
      const status = await registrationStatus(target).catch(() => ({ state: "new" as const }));
      if (status.state === "ready") {
        return setError({ message: "This email already has a ClinicTurn clinic. Sign in with it.", action: "signin" });
      }
      if (status.state === "archived") {
        return setError({ message: "This email had a ClinicTurn clinic before. Contact us to reopen it.", action: "contact" });
      }
      if (status.state === "pending") {
        // Started earlier and never finished: carry on from the code instead of a dead end.
        setEmail(target);
        if (await sendCodeAgain(target, true)) {
          setNotice("You started signing up with this email before. We sent a fresh code.");
          setStep("verify");
        }
        return;
      }
      const result = await registerClinic({
        kind: clinic.kind,
        clinicName: clinic.clinicName.trim(),
        // A preference only: the server keeps the code unique.
        slug: checks.slug.state === "taken" && checks.slug.suggestion ? checks.slug.suggestion : clinic.slug,
        ownerName: ownerFullName(owner),
        ownerEmail: target,
        phone: clinic.phone,
        specialty: clinic.specialty,
        country: "IN",
        currency: "INR",
        currencySymbol: "₹",
        dateFormat: "DD/MM/YYYY",
        timezone: "Asia/Kolkata",
        phoneCountryCode: "+91",
      });
      setEmail(result.email);
      setCancelToken(result.cancelToken ?? "");
      setDevCode(result.devCode);
      setCooldown(RESEND_COOLDOWN_SECONDS);
      setNotice("");
      setStep("verify");
    } catch (reason) {
      const apiCode = reason instanceof ApiError ? reason.code : undefined;
      if (apiCode === "account_ready") return setError({ message: messageOf(reason, ""), action: "signin" });
      if (apiCode === "verification_pending") {
        setEmail(target);
        if (await sendCodeAgain(target, true)) setStep("verify");
        return;
      }
      // Booking code or mobile taken since step 1: send them back to fix it.
      const message = messageOf(reason, "The clinic could not be created. Check your details and try again.");
      if (/mobile number/i.test(message)) setStep("clinic");
      setError({ message });
    } finally {
      setBusy(false);
    }
  }

  async function submitCode(value = code) {
    if (value.length !== 6) return setError({ message: "Enter the 6-digit code from the email." });
    lastTriedCode.current = value;
    setBusy(true);
    try {
      const result = await verifyClinicCode(email, value);
      if ("passwordRequired" in result) {
        setSetupToken(result.setupToken);
        setStep("password");
        return;
      }
      // The password was already chosen (for example from the email link on another device).
      setToken(result.token);
      queryClient.clear();
      const session = await queryClient.fetchQuery(sessionQuery);
      if (typeof document !== "undefined" && document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      router.replace(deskEntryPath(session));
    } catch (reason) {
      setCode("");
      setError({ message: messageOf(reason, "That code did not work. Try again or send a new one.") });
    } finally {
      setBusy(false);
    }
  }

  async function submitPassword() {
    const issue = passwordIssue(password);
    if (issue) return setError({ message: `Password needs: ${issue}.` });
    setBusy(true);
    try {
      const result = await setupPassword(setupToken, password);
      setToken(result.token);
      queryClient.clear();
      const session = await queryClient.fetchQuery(sessionQuery);
      if (typeof document !== "undefined" && document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      // Last signup step before the desk: choose the plan (never open /app first).
      router.replace(deskEntryPath(session));
    } catch (reason) {
      setError({ message: messageOf(reason, "The password could not be saved. Try again.") });
      setBusy(false);
    }
  }

  async function changeEmail() {
    setError(null);
    setNotice("");
    // Undo the unverified signup so the mobile and booking code are free for the corrected email.
    let cleared = false;
    if (cancelToken) {
      cleared = await cancelRegistration(cancelToken)
        .then(() => true)
        .catch(() => false);
    }
    if (!cleared && email) {
      await abandonPendingRegistration(email).catch(() => undefined);
    }
    setCancelToken("");
    setCode("");
    setDevCode(undefined);
    setStep("owner");
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (step === "clinic") void submitClinic();
    else if (step === "owner") void submitOwner();
    else if (step === "verify") void submitCode();
    else void submitPassword();
  }

  // A full code submits itself, once per code.
  useEffect(() => {
    if (step === "verify" && code.length === 6 && !busy && code !== lastTriedCode.current) void submitCode(code);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, step]);

  const heading = HEADINGS[step];
  const primaryLabel = busy
    ? step === "owner"
      ? "Creating your clinic…"
      : step === "verify"
        ? "Checking the code…"
        : step === "password"
          ? "Creating your account…"
          : "Please wait…"
    : step === "clinic"
      ? "Continue"
      : step === "owner"
        ? "Create clinic & email my code"
        : step === "verify"
          ? "Verify email"
          : "Continue to choose a plan";
  const canGoBack = step === "owner";

  return (
    <AuthFrame mode="register">
      <h1>{heading.title}</h1>
      <p className="mt-3">{heading.lead}</p>
      <RegisterStepper step={step} />

      <form onSubmit={onSubmit} noValidate>
        {step === "clinic" ? (
          <ClinicStep
            value={clinic}
            onChange={(next) => {
              setError(null);
              setClinic({ ...next, phone: normalizeIndianMobile(next.phone) });
            }}
            checks={checks}
          />
        ) : null}
        {step === "owner" ? (
          <OwnerStep
            value={owner}
            onChange={(next) => {
              setError(null);
              setOwner(next);
            }}
          />
        ) : null}
        {step === "verify" ? (
          <VerifyStep
            email={email}
            code={code}
            onCode={(next) => {
              setError(null);
              setCode(next);
            }}
            cooldown={cooldown}
            resending={resending}
            onResend={() => void sendCodeAgain(email)}
            onChangeEmail={() => void changeEmail()}
            notice={notice}
            devCode={devCode}
          />
        ) : null}
        {step === "password" ? (
          <PasswordStep
            email={email}
            password={password}
            onPassword={(value) => {
              setError(null);
              setPassword(value);
            }}
          />
        ) : null}

        {error ? (
          <div role="alert" className="mt-4">
            {error.message}
            {error.action === "signin" ? (
              <Link className="mt-1.5 block font-semibold underline" href="/login">
                Go to sign in
              </Link>
            ) : null}
            {error.action === "contact" ? (
              <a className="mt-1.5 block font-semibold underline" href={`${landingUrl().replace(/\/$/, "")}/#contact`}>
                Contact ClinicTurn
              </a>
            ) : null}
          </div>
        ) : null}

        <div className="auth-register-actions">
          {canGoBack ? (
            <button
              className="auth-back"
              type="button"
              disabled={busy}
              onClick={() => {
                setError(null);
                setStep("clinic");
              }}
            >
              ← Back
            </button>
          ) : null}
          <button className={AUTH_BTN} type="submit" disabled={busy || (step === "password" && passwordIssue(password) !== null)}>
            {primaryLabel}
          </button>
        </div>
      </form>

      <p className="auth-switch">
        Already have a clinic? <Link href="/login">Sign in</Link>
      </p>
      {step === "clinic" ? (
        <DevCredentialsHelper
          mode="register"
          onFillDemoRegister={(demo) => {
            setClinic({
              ...emptyClinic,
              clinicName: demo.clinicName,
              slug: demo.slug,
              slugTouched: true,
              phone: normalizeIndianMobile(demo.phone),
            });
            const [firstName = "", ...rest] = demo.ownerName.split(" ");
            setOwner({ firstName, lastName: rest.join(" "), ownerEmail: demo.ownerEmail });
          }}
        />
      ) : null}
    </AuthFrame>
  );
}
