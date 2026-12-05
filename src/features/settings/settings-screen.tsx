"use client";

import { isGoogleMapsLink } from "@/lib/signup-checks";
import { Input, actionClass, inputClass, labelClass } from "@/components/ui/field";
import { parseSpecialties } from "@/features/auth/register/specialty-picker";
import { LAB_PLAN_CATALOG, withSeats, type PlanSeats } from "@/features/onboarding/plan-catalog";
import { toast } from "@/components/ui/toaster";
import { OwnWhatsAppSetup } from "./own-whatsapp-setup";
import { ClinicHolidaysEditor } from "./clinic-holidays-editor";
import { ClinicHoursEditor } from "./clinic-hours-editor";

import { LocationFields } from "@/components/forms/location-fields";
import { emptyLocation, isLocationEmpty, locationProblem, type ClinicLocationValue } from "@/lib/india";
import {
  clinicHolidayProblem,
  clinicHoursProblem,
  clinicHoursWindow,
  defaultClinicWeeklyHours,
  normalizeClinicHolidays,
  normalizeClinicWeeklyHours,
  serializeClinicHolidays,
  serializeClinicWeeklyHours,
  type ClinicDayHours,
  type ClinicHoliday,
} from "@/lib/clinic-hours";
import { getClinicToday } from "@/lib/dates";
import { useOnboardingStore } from "@/stores/onboarding-store";

import { requestPlanChange, sessionQuery } from "@/api/auth/auth.api";
import { defaultPlanPrices, formatPlanPrice } from "@/lib/desk-payment";
import { ApiError } from "@/api/client";
import {
  connectClinicRazorpay,
  createPlanPaymentLink,
  disconnectClinicRazorpay,
  updateSettings,
  uploadClinicLogo,
} from "@/api/settings/settings.api";
import { PasswordAccountForm } from "@/features/auth/password-account-form";
import { SPECIALTIES } from "@/features/auth/register/register-model";
import { AutomationCard } from "./automation-card";
import { AccessScreen } from "./access-screen";
import { AiCard } from "./ai-card";
import dynamic from "next/dynamic";

// Whole pages shown inside Settings: loaded only when their tab opens.
const FeedbackScreen = dynamic(() => import("@/features/feedback/feedback-screen").then((mod) => mod.FeedbackScreen), { ssr: false });
const ReferralsScreen = dynamic(() => import("@/features/referrals/referrals-screen").then((mod) => mod.ReferralsScreen), { ssr: false });
const PackagesScreen = dynamic(() => import("@/features/care/packages-screen").then((mod) => mod.PackagesScreen), { ssr: false });
import { CareToolsCard } from "./care-tools-card";
import { CreditsCard } from "./credits-card";
import { ExtraSeatsCard } from "./extra-seats-card";
import { BranchesPanel } from "@/features/org/branches-panel";
import { ErrorText, Page } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Skeleton } from "@/components/ui/skeleton";
import { UpiQrCode } from "@/components/queue/upi-qr-code";
import { buildUpiPayUrl, isValidUpiVpa } from "@/lib/upi-pay";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  BellRing,
  Building,
  Building2,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Coins,
  Copy,
  Crown,
  Download,
  ExternalLink,
  Image as ImageIcon,
  Info,
  KeyRound,
  Loader2,
  Phone,
  Printer,
  QrCode,
  Save,
  Shield,
  Smartphone,
  Star,
  Trash2,
  Upload,
  UserRound,
  Zap,
  type LucideIcon,
  Sparkles,
  Stethoscope,
  ShieldCheck,
  Bot,
  Boxes,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";



const CLINIC_FACILITIES = [
  "Parking",
  "Pharmacy",
  "Pathology / Lab",
  "X-Ray / Imaging",
  "ECG",
  "Ultrasound",
  "AC waiting area",
  "Wheelchair access",
  "Lift / Elevator",
  "Washrooms",
  "Drinking water",
  "Wi-Fi",
  "Card / UPI payment",
  "Ambulance",
  "Emergency care",
  "Minor OT",
  "Physiotherapy",
  "Vaccination",
] as const;

function parseFacilities(raw: string | null | undefined): string[] {
  if (!raw?.trim()) return [];
  return raw
    .split(/[,·|;\n]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

type SettingsTab =
  | "profile"
  | "hours"
  | "holidays"
  | "whatsapp"
  | "payments"
  | "booking"
  | "whatsapp-credits"
  | "care-tools"
  | "whatsapp-messages"
  | "feedback"
  | "referrals"
  | "packages"
  | "access"
  | "ai"
  | "account"
  | "password"
  | "branches"
  | "plan";

function SettingsSection({
  title,
  detail,
  children,
  action,
  footer,
  wide = false,
}: {
  title: string;
  detail?: string;
  children: React.ReactNode;
  action?: React.ReactNode;
  footer?: React.ReactNode;
  /** Tables and grids use the full width; forms keep a readable width. */
  wide?: boolean;
}) {
  const width = wide ? "w-full" : "w-full max-w-4xl";
  return (
    <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[20px] bg-card ring-1 ring-border/60">
      <div className="shrink-0 border-b border-border/60 px-4 py-3.5 sm:px-6 sm:py-4">
        <div className={cn("flex items-start justify-between gap-3", width)}>
          <div className="min-w-0">
            <h2 className="text-[15.5px] font-semibold tracking-[-0.01em] text-foreground">{title}</h2>
            {detail ? <p className="mt-0.5 max-w-2xl text-[12.5px] leading-relaxed text-muted-foreground">{detail}</p> : null}
          </div>
          {action ? <div className="shrink-0">{action}</div> : null}
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
        <div className={width}>{children}</div>
      </div>
      {footer ? (
        <div className="shrink-0 border-t border-border/60 bg-muted/20 px-4 py-3 sm:px-6">
          <div className={width}>{footer}</div>
        </div>
      ) : null}
    </section>
  );
}

function parsePhoneInput(raw: string) {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { formatted: "", rawDigits: "", isValid: false, message: "Enter 10-digit mobile number" };
  }

  if (trimmed.startsWith("+")) {
    const digits = trimmed.slice(1).replace(/\D/g, "");
    if (digits.length >= 10 && digits.length <= 15) {
      return {
        formatted: `+${digits}`,
        rawDigits: digits,
        isValid: true,
        message: `Valid international number (+${digits})`,
      };
    }
    return {
      formatted: trimmed,
      rawDigits: digits,
      isValid: false,
      message: "International number must have 10–15 digits",
    };
  }

  const digits = trimmed.replace(/\D/g, "");
  if (digits.length === 10) {
    return {
      formatted: `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`,
      rawDigits: `91${digits}`,
      isValid: true,
      message: `Valid Indian mobile: +91 ${digits.slice(0, 5)} ${digits.slice(5)}`,
    };
  }

  if (digits.length === 12 && digits.startsWith("91")) {
    const local = digits.slice(2);
    return {
      formatted: `+91 ${local.slice(0, 5)} ${local.slice(5)}`,
      rawDigits: digits,
      isValid: true,
      message: `Valid Indian mobile: +91 ${local.slice(0, 5)} ${local.slice(5)}`,
    };
  }

  return {
    formatted: trimmed,
    rawDigits: digits,
    isValid: false,
    message: `Entered ${digits.length} digits. Indian mobile must have 10 digits (e.g. 98765 43210)`,
  };
}

function DeskUpiSettingsCard({
  clinicName,
  deskUpiVpa,
  savedVpa,
  onChange,
  webBookingHoldEnabled,
  webBookingHoldAmountInr,
  onHoldEnabledChange,
  onHoldAmountChange,
  razorpayConnected,
  isLab,
}: {
  clinicName: string;
  deskUpiVpa: string;
  savedVpa: string;
  onChange: (value: string) => void;
  webBookingHoldEnabled: boolean;
  webBookingHoldAmountInr: string;
  onHoldEnabledChange: (value: boolean) => void;
  onHoldAmountChange: (value: string) => void;
  razorpayConnected: boolean;
  isLab: boolean;
}) {
  const trimmed = deskUpiVpa.trim();
  const valid = trimmed.length > 0 && isValidUpiVpa(trimmed);
  const previewUrl = useMemo(
    () =>
      valid
        ? buildUpiPayUrl({
            vpa: trimmed,
            payeeName: clinicName,
            note: `${clinicName} OPD`,
          })
        : null,
    [valid, trimmed, clinicName],
  );
  const savedAndReady = Boolean(savedVpa.trim()) && isValidUpiVpa(savedVpa) && trimmed === savedVpa.trim();
  const canHold = valid || savedAndReady || razorpayConnected;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs leading-relaxed text-muted-foreground">
          Patients pay the fee by scanning a UPI QR at the desk. The walk-in form and the payment window show it with the amount already filled in.
        </p>
        <span className="shrink-0 rounded-full border border-primary/25 bg-primary/10 px-2.5 py-0.5 text-[10px] font-bold text-primary">
          Pro+
        </span>
      </div>

      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
        <div className="flex min-w-0 flex-col gap-3">
          <label className="text-xs font-semibold text-foreground">
            UPI ID
            <Input
              className="mt-1.5 font-mono text-xs"
              placeholder="yourclinic@oksbi"
              value={deskUpiVpa}
              onChange={(e) => onChange(e.target.value)}
              autoComplete="off"
              spellCheck={false}
            />
          </label>
          {trimmed && !valid ? (
            <p className="text-[11px] font-medium text-destructive">
              Use a real UPI ID like yourclinic@oksbi or name@paytm
            </p>
          ) : null}
          {savedAndReady ? (
            <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-success">
              <CheckCircle2 className="size-3.5" />
              Saved. The desk QR is ready.
            </p>
          ) : valid ? (
            <p className="text-[11px] text-muted-foreground">
              Looks right. Press Save changes below to keep it.
            </p>
          ) : (
            <p className="text-[11px] text-muted-foreground">
              Optional if Razorpay is connected. Use the UPI ID patients already pay to.
            </p>
          )}

          <ol className="space-y-1.5 rounded-xl border border-border/70 bg-card/80 px-3 py-2.5 text-[11px] text-muted-foreground">
            <li>
              <span className="font-semibold text-foreground">1.</span> Save your UPI ID here, once.
            </li>
            <li>
              <span className="font-semibold text-foreground">2.</span> On a walk-in or payment, pick UPI: the QR shows with the fee.
            </li>
            <li>
              <span className="font-semibold text-foreground">3.</span> The patient scans and pays; the desk marks the visit paid.
            </li>
          </ol>

          <div className="rounded-xl border border-border/70 bg-muted/20 px-3 py-3">
            <label className="flex items-start gap-2.5 text-xs font-semibold text-foreground">
              <input
                type="checkbox"
                className="mt-0.5 size-4 rounded border-border"
                checked={webBookingHoldEnabled}
                onChange={(e) => onHoldEnabledChange(e.target.checked)}
                disabled={!canHold}
              />
              <span>
                Ask for optional advance after online booking
                <span className="mt-0.5 block font-normal text-muted-foreground">
                  Visit stays booked even if they pay later. Needs a UPI ID and/or Razorpay below.
                  {razorpayConnected
                    ? " Razorpay marks Paid automatically when they finish paying."
                    : " With UPI only, reception marks Payment received."}
                </span>
              </span>
            </label>
            {webBookingHoldEnabled ? (
              <label className="mt-3 block text-xs font-semibold text-foreground">
                Advance amount (₹)
                <Input
                  className="mt-1.5 font-mono text-xs"
                  inputMode="numeric"
                  placeholder={isLab ? "Leave blank = lab bill total" : "Leave blank = doctor fee"}
                  value={webBookingHoldAmountInr}
                  onChange={(e) => onHoldAmountChange(e.target.value.replace(/\D/g, "").slice(0, 6))}
                />
                <span className="mt-1 block text-[11px] font-normal text-muted-foreground">
                  {isLab
                    ? "Empty uses the booked tests total (with home charge if any)."
                    : "Empty uses the doctor's consultation fee when set."}
                </span>
              </label>
            ) : null}
          </div>
        </div>

        <div className="flex flex-col items-center gap-2 sm:pt-1">
          <UpiQrCode
            upiPayUrl={previewUrl}
            size={168}
            emptyHint="Enter a valid UPI ID to preview the clinic QR"
          />
          <p className="max-w-[11rem] text-center text-[10px] leading-snug text-muted-foreground">
            {previewUrl
              ? "Preview QR — opens your UPI app. Walk-in adds the exact fee amount."
              : "QR preview appears when the UPI ID is valid"}
          </p>
        </div>
      </div>
    </div>
  );
}

function ClinicRazorpayCard({
  connected,
  keyId,
  webhookConfigured,
  webhookUrl,
  onChanged,
}: {
  connected: boolean;
  keyId: string | null;
  webhookConfigured: boolean;
  webhookUrl: string;
  onChanged: () => void;
}) {
  const [keyIdDraft, setKeyIdDraft] = useState("");
  const [keySecret, setKeySecret] = useState("");
  const [webhookSecret, setWebhookSecret] = useState("");
  const [error, setError] = useState("");

  const connect = useMutation({
    mutationFn: () =>
      connectClinicRazorpay({
        keyId: connected ? keyId || keyIdDraft.trim() : keyIdDraft.trim(),
        keySecret: keySecret.trim() || null,
        webhookSecret: webhookSecret.trim() || null,
      }),
    onSuccess: async () => {
      setError("");
      setKeySecret("");
      setWebhookSecret("");
      toast.success(connected ? "Razorpay webhook updated" : "Razorpay connected — advances go to your account");
      onChanged();
    },
    onError: (err) => {
      setError(err instanceof ApiError ? err.message : "Could not connect Razorpay");
    },
  });

  const disconnect = useMutation({
    mutationFn: () => disconnectClinicRazorpay(),
    onSuccess: async () => {
      setError("");
      setKeyIdDraft("");
      setKeySecret("");
      setWebhookSecret("");
      toast.success("Razorpay disconnected");
      onChanged();
    },
    onError: (err) => {
      setError(err instanceof ApiError ? err.message : "Could not disconnect");
    },
  });

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border/70 bg-card/80 px-3 py-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs font-semibold text-foreground">Razorpay (optional)</p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            Connect your clinic Razorpay account so online advances settle to you and the queue marks Paid
            automatically. Skip this if you only want UPI QR + desk confirm.
          </p>
        </div>
        <span className="shrink-0 rounded-full border border-primary/25 bg-primary/10 px-2.5 py-0.5 text-[10px] font-bold text-primary">
          Pro+
        </span>
      </div>

      {connected ? (
        <div className="space-y-2">
          <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-success">
            <CheckCircle2 className="size-3.5" />
            Connected{keyId ? ` · ${keyId}` : ""}
            {webhookConfigured ? " · webhook ready" : " · webhook secret missing"}
          </p>
          <p className="break-all rounded-lg bg-muted/40 px-2.5 py-2 font-mono text-[10px] text-muted-foreground">
            Webhook URL: {webhookUrl}
          </p>
          <p className="text-[10px] text-muted-foreground">
            Razorpay Dashboard → Settings → Webhooks → this URL → enable{" "}
            <span className="font-semibold text-foreground">payment_link.paid</span>, then paste the secret here.
            Patient redirect after pay still marks Paid even without a webhook.
          </p>
          <label className="block text-xs font-semibold text-foreground">
            Webhook secret
            <Input
              className="mt-1 font-mono text-xs"
              type="password"
              placeholder={webhookConfigured ? "•••••••• (paste to replace)" : "From Razorpay webhook setup"}
              value={webhookSecret}
              onChange={(e) => setWebhookSecret(e.target.value)}
              autoComplete="off"
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              disabled={connect.isPending || !keyId || webhookSecret.trim().length < 8}
              onClick={() => connect.mutate()}
            >
              {connect.isPending ? "Saving…" : "Save webhook secret"}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={disconnect.isPending}
              onClick={() => disconnect.mutate()}
            >
              {disconnect.isPending ? "Disconnecting…" : "Disconnect"}
            </Button>
          </div>
        </div>
      ) : (
        <div className="grid gap-2">
          <label className="text-xs font-semibold text-foreground">
            Key ID
            <Input
              className="mt-1 font-mono text-xs"
              placeholder="rzp_live_… or rzp_test_…"
              value={keyIdDraft}
              onChange={(e) => setKeyIdDraft(e.target.value)}
              autoComplete="off"
              spellCheck={false}
            />
          </label>
          <label className="text-xs font-semibold text-foreground">
            Key Secret
            <Input
              className="mt-1 font-mono text-xs"
              type="password"
              placeholder="From Razorpay API Keys"
              value={keySecret}
              onChange={(e) => setKeySecret(e.target.value)}
              autoComplete="off"
            />
          </label>
          <label className="text-xs font-semibold text-foreground">
            Webhook secret (recommended)
            <Input
              className="mt-1 font-mono text-xs"
              type="password"
              placeholder="From Razorpay webhook setup"
              value={webhookSecret}
              onChange={(e) => setWebhookSecret(e.target.value)}
              autoComplete="off"
            />
          </label>
          <Button
            type="button"
            size="sm"
            disabled={connect.isPending || !keyIdDraft.trim() || keySecret.trim().length < 20}
            onClick={() => connect.mutate()}
          >
            {connect.isPending ? "Checking keys…" : "Connect Razorpay"}
          </Button>
        </div>
      )}
      {error ? <p className="text-[11px] font-medium text-destructive">{error}</p> : null}
    </div>
  );
}

export function SettingsScreen() {
  const session = useQuery(sessionQuery);
  const clinic = session.data?.clinic;
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [location, setLocation] = useState<ClinicLocationValue>(emptyLocation);
  const [phone, setPhone] = useState("");
  const [ahead, setAhead] = useState(2);
  const [whatsappDisplayPhone, setWhatsappDisplayPhone] = useState("");
  const [whatsappPhoneNumberId, setWhatsappPhoneNumberId] = useState("");
  const [whatsappBusinessAccountId, setWhatsappBusinessAccountId] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [googleReviewUrl, setGoogleReviewUrl] = useState("");
  const [googleMapsUrl, setGoogleMapsUrl] = useState("");
  const [selectedFacilities, setSelectedFacilities] = useState<string[]>([]);
  const [customFacility, setCustomFacility] = useState("");
  const [emergencyPhone, setEmergencyPhone] = useState("");
  const [specialties, setSpecialties] = useState<string[]>([SPECIALTIES[0]]);
  const [customSpecialty, setCustomSpecialty] = useState("");
  const [specialtyMenuOpen, setSpecialtyMenuOpen] = useState(false);
  const [specialtyQuery, setSpecialtyQuery] = useState("");
  const specialtyTriggerRef = useRef<HTMLButtonElement | null>(null);
  const specialtyPanelRef = useRef<HTMLDivElement | null>(null);
  const [specialtyMenuPos, setSpecialtyMenuPos] = useState<{
    left: number;
    width: number;
    maxHeight: number;
    top?: number;
    bottom?: number;
  } | null>(null);
  const [deskUpiVpa, setDeskUpiVpa] = useState("");
  const [webBookingHoldEnabled, setWebBookingHoldEnabled] = useState(false);
  const [webBookingHoldAmountInr, setWebBookingHoldAmountInr] = useState("");
  const [defaultWalkInPaymentStatus, setDefaultWalkInPaymentStatus] = useState<"free" | "pending" | "paid">("paid");
  const [gstEnabled, setGstEnabled] = useState(false);
  const [gstin, setGstin] = useState("");
  const [legalName, setLegalName] = useState("");
  const [invoicePrefix, setInvoicePrefix] = useState("INV");
  const [gstRatePercent, setGstRatePercent] = useState("0");
  const [clinicWeeklyHours, setClinicWeeklyHours] = useState<ClinicDayHours[]>(() => defaultClinicWeeklyHours());
  const [clinicHolidays, setClinicHolidays] = useState<ClinicHoliday[]>([]);
  // India only: these are fixed, and saved as-is so older clinics are corrected on their next save.
  const country = "IN" as const;
  const currency = "INR" as const;
  const currencySymbol = "₹";
  const dateFormat = "DD/MM/YYYY" as const;
  const timezone = "Asia/Kolkata";
  const phoneCountryCode = "+91";
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [filled, setFilled] = useState(false);
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);
  const [qrImgError, setQrImgError] = useState(false);
  const [comparingPlans, setComparingPlans] = useState(false);
  const settingsTabs: SettingsTab[] = [
    "profile",
    "hours",
    "holidays",
    "whatsapp",
    "payments",
    "booking",
    "whatsapp-credits",
    "care-tools",
    "whatsapp-messages",
    "feedback",
    "referrals",
    "packages",
    "access",
    "ai",
    "account",
    "password",
    "branches",
    "plan",
  ];

  function tabFromHash(raw: string): SettingsTab | null {
    const tab = raw === "clinic-address" ? "profile" : raw === "extra-seats" ? "plan" : raw;
    return (settingsTabs as string[]).includes(tab) ? (tab as SettingsTab) : null;
  }

  const [activeTab, setActiveTab] = useState<SettingsTab>(() => {
    if (typeof window === "undefined") return "profile";
    return tabFromHash(window.location.hash.slice(1)) ?? "profile";
  });

  const [sectionsOpen, setSectionsOpen] = useState(false);

  function selectTab(tab: SettingsTab) {
    setSectionsOpen(false);
    setActiveTab(tab);
    setError("");
    setSaved(false);
    const nextHash = `#${tab}`;
    if (window.location.hash !== nextHash) {
      window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}${nextHash}`);
    }
  }

  // Keep the selected settings tab across refresh and browser back/forward.
  useEffect(() => {
    function onHashChange() {
      const tab = tabFromHash(window.location.hash.slice(1));
      if (tab) setActiveTab(tab);
    }
    window.addEventListener("hashchange", onHashChange);
    // Ensure first paint also writes a hash when opened as plain /app/settings.
    if (!window.location.hash) {
      window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}#${activeTab}`);
    }
    return () => window.removeEventListener("hashchange", onHashChange);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only bind once; selectTab owns later writes
  }, []);

  useEffect(() => {
    if (!clinic || filled) return;
    setName(clinic.name);
    setLocation({
      // Clinics from before the structured address keep their old line as the street address.
      addressLine: clinic.addressLine ?? clinic.address ?? "",
      city: clinic.city ?? "",
      state: clinic.state ?? "",
      pincode: clinic.pincode ?? "",
    });
    setPhone(clinic.phone ?? "");
    setAhead(clinic.turnAlertAhead);
    setWhatsappDisplayPhone(clinic.whatsappDisplayPhone ?? "");
    setWhatsappPhoneNumberId(clinic.whatsappPhoneNumberId ?? "");
    setWhatsappBusinessAccountId(clinic.whatsappBusinessAccountId ?? "");
    setGoogleReviewUrl(clinic.googleReviewUrl ?? "");
    setGoogleMapsUrl(clinic.googleMapsUrl ?? "");
    setSelectedFacilities(parseFacilities(clinic.facilities));
    setCustomFacility("");
    setEmergencyPhone(clinic.emergencyPhone ?? "");
    {
      const parsed = parseSpecialties(clinic.specialty);
      setSpecialties(parsed.length > 0 ? parsed : [SPECIALTIES[0]]);
      setCustomSpecialty("");
    }
    setDeskUpiVpa(clinic.deskUpiVpa ?? "");
    setWebBookingHoldEnabled(clinic.webBookingHoldEnabled === true);
    setWebBookingHoldAmountInr(
      clinic.webBookingHoldAmountInr && clinic.webBookingHoldAmountInr > 0
        ? String(clinic.webBookingHoldAmountInr)
        : "",
    );
    setDefaultWalkInPaymentStatus(clinic.defaultWalkInPaymentStatus ?? "paid");
    setGstEnabled(Boolean(clinic.gstin?.trim()));
    setGstin(clinic.gstin ?? "");
    setLegalName(clinic.legalName ?? "");
    setInvoicePrefix(clinic.invoicePrefix ?? "INV");
    setGstRatePercent(String(clinic.gstRatePercent ?? 0));
    setClinicWeeklyHours(
      normalizeClinicWeeklyHours(
        clinic.clinicWeeklyHours,
        clinic.clinicOpenTime ?? "09:00",
        clinic.clinicCloseTime ?? "21:00",
      ),
    );
    setClinicHolidays(
      normalizeClinicHolidays(clinic.clinicHolidays).filter((row) => row.date >= getClinicToday(timezone)),
    );
    setLogoUrl(clinic.logoUrl ?? "");
    setFilled(true);
  }, [clinic, filled]);

  useLayoutEffect(() => {
    if (!specialtyMenuOpen) {
      setSpecialtyMenuPos(null);
      return;
    }
    function placeMenu() {
      const trigger = specialtyTriggerRef.current;
      if (!trigger) return;
      const rect = trigger.getBoundingClientRect();
      const gap = 6;
      const spaceBelow = window.innerHeight - rect.bottom - gap - 16;
      const spaceAbove = rect.top - gap - 16;
      const openDown = spaceBelow >= 220 || spaceBelow >= spaceAbove;
      const maxHeight = Math.min(360, Math.max(200, openDown ? spaceBelow : spaceAbove));
      setSpecialtyMenuPos(
        openDown
          ? { top: rect.bottom + gap, left: rect.left, width: rect.width, maxHeight }
          : { bottom: window.innerHeight - rect.top + gap, left: rect.left, width: rect.width, maxHeight },
      );
    }
    placeMenu();
    function onPointerDown(event: MouseEvent) {
      const target = event.target as Node;
      if (specialtyTriggerRef.current?.contains(target) || specialtyPanelRef.current?.contains(target)) return;
      setSpecialtyMenuOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setSpecialtyMenuOpen(false);
    }
    function onScroll(event: Event) {
      // Scrolling the page/section closes the menu; scrolling inside the menu list does not.
      if (specialtyPanelRef.current?.contains(event.target as Node)) return;
      setSpecialtyMenuOpen(false);
    }
    window.addEventListener("resize", placeMenu);
    window.addEventListener("scroll", onScroll, true);
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("resize", placeMenu);
      window.removeEventListener("scroll", onScroll, true);
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [specialtyMenuOpen]);

  const specialtyOptions = useMemo(() => {
    const extras = specialties.filter((item) => !(SPECIALTIES as readonly string[]).includes(item));
    const all = [...SPECIALTIES, ...extras];
    const q = specialtyQuery.trim().toLowerCase();
    if (!q) return all;
    return all.filter((item) => item.toLowerCase().includes(q));
  }, [specialties, specialtyQuery]);

  const phoneInfo = useMemo(() => parsePhoneInput(phone), [phone]);

  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: () => {
      // An address is optional, but a started one must be complete so patients can find the clinic.
      const empty = isLocationEmpty(location);
      const problem = empty ? null : locationProblem(location);
      if (problem) throw new ApiError(problem, 400);
      if (clinic?.allowDeskUpi && deskUpiVpa.trim() && !isValidUpiVpa(deskUpiVpa)) {
        throw new ApiError("Enter a valid UPI ID like yourclinic@oksbi or name@paytm", 400);
      }
      if (
        clinic?.allowDeskUpi &&
        webBookingHoldEnabled &&
        !deskUpiVpa.trim() &&
        !clinic.razorpayConnected
      ) {
        throw new ApiError("Turn on online advance only after saving a UPI ID or connecting Razorpay.", 400);
      }
      const hoursIssue = clinicHoursProblem(clinicWeeklyHours);
      if (activeTab === "hours" && hoursIssue) throw new ApiError(hoursIssue, 400);
      const holidayIssue = clinicHolidayProblem(clinicHolidays, getClinicToday(timezone));
      if (activeTab === "holidays" && holidayIssue) throw new ApiError(holidayIssue, 400);
      if (activeTab === "profile" && specialties.map((item) => item.trim()).filter(Boolean).length === 0) {
        throw new ApiError("Pick at least one specialty.", 400);
      }
      if (gstEnabled && gstin.trim().length !== 15) {
        throw new ApiError("Enter a valid 15-character GSTIN, or turn off Use GST.", 400);
      }
      const window = clinicHoursWindow(clinicWeeklyHours);
      return updateSettings({
        name,
        address: empty ? null : clinic?.address ?? null,
        ...(empty ? {} : { location }),
        phone: phone || null,
        turnAlertAhead: ahead,
        whatsappDisplayPhone: clinic?.allowDedicatedWhatsApp ? whatsappDisplayPhone || null : null,
        whatsappPhoneNumberId: clinic?.allowDedicatedWhatsApp ? whatsappPhoneNumberId || null : null,
        whatsappBusinessAccountId: clinic?.allowDedicatedWhatsApp ? whatsappBusinessAccountId || null : null,
        specialty: specialties.map((item) => item.trim()).filter(Boolean).join(", ") || null,
        googleMapsUrl: googleMapsUrl.trim() || null,
        facilities: selectedFacilities.map((item) => item.trim()).filter(Boolean).join(", ") || null,
        emergencyPhone: emergencyPhone.trim() || null,
        googleReviewUrl: clinic?.allowGoogleReview ? googleReviewUrl || null : null,
        deskUpiVpa: clinic?.allowDeskUpi ? deskUpiVpa.trim() || null : null,
        webBookingHoldEnabled: clinic?.allowDeskUpi ? webBookingHoldEnabled : false,
        webBookingHoldAmountInr: clinic?.allowDeskUpi
          ? webBookingHoldAmountInr.trim()
            ? Number(webBookingHoldAmountInr)
            : null
          : null,
        defaultWalkInPaymentStatus,
        gstin: gstEnabled ? gstin.trim().toUpperCase() || null : null,
        legalName: gstEnabled ? legalName.trim() || null : null,
        invoicePrefix: gstEnabled ? invoicePrefix.trim() || null : null,
        gstRatePercent: gstEnabled ? Number(gstRatePercent) || 0 : 0,
        ...(activeTab === "hours"
          ? {
              clinicOpenTime: window.openTime,
              clinicCloseTime: window.closeTime,
              clinicWeeklyHours: serializeClinicWeeklyHours(clinicWeeklyHours),
            }
          : {}),
        ...(activeTab === "holidays"
          ? {
              clinicHolidays: serializeClinicHolidays(clinicHolidays, getClinicToday(timezone)),
            }
          : {}),
        logoUrl: logoUrl || null,
        country,
        currency,
        currencySymbol,
        dateFormat,
        timezone,
        phoneCountryCode,
      });
    },
    onSuccess: async () => {
      setError("");
      setSaved(true);
      toast.success("Settings saved");
      await queryClient.invalidateQueries({ queryKey: sessionQuery.queryKey });
      setTimeout(() => setSaved(false), 3000);
    },
    onError: (reason) => setError(reason instanceof ApiError ? reason.message : "Could not save settings"),
  });

  const testWaUrl = phoneInfo.isValid
    ? `https://wa.me/${phoneInfo.rawDigits}?text=${encodeURIComponent(`Test message to ${name || "Clinic"}`)}`
    : null;

  // The QR opens the clinic's booking page: the patient books in the browser and gets the
  // confirmation on WhatsApp, so it works even when the WhatsApp chat is not answering.
  const currentBookingUrl = clinic?.bookingPageUrl || clinic?.bookingLink || null;
  // Drawn here, not by a third-party QR service, so the stand always prints and the link is not shared.
  const bookingQr = useQuery({
    queryKey: ["booking-qr", currentBookingUrl],
    enabled: Boolean(currentBookingUrl),
    staleTime: Infinity,
    queryFn: async () => {
      const QRCode = (await import("qrcode")).default;
      return QRCode.toDataURL(currentBookingUrl ?? "", { width: 640, margin: 1, errorCorrectionLevel: "M", color: { dark: "#0f3d3a", light: "#ffffff" } });
    },
  });
  const qrCodeApiUrl = bookingQr.data ?? null;

  const bookingWaDigits =
    (clinic?.bookingWhatsAppPhone || "").replace(/\D/g, "") ||
    (clinic?.bookingLink?.match(/wa\.me\/(\d+)/)?.[1] ?? "") ||
    (clinic?.whatsappChannelType === "dedicated"
      ? (clinic.whatsappDisplayPhone || "").replace(/\D/g, "")
      : "");

  const bookingPhoneLabel = bookingWaDigits
    ? bookingWaDigits.length === 12 && bookingWaDigits.startsWith("91")
      ? `+91 ${bookingWaDigits.slice(2, 7)} ${bookingWaDigits.slice(7)}`
      : `+${bookingWaDigits}`
    : null;

  const isDedicatedWa = clinic?.whatsappChannelType === "dedicated";

  function copyLink() {
    if (!currentBookingUrl) return;
    navigator.clipboard.writeText(currentBookingUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function markQrDownloaded() {
    const staffId = session.data?.id;
    if (staffId) useOnboardingStore.getState().mark(staffId, "qr");
  }

  function downloadDataUrl(dataUrl: string, filename: string) {
    const anchor = document.createElement("a");
    anchor.href = dataUrl;
    anchor.download = filename;
    anchor.rel = "noopener";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  }

  /** High-res QR PNG for the clinic to keep on phone / drive. */
  async function handleDownloadQrPng() {
    if (!currentBookingUrl) return;
    try {
      const QRCode = (await import("qrcode")).default;
      const dataUrl = await QRCode.toDataURL(currentBookingUrl, {
        width: 1024,
        margin: 2,
        errorCorrectionLevel: "H",
        color: { dark: "#0f3d3a", light: "#ffffff" },
      });
      const slug = clinic?.slug || "clinic";
      downloadDataUrl(dataUrl, `${slug}-booking-qr.png`);
      markQrDownloaded();
      toast.success("QR downloaded — save it for reception.");
    } catch {
      toast.error("Could not download the QR. Try again.");
    }
  }

  /** Full reception stand card as one PNG (logo + name + QR + phone). */
  async function handleDownloadStandPng() {
    if (!currentBookingUrl || !qrCodeApiUrl) return;
    try {
      const QRCode = (await import("qrcode")).default;
      const qr = await QRCode.toDataURL(currentBookingUrl, {
        width: 720,
        margin: 1,
        errorCorrectionLevel: "H",
        color: { dark: "#0f3d3a", light: "#ffffff" },
      });
      const width = 720;
      const height = 980;
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("canvas");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = "#f3faf8";
      ctx.fillRect(0, 0, width, 220);
      ctx.strokeStyle = "#e4e4e7";
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, width - 2, height - 2);

      const clinicName = name || clinic?.name || "Clinic";
      ctx.fillStyle = "#0f3d3a";
      ctx.font = "bold 36px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(clinicName.slice(0, 36), width / 2, logoUrl ? 150 : 110, width - 80);
      ctx.fillStyle = "#71717a";
      ctx.font = "500 22px system-ui, sans-serif";
      ctx.fillText("Scan to book your visit", width / 2, logoUrl ? 190 : 150);

      // Cross-origin logos (R2 without CORS) taint the canvas — draw only if export still works.
      let drewLogo = false;
      if (logoUrl) {
        try {
          const logo = await new Promise<HTMLImageElement>((resolve, reject) => {
            const img = new Image();
            img.crossOrigin = "anonymous";
            img.onload = () => resolve(img);
            img.onerror = reject;
            img.src = logoUrl;
          });
          const size = 72;
          ctx.drawImage(logo, (width - size) / 2, 36, size, size);
          drewLogo = true;
        } catch {
          /* logo optional */
        }
      }

      const qrImg = await new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = qr;
      });
      const qrSize = 420;
      const qrX = (width - qrSize) / 2;
      const qrY = 260;
      ctx.strokeStyle = "#e4e4e7";
      ctx.strokeRect(qrX - 16, qrY - 16, qrSize + 32, qrSize + 32);
      ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize);

      ctx.fillStyle = "#18181b";
      ctx.font = "600 26px system-ui, sans-serif";
      ctx.fillText(bookingPhoneLabel || "WhatsApp", width / 2, qrY + qrSize + 70);
      ctx.fillStyle = "#71717a";
      ctx.font = "500 20px system-ui, sans-serif";
      ctx.fillText("Queue number comes on WhatsApp", width / 2, qrY + qrSize + 110);
      if (!isDedicatedWa && clinic?.slug) {
        ctx.font = "600 18px ui-monospace, monospace";
        ctx.fillStyle = "#0f3d3a";
        ctx.fillText(`Or WhatsApp BOOK ${clinic.slug}`, width / 2, qrY + qrSize + 150);
      }

      let dataUrl: string;
      try {
        dataUrl = canvas.toDataURL("image/png");
      } catch {
        if (!drewLogo) throw new Error("canvas");
        // Tainted by logo — rebuild the same card without it so download still works.
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, width, height);
        ctx.fillStyle = "#f3faf8";
        ctx.fillRect(0, 0, width, 220);
        ctx.strokeStyle = "#e4e4e7";
        ctx.lineWidth = 2;
        ctx.strokeRect(1, 1, width - 2, height - 2);
        ctx.fillStyle = "#0f3d3a";
        ctx.font = "bold 36px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(clinicName.slice(0, 36), width / 2, 110, width - 80);
        ctx.fillStyle = "#71717a";
        ctx.font = "500 22px system-ui, sans-serif";
        ctx.fillText("Scan to book your visit", width / 2, 150);
        ctx.strokeStyle = "#e4e4e7";
        ctx.strokeRect(qrX - 16, qrY - 16, qrSize + 32, qrSize + 32);
        ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize);
        ctx.fillStyle = "#18181b";
        ctx.font = "600 26px system-ui, sans-serif";
        ctx.fillText(bookingPhoneLabel || "WhatsApp", width / 2, qrY + qrSize + 70);
        ctx.fillStyle = "#71717a";
        ctx.font = "500 20px system-ui, sans-serif";
        ctx.fillText("Queue number comes on WhatsApp", width / 2, qrY + qrSize + 110);
        if (!isDedicatedWa && clinic?.slug) {
          ctx.font = "600 18px ui-monospace, monospace";
          ctx.fillStyle = "#0f3d3a";
          ctx.fillText(`Or WhatsApp BOOK ${clinic.slug}`, width / 2, qrY + qrSize + 150);
        }
        dataUrl = canvas.toDataURL("image/png");
      }
      const slug = clinic?.slug || "clinic";
      downloadDataUrl(dataUrl, `${slug}-booking-stand.png`);
      markQrDownloaded();
      toast.success("Reception stand PNG downloaded.");
    } catch {
      toast.error("Could not build the stand image. Try Download QR instead.");
    }
  }

  function handlePrintQr() {
    if (!currentBookingUrl || !qrCodeApiUrl) return;
    markQrDownloaded();
    const win = window.open("", "_blank", "noopener,noreferrer,width=480,height=720");
    if (!win) {
      window.print();
      return;
    }
    const safeName = (name || clinic?.name || "Clinic").replace(/</g, "&lt;");
    const safePhone = (bookingPhoneLabel || "WhatsApp number not set").replace(/</g, "&lt;");
    const safeLogo = logoUrl ? logoUrl.replace(/"/g, "&quot;") : "";
    const safeQr = qrCodeApiUrl.replace(/"/g, "&quot;");
    const safeSlug = clinic?.slug ? String(clinic.slug).replace(/</g, "&lt;") : "";
    win.document.write(`<!doctype html><html><head><title>Booking QR</title>
      <style>
        @page { margin: 16mm; }
        body { margin: 0; font-family: system-ui, sans-serif; display: grid; place-items: center; min-height: 100vh; background: #fff; color: #111; }
        .card { width: 320px; border: 1px solid #e5e5e5; border-radius: 16px; overflow: hidden; text-align: center; }
        .head { padding: 20px 20px 16px; border-bottom: 1px solid #eee; }
        .name { font-size: 16px; font-weight: 700; margin: 0; }
        .sub { font-size: 12px; color: #666; margin: 6px 0 0; }
        .body { padding: 20px; }
        img.qr { width: 200px; height: 200px; object-fit: contain; }
        .phone { margin-top: 14px; font-size: 13px; font-weight: 600; }
        .code { margin-top: 10px; display: inline-block; padding: 4px 10px; background: #f4f4f5; border-radius: 8px; font-family: ui-monospace, monospace; font-size: 11px; font-weight: 600; }
        .hint { margin-top: 14px; font-size: 11px; color: #666; }
        .logo { width: 48px; height: 48px; object-fit: contain; margin: 0 auto 12px; border: 1px solid #e5e5e5; border-radius: 12px; padding: 2px; display: block; }
      </style></head><body>
      <div class="card">
        <div class="head">
          ${safeLogo ? `<img class="logo" src="${safeLogo}" alt="" />` : ""}
          <p class="name">${safeName}</p>
          <p class="sub">Scan to book your visit</p>
        </div>
        <div class="body">
          <img class="qr" src="${safeQr}" alt="Booking QR" />
          <p class="phone">${safePhone}</p>
          <p class="hint">Book in a minute. Your queue number comes on WhatsApp.</p>
          ${!isDedicatedWa && safeSlug ? `<p class="hint">Or WhatsApp <b>BOOK ${safeSlug}</b> to the number above.</p>` : ""}
        </div>
      </div>
      <script>window.onload=function(){window.focus();window.print();}</script>
      </body></html>`);
    win.document.close();
  }

  const settingsNav: Array<{
    group: string;
    items: Array<{ id: SettingsTab; label: string; icon: LucideIcon; href?: string }>;
  }> = [
    {
      group: clinic?.kind === "lab" ? "Lab" : "Clinic",
      items: [
        { id: "profile", label: "Profile", icon: Building },
        { id: "hours", label: clinic?.kind === "lab" ? "Lab hours" : "Clinic hours", icon: Clock },
        { id: "holidays", label: "Holidays", icon: CalendarDays },
        { id: "whatsapp", label: "WhatsApp", icon: Smartphone },
        { id: "payments", label: "Payments", icon: QrCode },
      ],
    },
    {
      group: "Desk",
      items: [
        { id: "booking", label: "Booking QR", icon: QrCode },
        { id: "whatsapp-credits", label: "Credits", icon: Coins },
        { id: "whatsapp-messages", label: "Messages", icon: BellRing },
        ...(session.data?.role === "owner" && clinic?.kind !== "lab" ? [{ id: "ai" as const, label: "AI assistant", icon: Bot }] : []),
        ...(clinic?.kind === "lab" ? [] : [{ id: "care-tools" as const, label: "Care tools", icon: Sparkles }]),
      ],
    },
    {
      // The owner's look-back pages: kept here so the sidebar stays the day's work.
      group: "Patients",
      items: [
        ...(clinic?.allowGoogleReview ? [{ id: "feedback" as const, label: "Feedback", icon: Star }] : []),
        ...(clinic?.kind === "lab" ? [] : [{ id: "referrals" as const, label: "Referrals", icon: Stethoscope }]),
        ...(clinic?.kind !== "lab" && (clinic?.careTools ?? []).includes("packages") ? [{ id: "packages" as const, label: "Packages", icon: Boxes }] : []),
      ],
    },
    {
      // Who works here and what each login can open. Doctors / Reception live in the main nav.
      group: "Staff & access",
      items:
        session.data?.role === "owner"
          ? [{ id: "access" as const, label: "Roles & access", icon: ShieldCheck }]
          : [],
    },
    {
      group: "Account",
      items: [
        { id: "account", label: "Account", icon: UserRound },
        { id: "password", label: "Password", icon: KeyRound },
        ...(session.data?.role === "owner"
          ? [{ id: "branches" as const, label: "Branches", icon: Building2 }]
          : []),
        { id: "plan", label: "Plan", icon: Zap },
      ],
    },
  ];

  const flatNav = settingsNav.flatMap((g) => g.items);
  const clinicSaveTabs: SettingsTab[] = ["profile", "hours", "holidays", "whatsapp", "payments"];
  const showClinicSave = clinicSaveTabs.includes(activeTab);

  const saveButton = (
    <Button
      className={cn(actionClass, "font-semibold shadow-brand")}
      type="submit"
      form="clinic-settings-form"
      disabled={save.isPending || !filled}
    >
      {save.isPending ? (
        <span className="flex items-center gap-2">
          <Loader2 className="size-3.5 animate-spin" />
          Saving…
        </span>
      ) : (
        <span className="flex items-center gap-2">
          <Save className="size-4" />
          Save changes
        </span>
      )}
    </Button>
  );

  const saveFooter = (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 text-xs">
        {error ? (
          <ErrorText>{error}</ErrorText>
        ) : saved ? (
          <span className="flex items-center gap-1.5 font-semibold text-success">
            <Check className="size-3.5" />
            Saved
          </span>
        ) : (
          <span className="text-muted-foreground">Changes here apply after you save.</span>
        )}
      </div>
      {saveButton}
    </div>
  );

  function renderNavButton(item: { id: SettingsTab; label: string; icon: LucideIcon; href?: string }, compact = false) {
    const Icon = item.icon;
    const active = activeTab === item.id;
    if (item.href) {
      return (
        <Link
          key={item.id}
          href={item.href}
          data-tour={`settings-${item.id}`}
          className={cn(
            "inline-flex items-center gap-2 rounded-xl text-left text-[13px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
            compact ? "shrink-0 px-3 py-2" : "w-full px-3 py-2.5",
          )}
        >
          <Icon className="size-3.5 shrink-0 opacity-70" />
          {item.label}
          {compact ? null : <ChevronRight className="ml-auto size-3.5 opacity-50" />}
        </Link>
      );
    }
    return (
      <button
        key={item.id}
        type="button"
        data-tour={`settings-${item.id}`}
        onClick={() => selectTab(item.id)}
        className={cn(
          "relative inline-flex items-center gap-2.5 rounded-xl text-left text-[13px] font-medium transition-colors",
          compact ? "shrink-0 px-3 py-2" : "w-full px-2.5 py-2",
          active
            ? "bg-primary/10 font-semibold text-primary"
            : "text-foreground/70 hover:bg-muted hover:text-foreground",
          compact && !active && "bg-card ring-1 ring-border/70",
        )}
      >
        {active && !compact ? <span aria-hidden className="absolute inset-y-1.5 -left-2.5 w-[3px] rounded-r-full bg-primary" /> : null}
        <Icon className={cn("size-4 shrink-0", active ? "text-primary" : "text-muted-foreground")} />
        {item.label}
      </button>
    );
  }

  return (
    <Page className="flex h-full min-h-0 flex-1 flex-col gap-0 overflow-hidden">
      {!filled ? (
        <div className="grid h-full min-h-0 flex-1 grid-cols-1 gap-0 md:grid-cols-[220px_minmax(0,1fr)]">
          <Skeleton className="hidden h-full rounded-none md:block" />
          <div className="flex flex-col gap-3 p-4">
            <Skeleton className="h-10 w-48 rounded-xl" />
            <Skeleton className="h-64 w-full rounded-2xl" />
          </div>
        </div>
      ) : (
        <div className="flex h-full min-h-0 flex-1 flex-col gap-2 overflow-hidden lg:flex-row lg:gap-3">
          {/* Desktop: the sections as a card of their own */}
          <aside className="hidden h-full w-[224px] shrink-0 flex-col overflow-hidden rounded-[20px] bg-card ring-1 ring-border/60 lg:flex">
            <nav aria-label="Settings sections" className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto px-2.5 py-3 [scrollbar-width:thin]">
              {settingsNav.filter((group) => group.items.length > 0).map((group) => (
                <div key={group.group} className="flex flex-col gap-0.5">
                  <p className="px-2.5 pb-1 text-[12px] font-medium text-muted-foreground">
                    {group.group}
                  </p>
                  {group.items.map((item) => renderNavButton(item))}
                </div>
              ))}
            </nav>
          </aside>

          {/* Main panel */}
          <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
            {/* Phone and tablet: one button names the section and opens the full list. */}
            <div className="shrink-0 pb-2 lg:hidden">
              {(() => {
                const current = flatNav.find((item) => item.id === activeTab) ?? flatNav[0];
                const group = settingsNav.find((row) => row.items.some((item) => item.id === activeTab))?.group;
                if (!current) return null;
                const Icon = current.icon;
                return (
                  <button
                    type="button"
                    onClick={() => setSectionsOpen(true)}
                    aria-haspopup="dialog"
                    className="flex w-full items-center gap-3 rounded-2xl bg-card px-3.5 py-2.5 text-left ring-1 ring-border/70 hover:bg-muted/40"
                  >
                    <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                      <Icon className="size-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[11.5px] text-muted-foreground">{group ?? "Settings"}</span>
                      <span className="block truncate text-[14.5px] font-semibold">{current.label}</span>
                    </span>
                    <span className="inline-flex shrink-0 items-center gap-1 text-[12.5px] font-medium text-primary">
                      All sections
                      <ChevronDown className="size-4" />
                    </span>
                  </button>
                );
              })()}
            </div>

            <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
              {showClinicSave ? (
              <form
                id="clinic-settings-form"
                className="flex min-h-0 flex-1 flex-col"
                onSubmit={(event) => {
                  event.preventDefault();
                  setSaved(false);
                  save.mutate();
                }}
              >
                {activeTab === "profile" ? (
                  <SettingsSection
                    title="Clinic profile"
                    detail="Everything patients see — name, contact, address, maps, and facilities."
                    footer={saveFooter}
                  >
                    <div className="flex flex-col gap-5">
                      <div className="flex flex-col items-center gap-4 rounded-2xl border border-dashed border-border bg-muted/15 p-4 sm:flex-row sm:items-center">
                        <div className="relative shrink-0">
                          {logoUrl ? (
                            <img
                              src={logoUrl}
                              alt={name || "Clinic logo"}
                              className="size-20 rounded-2xl border border-border bg-white object-contain p-1"
                            />
                          ) : (
                            <div className="grid size-20 place-items-center rounded-2xl border border-dashed border-border bg-background text-muted-foreground">
                              <ImageIcon className="size-7" />
                            </div>
                          )}
                          {uploadingLogo ? (
                            <div className="absolute inset-0 flex items-center justify-center rounded-2xl bg-black/45 text-white">
                              <Loader2 className="size-5 animate-spin" />
                            </div>
                          ) : null}
                        </div>
                        <div className="min-w-0 flex-1 text-center sm:text-left">
                          <p className="text-sm font-semibold text-foreground">Clinic logo</p>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            Waiting-room TV, token slip, and desk header.
                          </p>
                          <div className="mt-2 flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                            <label className="relative inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90">
                              <Upload className="size-3.5" />
                              <span>{logoUrl ? "Change logo" : "Upload logo"}</span>
                              <input
                                type="file"
                                accept="image/*"
                                className="sr-only"
                                disabled={uploadingLogo}
                                onChange={(e) => {
                                  const file = e.target.files?.[0];
                                  if (!file) return;
                                  setUploadingLogo(true);
                                  const reader = new FileReader();
                                  reader.onload = async (ev) => {
                                    try {
                                      const data = ev.target?.result as string;
                                      const res = await uploadClinicLogo(data, file.type);
                                      setLogoUrl(res.url);
                                      await queryClient.invalidateQueries({ queryKey: sessionQuery.queryKey });
                                    } catch (err) {
                                      setError(err instanceof Error ? err.message : "Could not upload the logo. Please try again.");
                                    } finally {
                                      setUploadingLogo(false);
                                    }
                                  };
                                  reader.readAsDataURL(file);
                                }}
                              />
                            </label>
                            {logoUrl ? (
                              <button
                                type="button"
                                onClick={() => setLogoUrl("")}
                                className="inline-flex items-center gap-1 rounded-lg border border-destructive/30 bg-destructive/10 px-2.5 py-1.5 text-xs font-semibold text-destructive hover:bg-destructive/20"
                              >
                                <Trash2 className="size-3.5" />
                                Remove
                              </button>
                            ) : null}
                          </div>
                        </div>
                      </div>

                      <div className="grid gap-4 sm:grid-cols-2">
                        <label className={cn(labelClass, "sm:col-span-2")}>
                          Clinic name *
                          <div className="relative">
                            <Building className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
                            <Input
                              className="pl-10"
                              placeholder="e.g. Apex Health Clinic"
                              value={name}
                              onChange={(event) => setName(event.target.value)}
                              required
                            />
                          </div>
                        </label>

                        <div className="sm:col-span-2">
                          <p className="text-xs font-semibold text-foreground">Specialties</p>
                          <div className="relative mt-2">
                            <button
                              ref={specialtyTriggerRef}
                              type="button"
                              aria-haspopup="listbox"
                              aria-expanded={specialtyMenuOpen}
                              onClick={() => setSpecialtyMenuOpen((open) => !open)}
                              className={cn(
                                "flex w-full items-center gap-2 rounded-xl border bg-card px-3 py-2.5 text-left transition-colors",
                                specialtyMenuOpen
                                  ? "border-primary ring-2 ring-primary/20"
                                  : "border-border hover:border-border/90",
                              )}
                            >
                              <span className="min-w-0 flex-1 truncate text-sm text-foreground">
                                {specialties.length === 0
                                  ? "Select specialties"
                                  : specialties.length === 1
                                    ? specialties[0]
                                    : `${specialties.length} specialties selected`}
                              </span>
                              <ChevronDown
                                className={cn(
                                  "size-4 shrink-0 text-muted-foreground transition-transform",
                                  specialtyMenuOpen && "rotate-180",
                                )}
                              />
                            </button>

                            {specialtyMenuOpen && specialtyMenuPos && typeof document !== "undefined"
                              ? createPortal(
                                  <div
                                    ref={specialtyPanelRef}
                                    className="fixed z-[120] flex flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-xl"
                                    style={{
                                      left: specialtyMenuPos.left,
                                      width: specialtyMenuPos.width,
                                      maxHeight: specialtyMenuPos.maxHeight,
                                      top: specialtyMenuPos.top,
                                      bottom: specialtyMenuPos.bottom,
                                    }}
                                  >
                                    <div className="shrink-0 border-b border-border/70 p-2">
                                      <Input
                                        className="h-9 text-sm"
                                        placeholder="Search specialty…"
                                        value={specialtyQuery}
                                        onChange={(event) => setSpecialtyQuery(event.target.value)}
                                        autoFocus
                                      />
                                    </div>
                                    <ul
                                      role="listbox"
                                      aria-multiselectable
                                      className="min-h-0 flex-1 overflow-y-auto p-1.5"
                                    >
                                      {specialtyOptions.map((item) => {
                                        const active = specialties.includes(item);
                                        return (
                                          <li key={item} role="option" aria-selected={active}>
                                            <button
                                              type="button"
                                              onClick={() =>
                                                setSpecialties((current) =>
                                                  active
                                                    ? current.filter((value) => value !== item)
                                                    : [...current, item],
                                                )
                                              }
                                              className={cn(
                                                "flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-sm transition-colors",
                                                active
                                                  ? "bg-primary/8 font-semibold text-foreground"
                                                  : "hover:bg-muted/60",
                                              )}
                                            >
                                              <span className="min-w-0 flex-1">{item}</span>
                                              {active ? <Check className="size-4 shrink-0 text-primary" /> : null}
                                            </button>
                                          </li>
                                        );
                                      })}
                                      {specialtyOptions.length === 0 ? (
                                        <li className="px-3 py-4 text-center text-xs text-muted-foreground">
                                          No match. Add a custom specialty below.
                                        </li>
                                      ) : null}
                                    </ul>
                                    <div className="flex shrink-0 gap-2 border-t border-border/70 p-2">
                                      <Input
                                        className="h-9 flex-1 text-sm"
                                        placeholder="Custom specialty"
                                        value={customSpecialty}
                                        onChange={(event) => setCustomSpecialty(event.target.value)}
                                        onKeyDown={(event) => {
                                          if (event.key !== "Enter") return;
                                          event.preventDefault();
                                          const next = customSpecialty.trim();
                                          if (!next) return;
                                          setSpecialties((current) =>
                                            current.some((item) => item.toLowerCase() === next.toLowerCase())
                                              ? current
                                              : [...current, next],
                                          );
                                          setCustomSpecialty("");
                                          setSpecialtyQuery("");
                                        }}
                                      />
                                      <Button
                                        type="button"
                                        variant="outline"
                                        className="h-9 shrink-0 text-xs font-semibold"
                                        onClick={() => {
                                          const next = customSpecialty.trim();
                                          if (!next) return;
                                          setSpecialties((current) =>
                                            current.some((item) => item.toLowerCase() === next.toLowerCase())
                                              ? current
                                              : [...current, next],
                                          );
                                          setCustomSpecialty("");
                                          setSpecialtyQuery("");
                                        }}
                                      >
                                        Add
                                      </Button>
                                    </div>
                                  </div>,
                                  document.body,
                                )
                              : null}
                          </div>

                          {specialties.length > 0 ? (
                            <div className="mt-2 flex flex-wrap gap-1.5">
                              {specialties.map((item) => (
                                <button
                                  key={item}
                                  type="button"
                                  onClick={() =>
                                    setSpecialties((current) => current.filter((value) => value !== item))
                                  }
                                  className="inline-flex items-center gap-1 rounded-lg border border-primary/30 bg-primary/5 px-2 py-1 text-[11px] font-medium text-foreground"
                                >
                                  {item}
                                  <span className="text-muted-foreground">×</span>
                                </button>
                              ))}
                            </div>
                          ) : (
                            <p className="mt-1.5 text-[11px] text-warning">Pick at least one specialty.</p>
                          )}
                        </div>

                        <label className={labelClass}>
                          Clinic phone
                          <div className="flex gap-2">
                            <span className="inline-flex h-10 shrink-0 items-center rounded-xl border border-border bg-muted/30 px-3 text-xs font-semibold text-muted-foreground">
                              {phoneCountryCode}
                            </span>
                            <Input
                              className="tabular-nums"
                              type="tel"
                              inputMode="numeric"
                              placeholder="98765 43210"
                              value={phone.replace(/^\+91/, "").replace(/\D/g, "").slice(-10)}
                              onChange={(event) => setPhone(event.target.value.replace(/\D/g, "").slice(0, 10))}
                            />
                          </div>
                        </label>

                        <label className={labelClass}>
                          Emergency phone
                          <Input
                            className="tabular-nums"
                            type="tel"
                            placeholder="Optional"
                            value={emergencyPhone}
                            onChange={(event) => setEmergencyPhone(event.target.value)}
                          />
                        </label>

                        <label className={cn(labelClass, "sm:col-span-2")}>
                          Google Maps link
                          <Input
                            type="url"
                            placeholder="https://maps.app.goo.gl/…"
                            value={googleMapsUrl}
                            aria-invalid={Boolean(googleMapsUrl.trim()) && !isGoogleMapsLink(googleMapsUrl)}
                            className={cn(googleMapsUrl.trim() && !isGoogleMapsLink(googleMapsUrl) && "border-destructive focus-visible:border-destructive")}
                            onChange={(event) => setGoogleMapsUrl(event.target.value)}
                          />
                          {googleMapsUrl.trim() && !isGoogleMapsLink(googleMapsUrl) ? (
                            <span className="mt-1 block text-[11px] font-medium text-destructive">
                              That is not a Google Maps link. In Google Maps, open your clinic, tap Share, and paste the link here.
                            </span>
                          ) : googleMapsUrl.trim() ? (
                            <a href={googleMapsUrl.trim()} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-success hover:underline">
                              <Check className="size-3" /> Google Maps link · open to check it shows your clinic
                            </a>
                          ) : (
                            <span className="mt-1 block text-[11px] text-muted-foreground">
                              Shared on WhatsApp when patients ask for directions.
                            </span>
                          )}
                        </label>

                        {clinic?.allowGoogleReview ? (
                          <label className={cn(labelClass, "sm:col-span-2")}>
                            Google review link
                            <Input
                              
                              type="url"
                              placeholder="https://g.page/r/…"
                              value={googleReviewUrl}
                              onChange={(event) => setGoogleReviewUrl(event.target.value)}
                            />
                          </label>
                        ) : null}

                        <div className="sm:col-span-2">
                          <div className="flex items-end justify-between gap-2">
                            <div>
                              <p className="text-xs font-semibold text-foreground">Facilities</p>
                              <p className="mt-0.5 text-[11px] text-muted-foreground">
                                Tick what patients get at the clinic.
                              </p>
                            </div>
                            {selectedFacilities.length > 0 ? (
                              <button
                                type="button"
                                className="text-[11px] font-semibold text-muted-foreground hover:text-foreground"
                                onClick={() => setSelectedFacilities([])}
                              >
                                Clear all
                              </button>
                            ) : null}
                          </div>
                          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                            {CLINIC_FACILITIES.map((item) => {
                              const checked = selectedFacilities.includes(item);
                              return (
                                <label
                                  key={item}
                                  className={cn(
                                    "flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-colors",
                                    checked
                                      ? "border-primary/40 bg-primary/5"
                                      : "border-border/80 bg-card hover:bg-muted/40",
                                  )}
                                >
                                  <input
                                    type="checkbox"
                                    className="size-4 rounded border-border text-primary focus:ring-primary/30"
                                    checked={checked}
                                    onChange={() =>
                                      setSelectedFacilities((current) =>
                                        checked
                                          ? current.filter((value) => value !== item)
                                          : [...current, item],
                                      )
                                    }
                                  />
                                  <span className="text-xs font-medium text-foreground">{item}</span>
                                </label>
                              );
                            })}
                            {selectedFacilities
                              .filter((item) => !(CLINIC_FACILITIES as readonly string[]).includes(item))
                              .map((item) => (
                                <label
                                  key={item}
                                  className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-primary/40 bg-primary/5 px-3 py-2.5 text-left"
                                >
                                  <input
                                    type="checkbox"
                                    className="size-4 rounded border-border text-primary focus:ring-primary/30"
                                    checked
                                    onChange={() =>
                                      setSelectedFacilities((current) =>
                                        current.filter((value) => value !== item),
                                      )
                                    }
                                  />
                                  <span className="min-w-0 flex-1 text-xs font-medium text-foreground">{item}</span>
                                </label>
                              ))}
                          </div>
                          <div className="mt-3 flex gap-2">
                            <Input
                              className="flex-1"
                              placeholder="Add other facility"
                              value={customFacility}
                              onChange={(event) => setCustomFacility(event.target.value)}
                              onKeyDown={(event) => {
                                if (event.key !== "Enter") return;
                                event.preventDefault();
                                const next = customFacility.trim();
                                if (!next) return;
                                setSelectedFacilities((current) =>
                                  current.some((item) => item.toLowerCase() === next.toLowerCase())
                                    ? current
                                    : [...current, next],
                                );
                                setCustomFacility("");
                              }}
                            />
                            <Button
                              type="button"
                              variant="outline"
                              className="h-10 shrink-0 text-xs font-semibold"
                              onClick={() => {
                                const next = customFacility.trim();
                                if (!next) return;
                                setSelectedFacilities((current) =>
                                  current.some((item) => item.toLowerCase() === next.toLowerCase())
                                    ? current
                                    : [...current, next],
                                );
                                setCustomFacility("");
                              }}
                            >
                              Add
                            </Button>
                          </div>
                          {selectedFacilities.length > 0 ? (
                            <p className="mt-2 text-[11px] text-muted-foreground">
                              {selectedFacilities.length} selected
                            </p>
                          ) : null}
                        </div>
                      </div>

                      <div id="clinic-address" className="space-y-2">
                        <p className="text-sm font-semibold text-foreground">Clinic address</p>
                        <LocationFields
                          value={location}
                          onChange={setLocation}
                          onMapsUrl={setGoogleMapsUrl}
                          onPlace={(place) => {
                            // Fill only what is still empty; never overwrite what the clinic typed.
                            if (place.phone && !phone) setPhone(place.phone);
                            if (place.reviewUrl && clinic?.allowGoogleReview && !googleReviewUrl) setGoogleReviewUrl(place.reviewUrl);
                          }}
                        />
                      </div>
                    </div>
                  </SettingsSection>
                ) : null}

                {activeTab === "hours" ? (
                  <SettingsSection
                    title="Clinic hours"
                    detail="Weekly open days and timings for the clinic."
                    footer={saveFooter}
                  >
                    <ClinicHoursEditor value={clinicWeeklyHours} onChange={setClinicWeeklyHours} />
                  </SettingsSection>
                ) : null}

                {activeTab === "holidays" ? (
                  <SettingsSection
                    title="Holidays & special days"
                    detail="Mark full holidays or custom / half-day hours on any future date."
                    footer={saveFooter}
                  >
                    <ClinicHolidaysEditor
                      value={clinicHolidays}
                      onChange={setClinicHolidays}
                      todayIso={getClinicToday(timezone)}
                    />
                  </SettingsSection>
                ) : null}

                {activeTab === "whatsapp" ? (
                  <SettingsSection
                    title="WhatsApp & alerts"
                    detail="Official clinic number and when turn alerts fire."
                    action={
                      <span className="rounded-full border border-border bg-background px-2.5 py-0.5 text-[10px] font-bold text-muted-foreground">
                        {clinic?.whatsappChannelType === "dedicated" ? "Dedicated" : "Shared"}
                      </span>
                    }
                    footer={saveFooter}
                  >
                <div className="flex flex-col gap-4">
                  <div className="flex flex-col gap-2">
                    <span className="text-xs font-semibold text-foreground">Official WhatsApp number</span>
                    <div className="flex items-stretch gap-2">
                      <div className="flex items-center gap-1.5 rounded-xl border border-border/80 bg-muted/30 px-3 py-2 text-xs font-semibold text-foreground select-none">
                        <span>{phoneCountryCode}</span>
                      </div>
                      <div className="relative flex-1">
                        <Phone className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
                        <input
                          className={cn(inputClass, "pl-10 pr-4 font-mono font-medium",
                            phoneInfo.isValid
                              ? "border-success/50 focus:border-success"
                              : phone.length > 0
                                ? "border-warning/50 focus:border-warning"
                                : "",
                          )}
                          placeholder="9876543210"
                          aria-label="Official clinic WhatsApp number"
                          value={phone}
                          onChange={(event) => setPhone(event.target.value)}
                        />
                      </div>
                      {testWaUrl ? (
                        <a
                          href={testWaUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="flex shrink-0 items-center gap-1.5 rounded-xl bg-success px-3.5 py-2 text-xs font-semibold text-white hover:bg-success/90"
                        >
                          <ExternalLink className="size-3.5" />
                          <span className="hidden sm:inline">Test</span>
                        </a>
                      ) : null}
                    </div>
                    <p
                      className={cn(
                        "flex items-center gap-1.5 px-1 text-[11px] font-medium",
                        phoneInfo.isValid
                          ? "text-success"
                          : phone.length > 0
                            ? "text-warning"
                            : "text-muted-foreground",
                      )}
                    >
                      {phoneInfo.isValid ? (
                        <>
                          <CheckCircle2 className="size-3.5" />
                          {phoneInfo.message}
                        </>
                      ) : phone.length > 0 ? (
                        <>
                          <AlertCircle className="size-3.5" />
                          {phoneInfo.message}
                        </>
                      ) : (
                        <>
                          <Info className="size-3.5" />
                          Enter a 10-digit Indian mobile number
                        </>
                      )}
                    </p>
                  </div>

                  <OwnWhatsAppSetup
                    allowed={Boolean(clinic?.allowOwnWhatsAppNumber)}
                    connected={clinic?.whatsappChannelType === "dedicated"}
                    slug={clinic?.slug || "clinic"}
                    displayPhone={whatsappDisplayPhone}
                    phoneNumberId={whatsappPhoneNumberId}
                    businessAccountId={whatsappBusinessAccountId}
                    savedBusinessAccountId={clinic?.whatsappBusinessAccountId ?? ""}
                    onDisplayPhone={setWhatsappDisplayPhone}
                    onPhoneNumberId={setWhatsappPhoneNumberId}
                    onBusinessAccountId={setWhatsappBusinessAccountId}
                    onShowPlans={() => selectTab("plan")}
                  />

                  <div className="rounded-xl border border-border/80 bg-muted/15 p-3.5">
                    <div className="flex items-center gap-2">
                      <BellRing className="size-4 text-primary" />
                      <p className="text-sm font-semibold text-foreground">Turn alert</p>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      WhatsApp the patient when this many people are still ahead.
                    </p>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      {[1, 2, 3, 4, 5].map((val) => (
                        <button
                          key={val}
                          type="button"
                          onClick={() => setAhead(val)}
                          className={cn(
                            "grid size-10 place-items-center rounded-xl border text-sm font-bold tabular-nums transition-colors",
                            ahead === val
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border bg-card text-foreground hover:bg-muted",
                          )}
                        >
                          {val}
                        </button>
                      ))}
                      <span className="text-xs font-medium text-muted-foreground">
                        {ahead === 1 ? "1 patient ahead" : `${ahead} patients ahead`}
                      </span>
                    </div>
                  </div>

                  {clinic?.allowGoogleReview ? (
                    <div className="rounded-xl border border-border/80 bg-muted/15 p-3.5">
                      <div className="flex items-center gap-2">
                        <Star className="size-4 text-warning" />
                        <p className="text-sm font-semibold text-foreground">Google review link</p>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Happy patients (4–5★) get this link after the visit. Concerns stay private.
                      </p>
                      <div className="mt-3 flex items-center gap-2">
                        <Input
                          className="flex-1 font-mono text-xs"
                          placeholder="https://g.page/r/…/review"
                          aria-label="Google Maps review link"
                          value={googleReviewUrl}
                          onChange={(e) => setGoogleReviewUrl(e.target.value)}
                        />
                        {googleReviewUrl ? (
                          <a
                            href={googleReviewUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-border px-3 py-2 text-xs font-semibold hover:bg-muted"
                          >
                            <ExternalLink className="size-3.5" />
                            Test
                          </a>
                        ) : null}
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-dashed border-border px-3.5 py-3 text-xs text-muted-foreground">
                      <span className="font-semibold text-foreground">Google review prompts</span> — Pro / Enterprise
                    </div>
                  )}
                </div>
              
                  </SettingsSection>
                ) : null}

                {activeTab === "payments" ? (
                  <SettingsSection
                    title="Desk payments"
                    detail="Walk-in default, UPI QR, optional online advance, and optional clinic Razorpay (money to you)."
                    footer={saveFooter}
                  >
                    <div className="space-y-4">
                      <div className="rounded-xl border border-border/70 bg-muted/15 px-4 py-3.5">
                        <p className="text-xs font-semibold text-foreground">Default walk-in payment tab</p>
                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                          Opens on this choice when reception registers a walk-in. Desk can still change per visit.
                        </p>
                        <div className="mt-3 grid grid-cols-3 gap-2" role="radiogroup" aria-label="Default walk-in payment">
                          {(
                            [
                              { value: "paid" as const, label: "Paid now", hint: "Cash or UPI" },
                              { value: "pending" as const, label: "Pay later", hint: "Doctor collects" },
                              { value: "free" as const, label: "Free", hint: "No charge" },
                            ]
                          ).map((option) => {
                            const active = defaultWalkInPaymentStatus === option.value;
                            return (
                              <button
                                key={option.value}
                                type="button"
                                role="radio"
                                aria-checked={active}
                                onClick={() => setDefaultWalkInPaymentStatus(option.value)}
                                className={
                                  active
                                    ? "rounded-xl border-2 border-primary bg-primary/10 px-2 py-2.5 text-center"
                                    : "rounded-xl border-2 border-border/70 bg-card px-2 py-2.5 text-center hover:bg-muted/40"
                                }
                              >
                                <span className="block text-xs font-bold text-foreground">{option.label}</span>
                                <span className="mt-0.5 block text-[10px] text-muted-foreground">{option.hint}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {clinic?.allowDeskUpi ? (
                        <>
                          <DeskUpiSettingsCard
                            clinicName={name || clinic.name || "Clinic"}
                            deskUpiVpa={deskUpiVpa}
                            savedVpa={clinic.deskUpiVpa ?? ""}
                            onChange={setDeskUpiVpa}
                            webBookingHoldEnabled={webBookingHoldEnabled}
                            webBookingHoldAmountInr={webBookingHoldAmountInr}
                            onHoldEnabledChange={setWebBookingHoldEnabled}
                            onHoldAmountChange={setWebBookingHoldAmountInr}
                            razorpayConnected={clinic.razorpayConnected === true}
                            isLab={clinic.kind === "lab"}
                          />
                          <ClinicRazorpayCard
                            connected={clinic.razorpayConnected === true}
                            keyId={clinic.razorpayKeyId ?? null}
                            webhookConfigured={clinic.razorpayWebhookConfigured === true}
                            webhookUrl={clinic.razorpayWebhookUrl || ""}
                            onChanged={() => {
                              void queryClient.invalidateQueries({ queryKey: sessionQuery.queryKey });
                            }}
                          />
                        </>
                      ) : (
                        <div className="rounded-xl border border-dashed border-border bg-muted/15 px-4 py-4 text-xs text-muted-foreground">
                          <div className="flex items-center gap-2">
                            <QrCode className="size-4" />
                            <span className="font-semibold text-foreground">Desk UPI / Razorpay</span>
                            <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-bold">Pro+</span>
                          </div>
                          <p className="mt-1.5">
                            Save a clinic UPI ID and optionally connect Razorpay for auto-Paid advances. Unlocks on Pro.
                          </p>
                        </div>
                      )}

                      <div className="rounded-xl border border-border/70 bg-muted/15 px-4 py-3.5">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <p className="text-xs font-semibold text-foreground">GST on receipts</p>
                            <p className="mt-0.5 text-[11px] text-muted-foreground">
                              Optional. Most clinics leave this off — Payment still downloads a simple receipt PDF.
                            </p>
                          </div>
                          <label className="flex items-center gap-2 text-xs font-semibold text-foreground">
                            <input
                              type="checkbox"
                              checked={gstEnabled}
                              onChange={(event) => {
                                setGstEnabled(event.target.checked);
                                if (!event.target.checked) {
                                  setGstin("");
                                  setGstRatePercent("0");
                                }
                              }}
                            />
                            Use GST
                          </label>
                        </div>
                        {gstEnabled ? (
                          <div className="mt-3 grid gap-3 sm:grid-cols-2">
                            <label className={cn(labelClass, "text-xs")}>
                              GSTIN
                              <Input
                                className="font-mono uppercase"
                                value={gstin}
                                maxLength={15}
                                placeholder="22AAAAA0000A1Z5"
                                onChange={(event) => setGstin(event.target.value.toUpperCase().replace(/[^0-9A-Z]/g, "").slice(0, 15))}
                              />
                            </label>
                            <label className={cn(labelClass, "text-xs")}>
                              Legal name (optional)
                              <Input
                                
                                value={legalName}
                                maxLength={120}
                                placeholder={name || "Same as clinic name"}
                                onChange={(event) => setLegalName(event.target.value.slice(0, 120))}
                              />
                            </label>
                            <label className={cn(labelClass, "text-xs")}>
                              Invoice prefix
                              <Input
                                className="font-mono uppercase"
                                value={invoicePrefix}
                                maxLength={12}
                                placeholder="INV"
                                onChange={(event) => setInvoicePrefix(event.target.value.replace(/[^A-Za-z0-9-]/g, "").slice(0, 12))}
                              />
                            </label>
                            <label className={cn(labelClass, "text-xs")}>
                              GST rate
                              <select
                                className={cn(inputClass)}
                                value={gstRatePercent}
                                onChange={(event) => setGstRatePercent(event.target.value)}
                              >
                                {[0, 5, 12, 18, 28].map((rate) => (
                                  <option key={rate} value={String(rate)}>
                                    {rate === 0 ? "0% (no tax line)" : `${rate}%`}
                                  </option>
                                ))}
                              </select>
                            </label>
                          </div>
                        ) : null}
                      </div>
                    </div>
                  </SettingsSection>
                ) : null}
              </form>
              ) : null}

              {activeTab === "booking" ? (
                <SettingsSection
                  title="Booking QR for reception"
                  detail="Download the QR or full stand card, keep it on your phone or print it. Patients scan, book on your page, and get the queue number on WhatsApp."
                  footer={
                    <div className="flex flex-col gap-3">
                      <p className="text-xs text-muted-foreground">
                        {currentBookingUrl
                          ? "Print the stand for the reception desk, or share the link on your social pages."
                          : "Set a valid WhatsApp number in WhatsApp settings first."}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          className={cn(actionClass, "text-xs font-semibold")}
                          onClick={handlePrintQr}
                          disabled={!currentBookingUrl}
                        >
                          <Printer className="size-3.5" />
                          Print stand
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          className={cn(actionClass, "text-xs font-semibold")}
                          onClick={copyLink}
                          disabled={!currentBookingUrl}
                        >
                          {copied ? (
                            <>
                              <Check className="size-3.5 text-success" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="size-3.5" />
                              Copy link
                            </>
                          )}
                        </Button>
                        {currentBookingUrl ? (
                          <a
                            href={currentBookingUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-background px-3 py-2 text-xs font-semibold text-foreground hover:bg-muted"
                          >
                            <ExternalLink className="size-3.5" />
                            Open booking page
                          </a>
                        ) : null}
                      </div>
                    </div>
                  }
                >
                  <div className="grid gap-5 lg:grid-cols-[minmax(0,280px)_minmax(0,1fr)] lg:items-start">
                    {/* Printable stand preview */}
                    <div
                      id="booking-qr-print"
                      className="mx-auto w-full max-w-[280px] overflow-hidden rounded-2xl border border-border bg-white text-center shadow-sm print:mx-auto print:max-w-[320px] print:border-border print:shadow-none"
                    >
                      <div className="border-b border-border/70 bg-[linear-gradient(180deg,oklch(0.97_0.02_180),white)] px-5 pb-4 pt-5">
                        {logoUrl ? (
                          <img
                            src={logoUrl}
                            alt=""
                            className="mx-auto mb-3 size-12 rounded-xl border border-border object-contain p-0.5"
                          />
                        ) : null}
                        <p className="text-[15px] font-bold tracking-tight text-foreground">
                          {name || clinic?.name || "Clinic"}
                        </p>
                        <p className="mt-1 text-[12px] font-medium text-muted-foreground">
                          Scan to book your visit
                        </p>
                      </div>

                      <div className="flex flex-col items-center px-5 py-5">
                        <div className="grid size-[200px] place-items-center rounded-2xl border border-border bg-white p-3 shadow-sm">
                          {qrCodeApiUrl && !qrImgError ? (
                            <img
                              src={qrCodeApiUrl}
                              alt="Clinic booking QR"
                              className="size-full object-contain"
                              onError={() => setQrImgError(true)}
                            />
                          ) : (
                            <div className="flex flex-col items-center gap-2 text-muted-foreground">
                              <QrCode className="size-16 opacity-40" />
                              <span className="text-[11px] font-medium">QR not ready</span>
                            </div>
                          )}
                        </div>

                        <div className="mt-4 flex items-center justify-center gap-1.5 text-[13px] font-semibold text-foreground">
                          <Smartphone className="size-3.5 text-success" />
                          {bookingPhoneLabel || "WhatsApp number not set"}
                        </div>

                        <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
                          Book in a minute. Your queue number comes on WhatsApp.
                        </p>
                        {!isDedicatedWa && clinic?.slug ? (
                          <p className="mt-2 text-[11px] text-muted-foreground">
                            Or WhatsApp{" "}
                            <span className="rounded bg-muted/70 px-1.5 py-0.5 font-mono font-semibold text-foreground">BOOK {clinic.slug}</span>
                          </p>
                        ) : null}

                        <div className="mt-4 flex w-full flex-col gap-2 print:hidden">
                          <Button
                            type="button"
                            className={cn(actionClass, "h-10 w-full text-xs font-semibold shadow-brand")}
                            onClick={() => void handleDownloadStandPng()}
                            disabled={!currentBookingUrl || !qrCodeApiUrl}
                          >
                            <Download className="size-3.5" />
                            Download stand (PNG)
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            className={cn(actionClass, "h-9 w-full text-xs font-semibold")}
                            onClick={() => void handleDownloadQrPng()}
                            disabled={!currentBookingUrl}
                          >
                            <Download className="size-3.5" />
                            Download QR only
                          </Button>
                        </div>
                      </div>
                    </div>

                    {/* Side details */}
                    <div className="flex min-w-0 flex-col gap-4 print:hidden">
                      <div className="rounded-2xl border border-border/70 bg-muted/15 p-4">
                        <p className="text-[12px] font-semibold tracking-[0.12em] text-muted-foreground">
                          How it works
                        </p>
                        <ol className="mt-3 space-y-2.5 text-[13px] text-foreground">
                          <li className="flex gap-2.5">
                            <span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary/10 text-[11px] font-bold text-primary">
                              1
                            </span>
                            <span className="pt-0.5 text-muted-foreground">
                              Patient scans the QR at reception
                            </span>
                          </li>
                          <li className="flex gap-2.5">
                            <span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary/10 text-[11px] font-bold text-primary">
                              2
                            </span>
                            <span className="pt-0.5 text-muted-foreground">
                              Your clinic's booking page opens: they pick the doctor and day
                            </span>
                          </li>
                          <li className="flex gap-2.5">
                            <span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary/10 text-[11px] font-bold text-primary">
                              3
                            </span>
                            <span className="pt-0.5 text-muted-foreground">
                              They get a queue number at once, with the confirmation on WhatsApp
                            </span>
                          </li>
                        </ol>
                      </div>

                      <div className="rounded-2xl border border-border/70 bg-card p-4">
                        <p className="text-[12px] font-semibold tracking-[0.12em] text-muted-foreground">
                          Patient link
                        </p>
                        <p className="mt-2 break-all rounded-xl border border-border/60 bg-muted/20 px-3 py-2.5 font-mono text-[12px] leading-relaxed text-foreground select-all">
                          {currentBookingUrl || "Booking link unavailable — refresh the page or contact support"}
                        </p>
                        <div className="mt-3 flex flex-wrap gap-2 text-[11px] text-muted-foreground">
                          <span className="inline-flex items-center gap-1 rounded-lg border border-border/70 bg-background px-2 py-1 font-medium">
                            <Smartphone className="size-3" />
                            {isDedicatedWa ? "Your own WhatsApp number" : "ClinicTurn WhatsApp number"}
                          </span>
                          {clinic?.slug ? (
                            <span className="inline-flex items-center gap-1 rounded-lg border border-border/70 bg-background px-2 py-1 font-medium">
                              Booking code: <span className="font-mono">{clinic.slug}</span>
                            </span>
                          ) : null}
                        </div>
                      </div>

                      {!currentBookingUrl ? (
                        <div className="flex items-start gap-2 rounded-2xl border border-warning/30 bg-warning/10 px-3.5 py-3 text-[12px] text-warning">
                          <AlertCircle className="mt-0.5 size-4 shrink-0" />
                          <p>
                            {isDedicatedWa
                              ? "Save your dedicated WhatsApp display number under WhatsApp, then refresh."
                              : "Reload the desk so the shared ClinicTurn booking link can load."}
                          </p>
                        </div>
                      ) : null}
                    </div>
                  </div>
                </SettingsSection>
              ) : null}

              {activeTab === "whatsapp-credits" ? <CreditsCard /> : null}
              {activeTab === "care-tools" ? <CareToolsCard /> : null}
              {activeTab === "whatsapp-messages" ? <AutomationCard /> : null}
              {/* Whole pages shown here: they scroll inside the panel like every other section. */}
              {activeTab === "feedback" || activeTab === "referrals" || activeTab === "packages" ? (
                <div className="min-h-0 flex-1 overflow-y-auto rounded-[20px] [&>main]:p-0">
                  {activeTab === "feedback" ? <FeedbackScreen /> : null}
                  {activeTab === "referrals" ? <ReferralsScreen /> : null}
                  {activeTab === "packages" ? <PackagesScreen /> : null}
                </div>
              ) : null}
              {activeTab === "ai" ? (
                <SettingsSection
                  wide
                  title="AI assistant"
                  detail="A separate add-on that answers patients on WhatsApp. You switch it on; it runs while the subscription lasts and credits remain."
                >
                  <AiCard />
                </SettingsSection>
              ) : null}
              {activeTab === "access" ? (
                <SettingsSection
                  wide
                  title="Roles & access"
                  detail="Choose which pages each reception and doctor login can open. Switched-off pages leave their menu and stay closed on the server too."
                >
                  <AccessScreen />
                </SettingsSection>
              ) : null}

              {activeTab === "account" ? (
                <SettingsSection title="Account" detail="Who is signed in on this desk.">
                <dl className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-border/70 bg-muted/15 px-3 py-2.5">
                    <dt className="text-[12px] font-semibold text-muted-foreground">Name</dt>
                    <dd className="mt-1 truncate text-sm font-semibold text-foreground">
                      {session.data?.name || "—"}
                    </dd>
                  </div>
                  <div className="rounded-xl border border-border/70 bg-muted/15 px-3 py-2.5">
                    <dt className="text-[12px] font-semibold text-muted-foreground">Role</dt>
                    <dd className="mt-1 text-sm font-semibold capitalize text-foreground">
                      {session.data?.role || "—"}
                    </dd>
                  </div>
                  <div className="rounded-xl border border-border/70 bg-muted/15 px-3 py-2.5 sm:col-span-2">
                    <dt className="text-[12px] font-semibold text-muted-foreground">Clinic</dt>
                    <dd className="mt-1 truncate text-sm font-semibold text-foreground">
                      {clinic?.name || "—"}
                    </dd>
                  </div>
                </dl>
              
                </SettingsSection>
              ) : null}

              {activeTab === "password" ? (
                <SettingsSection
                  title="Password"
                  detail="Updating password signs out other devices on this account. Reception logins are reset only by you from Team."
                >
                  {session.data?.email ? (
                    <PasswordAccountForm email={session.data.email} />
                  ) : (
                    <p className="text-xs text-muted-foreground">Sign in again to manage your password.</p>
                  )}
                </SettingsSection>
              ) : null}

              {activeTab === "branches" ? (
                <SettingsSection
                  title="Branches"
                  detail="Add another location under the same owner login. Each branch keeps its own desk data."
                >
                  <BranchesPanel />
                </SettingsSection>
              ) : null}

              {activeTab === "plan" ? (
                <SettingsSection
                  title="Plan"
                  detail="Seats, WhatsApp line, and what this clinic can use."
                  action={
                  <span
                    className={cn(
                      "shrink-0 rounded-full border px-2.5 py-0.5 text-[12px] font-semibold",
                      clinic?.plan === "pro"
                        ? "border-primary/30 bg-primary/10 text-primary"
                        : "border-border bg-muted text-muted-foreground",
                    )}
                  >
                    {clinic?.plan || "Starter"}
                  </span>
                  }
                >
                {clinic?.customSeats ? (
                  <p className="mb-2 rounded-xl border border-primary/25 bg-primary/5 px-3 py-2 text-xs font-medium text-foreground">
                    Your {clinic.kind === "lab" ? "lab" : "clinic"} has its own seats, agreed with ClinicTurn. They stay when you change plan; ask us to change them.
                  </p>
                ) : null}
                <dl className="grid gap-2 text-xs sm:grid-cols-2">
                  <div className="flex items-center justify-between rounded-xl border border-border/70 bg-muted/15 px-3 py-2.5">
                    <dt className="font-medium text-muted-foreground">Status</dt>
                    <dd
                      className={cn(
                        "font-semibold capitalize",
                        clinic?.status === "active"
                          ? "text-success"
                          : clinic?.status === "inactive"
                            ? "text-warning"
                            : "text-destructive",
                      )}
                    >
                      {clinic?.status || "active"}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between rounded-xl border border-border/70 bg-muted/15 px-3 py-2.5">
                    <dt className="font-medium text-muted-foreground">Subscription</dt>
                    <dd className="font-semibold capitalize text-foreground">
                      {clinic?.subscriptionStatus || "—"}
                    </dd>
                  </div>
                  {clinic?.kind === "lab" ? (
                    <div className="flex items-center justify-between rounded-xl border border-border/70 bg-muted/15 px-3 py-2.5">
                      <dt className="font-medium text-muted-foreground">Collector logins</dt>
                      <dd className="font-semibold text-foreground tabular-nums">up to {clinic?.maxCollectors ?? 0}</dd>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between rounded-xl border border-border/70 bg-muted/15 px-3 py-2.5">
                      <dt className="font-medium text-muted-foreground">Doctor seats</dt>
                      <dd
                        className={cn(
                          "font-semibold tabular-nums",
                          clinic?.isDowngradedExceeded ? "text-destructive" : "text-foreground",
                        )}
                      >
                        {clinic?.activeDoctorCount ?? 1} / {clinic?.maxDoctors ?? 1}
                      </dd>
                    </div>
                  )}
                  <div className="flex items-center justify-between rounded-xl border border-border/70 bg-muted/15 px-3 py-2.5">
                    <dt className="font-medium text-muted-foreground">Reception logins</dt>
                    <dd className="font-semibold text-foreground tabular-nums">up to {clinic?.maxReceptionists ?? 1}</dd>
                  </div>
                  <div className="flex items-center justify-between rounded-xl border border-border/70 bg-muted/15 px-3 py-2.5">
                    <dt className="font-medium text-muted-foreground">Branches</dt>
                    <dd className="font-semibold text-foreground tabular-nums">up to {clinic?.maxBranches ?? 1}</dd>
                  </div>
                  <div className="flex items-center justify-between rounded-xl border border-border/70 bg-muted/15 px-3 py-2.5">
                    <dt className="font-medium text-muted-foreground">WhatsApp</dt>
                    <dd className="font-semibold text-foreground">
                      {clinic?.whatsappChannelType === "dedicated" ? "Dedicated" : "Shared"}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between rounded-xl border border-border/70 bg-muted/15 px-3 py-2.5 sm:col-span-2">
                    <dt className="font-medium text-muted-foreground">Desk billing</dt>
                    <dd className="font-semibold text-foreground">
                      {clinic?.allowDeskUpi ? "Cash, UPI" : "Cash only"}
                    </dd>
                  </div>
                </dl>

                {clinic?.statusReason ? (
                  <p className="mt-3 border-l-2 border-border pl-2.5 text-[11px] text-muted-foreground">
                    {clinic.statusReason}
                  </p>
                ) : null}
                {clinic?.isDowngradedExceeded ? (
                  <p className="mt-3 rounded-xl border border-warning/30 bg-warning/10 px-3 py-2 text-[11px] font-medium text-warning">
                    Plan limit exceeded — deactivate extra doctors or upgrade.
                  </p>
                ) : null}

                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setComparingPlans(true)}
                  className={cn(actionClass, "mt-4 w-full text-xs font-semibold")}
                >
                  Compare plans
                  <ChevronRight className="ml-auto size-3.5 text-muted-foreground" />
                </Button>
                <ExtraSeatsCard />
                </SettingsSection>
              ) : null}
            </div>
          </div>
        </div>
      )}

      <Modal
        open={comparingPlans}
        onClose={() => setComparingPlans(false)}
        size="xl"
        scrollable={false}
        title="Practice plans"
        description="Ask ClinicTurn to switch plans. You get an email when it is accepted."
      >
        <PlansCompare
          plan={clinic?.plan}
          requested={clinic?.planRequest?.plan}
          country={clinic?.country || "IN"}
          currencySymbol={"₹"}
          subscriptionStatus={clinic?.subscriptionStatus}
          planPrices={clinic?.planPrices}
          planMessages={clinic?.planMessages}
          planSeats={clinic?.planSeats}
          customNote={
            clinic?.customSeats
              ? clinic.kind === "lab"
                ? `Your lab has its own seats, agreed with ClinicTurn: ${clinic.maxReceptionists} reception and ${clinic.maxCollectors} collector logins, ${clinic.maxBranches} branch${clinic.maxBranches === 1 ? "" : "es"}.`
                : `Your clinic has its own seats, agreed with ClinicTurn: ${clinic.maxDoctors} doctor${clinic.maxDoctors === 1 ? "" : "s"}, ${clinic.maxReceptionists} reception login${clinic.maxReceptionists === 1 ? "" : "s"}, ${clinic.maxBranches} branch${clinic.maxBranches === 1 ? "" : "es"}.`
              : undefined
          }
          canPayOnline={clinic?.onlinePaymentAvailable === true}
          onClose={() => setComparingPlans(false)}
        />
      </Modal>
      <Modal open={sectionsOpen} title="Settings" description="Pick a section." onClose={() => setSectionsOpen(false)}>
        <nav aria-label="Settings sections" className="flex flex-col gap-4">
          {settingsNav
            .filter((group) => group.items.length > 0)
            .map((group) => (
              <div key={group.group} className="flex flex-col gap-0.5">
                <p className="px-2.5 pb-1 text-[12px] font-medium text-muted-foreground">{group.group}</p>
                <div className="grid grid-cols-1 gap-0.5 sm:grid-cols-2">{group.items.map((item) => renderNavButton(item))}</div>
              </div>
            ))}
        </nav>
      </Modal>
    </Page>
  );
}


/** The plan cards, with seat lines from Admin → Pricing when the server sends them. */
function planCards(
  messages: { starter: number; pro: number; enterprise: number },
  kind: "clinic" | "lab" = "clinic",
  seats?: Record<"starter" | "pro" | "enterprise", PlanSeats>,
) {
  return planCardsBase(messages, kind).map((card) => ({ ...card, features: withSeats(card.features, kind, seats?.[card.id]) }));
}

function planCardsBase(messages: { starter: number; pro: number; enterprise: number }, kind: "clinic" | "lab" = "clinic"): Array<{
  id: "starter" | "pro" | "enterprise";
  title: string;
  blurb: string;
  popular?: boolean;
  accent: "muted" | "primary" | "purple";
  features: string[];
}> {
  // A lab sees its own plans: samples, home collection and collectors instead of doctor seats.
  if (kind === "lab") {
    const accents = { starter: "muted", pro: "primary", enterprise: "purple" } as const;
    return LAB_PLAN_CATALOG.map((row) => ({
      id: row.plan,
      title: row.title,
      blurb: row.who,
      popular: row.plan === "pro",
      accent: accents[row.plan],
      features: [`${messages[row.plan].toLocaleString("en-IN")} WhatsApp messages / month`, ...row.features],
    }));
  }
  const desk = {
    starter: "Desk billing: cash only",
    pro: "Desk billing: cash + UPI",
    enterprise: "Desk billing: cash + UPI",
  };
  return [
    {
      id: "starter",
      title: "Starter",
      blurb: "One doctor, one desk line",
      accent: "muted",
      features: [
        "1 doctor + 1 reception login",
        `${messages.starter.toLocaleString("en-IN")} WhatsApp messages / month`,
        "Shared platform WhatsApp number",
        "QR + BOOK token booking",
        "FIFO live queue",
        desk.starter,
        "Digital Rx saved at the clinic",
      ],
    },
    {
      id: "pro",
      title: "Pro",
      blurb: "Multi-doctor growing clinics",
      popular: true,
      accent: "primary",
      features: [
        "Up to 4 doctors + 2 reception logins",
        `${messages.pro.toLocaleString("en-IN")} WhatsApp messages / month`,
        "Dedicated WhatsApp line",
        "WhatsApp message log",
        "Waiting-room TV display",
        "Google review link",
        desk.pro,
        "Staff inbox & alerts",
        "Digital Rx saved at the clinic",
      ],
    },
    {
      id: "enterprise",
      title: "Enterprise",
      blurb: "Card desk, 8 doctors & priority support",
      accent: "purple",
      features: [
        "Up to 8 doctors + 5 reception logins",
        `${messages.enterprise.toLocaleString("en-IN")} WhatsApp messages / month`,
        "Dedicated WhatsApp line",
        "WhatsApp message log",
        "Waiting-room TV display",
        "Google review link",
        desk.enterprise,
        "Staff inbox & alerts",
        "Priority support desk",
        "Digital Rx saved at the clinic",
      ],
    },
  ];
}

function PlansCompare({
  plan,
  requested,
  currencySymbol,
  subscriptionStatus,
  planPrices,
  planMessages,
  planSeats,
  customNote,
  canPayOnline,
  onClose,
}: {
  canPayOnline: boolean;
  plan?: string;
  requested?: string;
  country: "IN";
  currencySymbol: string;
  subscriptionStatus?: string;
  planPrices?: { starter: number; pro: number; enterprise: number };
  planMessages?: { starter: number; pro: number; enterprise: number };
  planSeats?: Record<"starter" | "pro" | "enterprise", PlanSeats>;
  customNote?: string;
  onClose: () => void;
}) {
  const current = (plan || "starter") as "starter" | "pro" | "enterprise";
  const prices = planPrices ?? defaultPlanPrices();
  const planKind = useQuery(sessionQuery).data?.clinic?.kind ?? "clinic";
  const queryClient = useQueryClient();
  const request = useMutation({
    mutationFn: (next: "starter" | "pro" | "enterprise") => requestPlanChange(next),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: sessionQuery.queryKey });
    },
  });

  const pay = useMutation({
    mutationFn: (choice: { plan: "starter" | "pro" | "enterprise"; months: 1 | 12 }) =>
      createPlanPaymentLink(choice.plan, choice.months),
    onSuccess: (link) => {
      window.location.assign(link.url);
    },
  });

  return (
    <div className="flex flex-col gap-3">
      {customNote ? (
        <p className="rounded-xl border border-primary/25 bg-primary/5 px-3 py-2 text-xs font-medium text-foreground">{customNote}</p>
      ) : null}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {planCards(planMessages ?? { starter: 500, pro: 2000, enterprise: 5000 }, planKind, planSeats).map((card) => {
          const active = current === card.id;
          const price = formatPlanPrice(prices[card.id], currencySymbol);
          const trialing = active && card.id === "pro" && subscriptionStatus === "trialing";
          return (
            <div
              key={card.id}
              className={cn(
                "relative flex min-w-0 flex-col rounded-2xl border p-3.5",
                active
                  ? card.accent === "purple"
                    ? "border-purple-500/50 bg-purple-500/5 ring-1 ring-purple-500/30"
                    : "border-primary/50 bg-primary/5 ring-1 ring-primary/25"
                  : "border-border/80 bg-muted/15",
              )}
            >
              <div className="mb-2.5 flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    {card.id === "starter" ? (
                      <Shield className="size-4 shrink-0 text-muted-foreground" />
                    ) : card.id === "pro" ? (
                      <Zap className="size-4 shrink-0 text-primary" />
                    ) : (
                      <Crown className="size-4 shrink-0 text-purple-600 dark:text-purple-400" />
                    )}
                    <h3 className="font-display text-base font-semibold tracking-tight">{card.title}</h3>
                  </div>
                  <p className="mt-1 font-display text-lg font-bold tracking-tight">
                    {price}
                    <span className="ml-0.5 text-[11px] font-semibold text-muted-foreground">/mo</span>
                  </p>
                  <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">{card.blurb}</p>
                </div>
                {active ? (
                  <span
                    className={cn(
                      "shrink-0 rounded-md px-1.5 py-0.5 text-[12px] font-semibold",
                      card.accent === "purple"
                        ? "bg-purple-600 text-white"
                        : "bg-primary text-primary-foreground",
                    )}
                  >
                    {trialing ? "Trial" : "Current"}
                  </span>
                ) : card.popular ? (
                  <span className="shrink-0 rounded-md bg-muted px-1.5 py-0.5 text-[12px] font-semibold text-muted-foreground">
                    Popular
                  </span>
                ) : null}
              </div>

              <ul className="flex flex-1 flex-col gap-1.5">
                {card.features.map((feature) => (
                  <li key={feature} className="flex items-start gap-2 text-[12px] leading-snug text-foreground">
                    <Check
                      className={cn(
                        "mt-0.5 size-3.5 shrink-0",
                        card.accent === "purple"
                          ? "text-purple-600 dark:text-purple-400"
                          : card.accent === "primary"
                            ? "text-primary"
                            : "text-muted-foreground",
                      )}
                    />
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>
              {trialing || !active ? (
                <Button
                  type="button"
                  className="mt-3 h-8 text-[11px] font-semibold"
                  disabled={request.isPending || requested === card.id}
                  onClick={() => request.mutate(card.id)}
                >
                  {requested === card.id
                    ? "Requested — waiting for approval"
                    : trialing
                      ? "Ask to keep Pro"
                      : `Ask admin for ${card.title}`}
                </Button>
              ) : null}
              {canPayOnline ? (
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    className="h-8 text-[11px] font-semibold"
                    disabled={pay.isPending}
                    onClick={() => pay.mutate({ plan: card.id, months: 1 })}
                  >
                    Pay 1 month
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className="h-8 text-[11px] font-semibold"
                    disabled={pay.isPending}
                    onClick={() => pay.mutate({ plan: card.id, months: 12 })}
                  >
                    Pay 1 year
                  </Button>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-border/70 pt-2.5">
        <p className="min-w-0 text-xs text-muted-foreground">
          On <span className="font-semibold capitalize text-foreground">{current}</span>
          {subscriptionStatus ? ` · ${subscriptionStatus}` : ""}. Admin approves 1 month or 1 year — then login unlocks.
          {requested ? ` Waiting on ${requested}.` : null}
          {request.error instanceof ApiError ? ` ${request.error.message}` : null}
          {pay.error instanceof ApiError ? ` ${pay.error.message}` : null}
        </p>
        <Button type="button" className={cn(actionClass, "shrink-0")} onClick={onClose}>
          Done
        </Button>
      </div>
    </div>
  );
}
