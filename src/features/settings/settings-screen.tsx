"use client";

import { LocationFields } from "@/components/forms/location-fields";
import { emptyLocation, isLocationEmpty, locationProblem, type ClinicLocationValue } from "@/lib/india";

import { PasswordRules, passwordIssue } from "@/components/ui/password-rules";
import { changePassword, requestPlanChange, sessionQuery } from "@/api/auth/auth.api";
import { defaultPlanPrices, formatPlanPrice } from "@/lib/desk-payment";
import { ApiError, setToken } from "@/api/client";
import { createPlanPaymentLink, updateSettings, uploadClinicLogo } from "@/api/settings/settings.api";
import { AutomationCard } from "./automation-card";
import { CreditsCard } from "./credits-card";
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
  Check,
  CheckCircle2,
  ChevronRight,
  Coins,
  Copy,
  Crown,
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
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

type SettingsTab =
  | "profile"
  | "whatsapp"
  | "payments"
  | "booking"
  | "whatsapp-credits"
  | "whatsapp-messages"
  | "account"
  | "password"
  | "plan";

function SettingsSection({
  title,
  detail,
  children,
  action,
  footer,
}: {
  title: string;
  detail?: string;
  children: React.ReactNode;
  action?: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-border/70 bg-card">
      <div className="flex shrink-0 items-start justify-between gap-3 border-b border-border/60 px-4 py-4 sm:px-5">
        <div className="min-w-0">
          <h2 className="text-base font-semibold tracking-tight text-foreground sm:text-[17px]">{title}</h2>
          {detail ? <p className="mt-1 text-[12px] leading-relaxed text-muted-foreground sm:text-[13px]">{detail}</p> : null}
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5 sm:py-5">{children}</div>
      {footer ? (
        <div className="shrink-0 border-t border-border/60 bg-muted/15 px-4 py-3 sm:px-5">{footer}</div>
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
}: {
  clinicName: string;
  deskUpiVpa: string;
  savedVpa: string;
  onChange: (value: string) => void;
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

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs leading-relaxed text-muted-foreground">
          Walk-in and payment screens build the fee QR from this ID. After the patient pays, desk taps{" "}
          <span className="font-semibold text-foreground">Payment received</span>, then Issue Token.
        </p>
        <span className="shrink-0 rounded-full border border-primary/25 bg-primary/10 px-2.5 py-0.5 text-[10px] font-bold text-primary">
          Pro+
        </span>
      </div>

      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
        <div className="flex min-w-0 flex-col gap-3">
          <label className="text-xs font-semibold text-foreground">
            UPI ID / VPA
            <input
              className="field mt-1.5 font-mono text-xs"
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
              Saved for this clinic — walk-in QR is ready
            </p>
          ) : valid ? (
            <p className="text-[11px] text-muted-foreground">
              Looks valid — tap Save settings below to lock it for this clinic.
            </p>
          ) : (
            <p className="text-[11px] text-muted-foreground">
              Use the same VPA patients already pay to. Each clinic has its own ID.
            </p>
          )}

          <ol className="space-y-1.5 rounded-xl border border-border/70 bg-card/80 px-3 py-2.5 text-[11px] text-muted-foreground">
            <li>
              <span className="font-semibold text-foreground">1.</span> Save UPI ID here (once per clinic)
            </li>
            <li>
              <span className="font-semibold text-foreground">2.</span> Walk-in → Continue to payment → QR shows fee
            </li>
            <li>
              <span className="font-semibold text-foreground">3.</span> Patient scans → pays → desk taps Payment received → Issue token
            </li>
          </ol>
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
  const [logoUrl, setLogoUrl] = useState("");
  const [bannerUrl, setBannerUrl] = useState("");
  const [googleReviewUrl, setGoogleReviewUrl] = useState("");
  const [deskUpiVpa, setDeskUpiVpa] = useState("");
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
  const [currentPassword, setCurrentPassword] = useState("");
  const [nextPassword, setNextPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordSaved, setPasswordSaved] = useState(false);
  const [activeTab, setActiveTab] = useState<SettingsTab>("profile");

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
    setGoogleReviewUrl(clinic.googleReviewUrl ?? "");
    setDeskUpiVpa(clinic.deskUpiVpa ?? "");
    setLogoUrl(clinic.logoUrl ?? "");
    setBannerUrl(clinic.bannerUrl ?? "");
    setFilled(true);
  }, [clinic, filled]);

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
      return updateSettings({
        name,
        address: empty ? null : clinic?.address ?? null,
        ...(empty ? {} : { location }),
        phone: phone || null,
        turnAlertAhead: ahead,
        whatsappDisplayPhone: clinic?.allowDedicatedWhatsApp ? whatsappDisplayPhone || null : null,
        whatsappPhoneNumberId: clinic?.allowDedicatedWhatsApp ? whatsappPhoneNumberId || null : null,
        googleReviewUrl: clinic?.allowGoogleReview ? googleReviewUrl || null : null,
        deskUpiVpa: clinic?.allowDeskUpi ? deskUpiVpa.trim() || null : null,
        logoUrl: logoUrl || null,
        bannerUrl: bannerUrl || null,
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
      await queryClient.invalidateQueries({ queryKey: sessionQuery.queryKey });
      setTimeout(() => setSaved(false), 3000);
    },
    onError: (reason) => setError(reason instanceof ApiError ? reason.message : "Could not save settings"),
  });

  const passwordChange = useMutation({
    mutationFn: () => {
      if (nextPassword !== confirmPassword) throw new ApiError("New passwords do not match", 400);
      const issue = passwordIssue(nextPassword);
      if (issue) throw new ApiError(`New password needs: ${issue.toLowerCase()}`, 400);
      return changePassword(currentPassword, nextPassword);
    },
    onSuccess: (result) => {
      setToken(result.token);
      setCurrentPassword("");
      setNextPassword("");
      setConfirmPassword("");
      setPasswordSaved(true);
      setTimeout(() => setPasswordSaved(false), 3000);
    },
  });

  const testWaUrl = phoneInfo.isValid
    ? `https://wa.me/${phoneInfo.rawDigits}?text=${encodeURIComponent(`Test message to ${name || "Clinic"}`)}`
    : null;

  const currentBookingUrl = clinic?.bookingLink
    ? clinic.bookingLink
    : phoneInfo.isValid && clinic?.slug
    ? `https://wa.me/${phoneInfo.rawDigits}?text=${encodeURIComponent(`BOOK ${clinic.slug}`)}`
    : null;

  const qrCodeApiUrl = currentBookingUrl
    ? `https://api.qrserver.com/v1/create-qr-code/?size=320x320&margin=10&data=${encodeURIComponent(currentBookingUrl)}`
    : null;

  const bookingPhoneLabel =
    clinic?.whatsappChannelType === "dedicated" && clinic?.whatsappDisplayPhone
      ? clinic.whatsappDisplayPhone
      : phoneInfo.isValid
        ? phoneInfo.formatted
        : clinic?.phone || null;

  const isDedicatedWa = clinic?.whatsappChannelType === "dedicated";

  function copyLink() {
    if (!currentBookingUrl) return;
    navigator.clipboard.writeText(currentBookingUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function handlePrintQr() {
    if (!currentBookingUrl || !qrCodeApiUrl) return;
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
          <p class="sub">Scan to book your token</p>
        </div>
        <div class="body">
          <img class="qr" src="${safeQr}" alt="Booking QR" />
          <p class="phone">${safePhone}</p>
          ${!isDedicatedWa && safeSlug ? `<p class="code">BOOK ${safeSlug}</p>` : ""}
          <p class="hint">${
            isDedicatedWa
              ? "Message this number to join the queue."
              : "Or WhatsApp the code above to get a token."
          }</p>
        </div>
      </div>
      <script>window.onload=function(){window.focus();window.print();}</script>
      </body></html>`);
    win.document.close();
  }

  const settingsNav: Array<{
    group: string;
    items: Array<{ id: SettingsTab; label: string; icon: LucideIcon }>;
  }> = [
    {
      group: "Clinic",
      items: [
        { id: "profile", label: "Profile", icon: Building },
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
      ],
    },
    {
      group: "Account",
      items: [
        { id: "account", label: "Account", icon: UserRound },
        { id: "password", label: "Password", icon: KeyRound },
        { id: "plan", label: "Plan", icon: Zap },
      ],
    },
  ];

  const flatNav = settingsNav.flatMap((g) => g.items);
  const activeMeta = flatNav.find((item) => item.id === activeTab) ?? flatNav[0];
  const clinicSaveTabs: SettingsTab[] = ["profile", "whatsapp", "payments"];
  const showClinicSave = clinicSaveTabs.includes(activeTab);

  const saveButton = (
    <Button
      className="action font-semibold shadow-brand"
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
          <span className="text-muted-foreground">Save to apply changes on this section</span>
        )}
      </div>
      {saveButton}
    </div>
  );

  function renderNavButton(item: { id: SettingsTab; label: string; icon: LucideIcon }, compact = false) {
    const Icon = item.icon;
    const active = activeTab === item.id;
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => {
          setActiveTab(item.id);
          setError("");
          setSaved(false);
        }}
        className={cn(
          "inline-flex items-center gap-2 rounded-xl text-left text-[13px] font-medium transition-colors",
          compact ? "shrink-0 px-3 py-2" : "w-full px-3 py-2.5",
          active
            ? "bg-primary text-primary-foreground shadow-sm"
            : "text-muted-foreground hover:bg-muted hover:text-foreground",
        )}
      >
        <Icon className={cn("size-3.5 shrink-0", active ? "opacity-100" : "opacity-70")} />
        {item.label}
      </button>
    );
  }

  return (
    <Page className="flex h-full min-h-0 max-w-none flex-1 flex-col gap-0 overflow-hidden !p-0 sm:!p-0 lg:!p-0">
      {!filled ? (
        <div className="grid h-full min-h-0 flex-1 grid-cols-1 gap-0 md:grid-cols-[220px_minmax(0,1fr)]">
          <Skeleton className="hidden h-full rounded-none md:block" />
          <div className="flex flex-col gap-3 p-4">
            <Skeleton className="h-10 w-48 rounded-xl" />
            <Skeleton className="h-64 w-full rounded-2xl" />
          </div>
        </div>
      ) : (
        <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden md:flex-row">
          {/* Desktop sidebar — full height */}
          <aside className="hidden h-full w-[220px] shrink-0 flex-col border-r border-border/70 bg-card md:flex lg:w-[240px]">
            <div className="shrink-0 border-b border-border/60 px-4 py-4">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">Settings</p>
              <p className="mt-1 truncate text-sm font-semibold text-foreground">{clinic?.name || "Clinic"}</p>
            </div>
            <nav aria-label="Settings sections" className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-2.5">
              {settingsNav.map((group) => (
                <div key={group.group} className="flex flex-col gap-0.5">
                  <p className="px-3 pb-1 pt-1 text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                    {group.group}
                  </p>
                  {group.items.map((item) => renderNavButton(item))}
                </div>
              ))}
            </nav>
          </aside>

          {/* Main panel */}
          <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
            {/* Mobile top nav */}
            <div className="shrink-0 border-b border-border/70 bg-background md:hidden">
              <div className="flex items-center justify-between gap-2 px-3 py-2.5">
                <p className="text-sm font-semibold text-foreground">Settings</p>
                <p className="truncate text-[11px] text-muted-foreground">{activeMeta.label}</p>
              </div>
              <nav
                aria-label="Settings sections"
                className="flex gap-1 overflow-x-auto px-2 pb-2 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              >
                {flatNav.map((item) => renderNavButton(item, true))}
              </nav>
            </div>

            <div className="flex min-h-0 flex-1 flex-col overflow-hidden p-3 sm:p-4 lg:p-5">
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
                    detail="Name, logo, and address on slips, WhatsApp, and prescriptions."
                    footer={saveFooter}
                  >
                <div className="mb-5 flex flex-col items-center gap-4 rounded-2xl border border-dashed border-border bg-muted/15 p-4 sm:flex-row sm:items-center">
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

                <div className="flex flex-col gap-4">
                  <label className="label">
                    Clinic name *
                    <div className="relative">
                      <Building className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
                      <input
                        className="field pl-10"
                        placeholder="e.g. Apex Health Clinic"
                        value={name}
                        onChange={(event) => setName(event.target.value)}
                        required
                      />
                    </div>
                  </label>

                  <div className="space-y-2">
                    <div>
                      <p className="text-sm font-semibold text-foreground">Clinic address</p>
                      <p className="text-xs text-muted-foreground">
                        State first, then city from the list for that state.
                      </p>
                    </div>
                    <LocationFields value={location} onChange={setLocation} />
                  </div>
                </div>
              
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
                          className={cn(
                            "field pl-10 pr-4 font-mono font-medium",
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

                  {clinic?.allowDedicatedWhatsApp ? (
                    <div className="rounded-xl border border-border/80 bg-muted/15 p-3.5">
                      <p className="text-xs font-semibold text-foreground">Dedicated WhatsApp Business line</p>
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        Patients message your clinic number directly — no BOOK prefix.
                      </p>
                      <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        <label className="label text-[11px]">
                          Display number
                          <input
                            className="field text-xs font-mono"
                            placeholder="+91 98765 43210"
                            value={whatsappDisplayPhone}
                            onChange={(e) => setWhatsappDisplayPhone(e.target.value)}
                          />
                        </label>
                        <label className="label text-[11px]">
                          Meta phone number ID
                          <input
                            className="field text-xs font-mono"
                            placeholder="From WhatsApp provider"
                            value={whatsappPhoneNumberId}
                            onChange={(e) => setWhatsappPhoneNumberId(e.target.value)}
                          />
                        </label>
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-border/80 bg-muted/15 p-3 text-[11px] text-muted-foreground">
                      <p className="font-semibold text-foreground">Shared platform channel (Starter)</p>
                      <p className="mt-1">
                        Patients scan the booking QR or send{" "}
                        <code className="font-mono font-semibold text-foreground">BOOK {clinic?.slug || "clinic"}</code>{" "}
                        to the central desk line. Dedicated number unlocks on Pro.
                      </p>
                    </div>
                  )}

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
                        <input
                          className="field flex-1 font-mono text-xs"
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
                    detail="Clinic UPI ID powers the walk-in payment QR. Save once — fee is added per visit."
                    footer={saveFooter}
                  >
                {clinic?.allowDeskUpi ? (
                  <DeskUpiSettingsCard
                    clinicName={name || clinic.name || "Clinic"}
                    deskUpiVpa={deskUpiVpa}
                    savedVpa={clinic.deskUpiVpa ?? ""}
                    onChange={setDeskUpiVpa}
                  />
                ) : (
                  <div className="rounded-xl border border-dashed border-border bg-muted/15 px-4 py-4 text-xs text-muted-foreground">
                    <div className="flex items-center gap-2">
                      <QrCode className="size-4" />
                      <span className="font-semibold text-foreground">Desk UPI QR</span>
                      <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-bold">Pro+</span>
                    </div>
                    <p className="mt-1.5">
                      Save a clinic UPI ID and show live payment QR on walk-in step 2. Unlocks on Pro.
                    </p>
                  </div>
                )}
              
                  </SettingsSection>
                ) : null}
              </form>
              ) : null}

              {activeTab === "booking" ? (
                <SettingsSection
                  title="Booking QR stand"
                  detail="Print and place at reception. Patients scan → WhatsApp opens → they get a token."
                  footer={
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <p className="text-xs text-muted-foreground">
                        {currentBookingUrl
                          ? "Ready to print for the front desk."
                          : "Set a valid WhatsApp number in WhatsApp settings first."}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          className="action text-xs font-semibold"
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
                            Open WhatsApp
                          </a>
                        ) : null}
                        <Button
                          type="button"
                          className="action text-xs font-semibold shadow-brand"
                          onClick={handlePrintQr}
                          disabled={!currentBookingUrl}
                        >
                          <Printer className="size-3.5" />
                          Print stand
                        </Button>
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
                          Scan to book your token
                        </p>
                      </div>

                      <div className="flex flex-col items-center px-5 py-5">
                        <div className="grid size-[200px] place-items-center rounded-2xl border border-border bg-white p-3">
                          {qrCodeApiUrl && !qrImgError ? (
                            <img
                              src={qrCodeApiUrl}
                              alt="Clinic WhatsApp booking QR"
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

                        {!isDedicatedWa && clinic?.slug ? (
                          <p className="mt-2 rounded-lg bg-muted/60 px-2.5 py-1 font-mono text-[11px] font-semibold text-foreground">
                            BOOK {clinic.slug}
                          </p>
                        ) : null}

                        <p className="mt-4 text-[11px] leading-relaxed text-muted-foreground">
                          {isDedicatedWa
                            ? "Message this number to join the queue."
                            : "Or WhatsApp the code above to get a token."}
                        </p>
                      </div>
                    </div>

                    {/* Side details */}
                    <div className="flex min-w-0 flex-col gap-4 print:hidden">
                      <div className="rounded-2xl border border-border/70 bg-muted/15 p-4">
                        <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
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
                              WhatsApp opens with your clinic booking message
                            </span>
                          </li>
                          <li className="flex gap-2.5">
                            <span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary/10 text-[11px] font-bold text-primary">
                              3
                            </span>
                            <span className="pt-0.5 text-muted-foreground">
                              They get a queue token automatically
                            </span>
                          </li>
                        </ol>
                      </div>

                      <div className="rounded-2xl border border-border/70 bg-card p-4">
                        <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
                          Patient link
                        </p>
                        <p className="mt-2 break-all rounded-xl border border-border/60 bg-muted/20 px-3 py-2.5 font-mono text-[12px] leading-relaxed text-foreground select-all">
                          {currentBookingUrl || "Save a valid WhatsApp number to generate this link"}
                        </p>
                        <div className="mt-3 flex flex-wrap gap-2 text-[11px] text-muted-foreground">
                          <span className="inline-flex items-center gap-1 rounded-lg border border-border/70 bg-background px-2 py-1 font-medium">
                            <Smartphone className="size-3" />
                            {isDedicatedWa ? "Dedicated line" : "Shared channel"}
                          </span>
                          {clinic?.slug ? (
                            <span className="inline-flex items-center gap-1 rounded-lg border border-border/70 bg-background px-2 py-1 font-mono font-medium">
                              slug: {clinic.slug}
                            </span>
                          ) : null}
                        </div>
                      </div>

                      {!currentBookingUrl ? (
                        <div className="flex items-start gap-2 rounded-2xl border border-warning/30 bg-warning/10 px-3.5 py-3 text-[12px] text-warning">
                          <AlertCircle className="mt-0.5 size-4 shrink-0" />
                          <p>
                            Go to <span className="font-semibold">WhatsApp</span> and save a valid clinic number —
                            then this QR will appear.
                          </p>
                        </div>
                      ) : null}
                    </div>
                  </div>
                </SettingsSection>
              ) : null}

              {activeTab === "whatsapp-credits" ? <CreditsCard /> : null}
              {activeTab === "whatsapp-messages" ? <AutomationCard /> : null}

              {activeTab === "account" ? (
                <SettingsSection title="Account" detail="Who is signed in on this desk.">
                <dl className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-border/70 bg-muted/15 px-3 py-2.5">
                    <dt className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Name</dt>
                    <dd className="mt-1 truncate text-sm font-semibold text-foreground">
                      {session.data?.name || "—"}
                    </dd>
                  </div>
                  <div className="rounded-xl border border-border/70 bg-muted/15 px-3 py-2.5">
                    <dt className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Role</dt>
                    <dd className="mt-1 text-sm font-semibold capitalize text-foreground">
                      {session.data?.role || "—"}
                    </dd>
                  </div>
                  <div className="rounded-xl border border-border/70 bg-muted/15 px-3 py-2.5 sm:col-span-2">
                    <dt className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Clinic</dt>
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
                  detail="Updating password signs out other devices on this account."
                >
                <form
                  className="flex flex-col gap-3"
                  onSubmit={(event) => {
                    event.preventDefault();
                    passwordChange.mutate();
                  }}
                >
                  <label className="label">
                    Current password
                    <input
                      type="password"
                      autoComplete="current-password"
                      value={currentPassword}
                      onChange={(event) => setCurrentPassword(event.target.value)}
                      className="field"
                      required
                    />
                  </label>
                  <label className="label">
                    New password
                    <input
                      type="password"
                      autoComplete="new-password"
                      minLength={8}
                      value={nextPassword}
                      onChange={(event) => setNextPassword(event.target.value)}
                      className="field"
                      required
                    />
                    {nextPassword ? <PasswordRules password={nextPassword} className="mt-1 font-normal" /> : null}
                  </label>
                  <label className="label">
                    Confirm new password
                    <input
                      type="password"
                      autoComplete="new-password"
                      minLength={8}
                      value={confirmPassword}
                      onChange={(event) => setConfirmPassword(event.target.value)}
                      className="field"
                      required
                    />
                  </label>
                  {passwordChange.error ? (
                    <ErrorText>
                      {passwordChange.error instanceof ApiError
                        ? passwordChange.error.message
                        : "Could not change password"}
                    </ErrorText>
                  ) : null}
                  {passwordSaved ? (
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-success">
                      <Check className="size-3.5" />
                      Password updated
                    </p>
                  ) : null}
                  <Button
                    type="submit"
                    className="action self-start text-xs font-semibold"
                    disabled={passwordChange.isPending}
                  >
                    {passwordChange.isPending ? "Updating…" : "Update password"}
                  </Button>
                </form>
              
                </SettingsSection>
              ) : null}

              {activeTab === "plan" ? (
                <SettingsSection
                  title="Plan"
                  detail="Seats, WhatsApp line, and what this clinic can use."
                  action={
                  <span
                    className={cn(
                      "shrink-0 rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider",
                      clinic?.plan === "pro"
                        ? "border-primary/30 bg-primary/10 text-primary"
                        : "border-border bg-muted text-muted-foreground",
                    )}
                  >
                    {clinic?.plan || "Starter"}
                  </span>
                  }
                >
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
                  <div className="flex items-center justify-between rounded-xl border border-border/70 bg-muted/15 px-3 py-2.5">
                    <dt className="font-medium text-muted-foreground">Doctor seats</dt>
                    <dd
                      className={cn(
                        "font-mono font-semibold",
                        clinic?.isDowngradedExceeded ? "text-destructive" : "text-foreground",
                      )}
                    >
                      {clinic?.activeDoctorCount ?? 1} / {clinic?.maxDoctors ?? 1}
                    </dd>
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
                      {clinic?.allowDeskCard ? "Cash, UPI, Card" : clinic?.allowDeskUpi ? "Cash, UPI" : "Cash only"}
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
                  className="action mt-4 w-full text-xs font-semibold"
                >
                  Compare plans
                  <ChevronRight className="ml-auto size-3.5 text-muted-foreground" />
                </Button>
              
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
          canPayOnline={clinic?.onlinePaymentAvailable === true}
          onClose={() => setComparingPlans(false)}
        />
      </Modal>
    </Page>
  );
}


function planCards(messages: { starter: number; pro: number; enterprise: number }): Array<{
  id: "starter" | "pro" | "enterprise";
  title: string;
  blurb: string;
  popular?: boolean;
  accent: "muted" | "primary" | "purple";
  features: string[];
}> {
  const desk = {
    starter: "Desk billing: cash only",
    pro: "Desk billing: cash + UPI + card",
    enterprise: "Desk billing: cash + UPI + card",
  };
  return [
    {
      id: "starter",
      title: "Starter",
      blurb: "One doctor, one desk line",
      accent: "muted",
      features: [
        "1 doctor seat",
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
        "Up to 5 doctor seats",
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
      blurb: "Card desk, 50 seats & priority support",
      accent: "purple",
      features: [
        "Up to 50 doctor seats",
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
  onClose: () => void;
}) {
  const current = (plan || "starter") as "starter" | "pro" | "enterprise";
  const prices = planPrices ?? defaultPlanPrices();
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
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {planCards(planMessages ?? { starter: 1000, pro: 5000, enterprise: 25000 }).map((card) => {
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
                      "shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide",
                      card.accent === "purple"
                        ? "bg-purple-600 text-white"
                        : "bg-primary text-primary-foreground",
                    )}
                  >
                    {trialing ? "Trial" : "Current"}
                  </span>
                ) : card.popular ? (
                  <span className="shrink-0 rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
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
        <Button type="button" className="action shrink-0" onClick={onClose}>
          Done
        </Button>
      </div>
    </div>
  );
}
