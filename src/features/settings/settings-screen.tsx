"use client";

import { changePassword, requestPlanChange, sessionQuery } from "@/api/auth/auth.api";
import { defaultPlanPrices, formatPlanPrice } from "@/lib/desk-payment";
import { ApiError, setToken } from "@/api/client";
import { createPlanPaymentLink, updateSettings, uploadClinicLogo } from "@/api/settings/settings.api";
import { AutomationCard } from "./automation-card";
import { ErrorText, Page, Panel } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  BellRing,
  Building,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Copy,
  Crown,
  ExternalLink,
  FileText,
  Globe,
  Image as ImageIcon,
  Info,
  KeyRound,
  Loader2,
  MapPin,
  CreditCard,
  Inbox,
  LifeBuoy,
  MessageCircle,
  Phone,
  Printer,
  QrCode,
  Save,
  Shield,
  Smartphone,
  Sparkles,
  Star,
  Trash2,
  Upload,
  Zap,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

function parsePhoneInput(raw: string, country: "IN" | "US" = "IN") {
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
  if (country === "US") {
    if (digits.length === 10) {
      return {
        formatted: `+1 (${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`,
        rawDigits: `1${digits}`,
        isValid: true,
        message: `Valid US phone: +1 (${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`,
      };
    }
    if (digits.length === 11 && digits.startsWith("1")) {
      const local = digits.slice(1);
      return {
        formatted: `+1 (${local.slice(0, 3)}) ${local.slice(3, 6)}-${local.slice(6)}`,
        rawDigits: digits,
        isValid: true,
        message: `Valid US phone: +1 (${local.slice(0, 3)}) ${local.slice(3, 6)}-${local.slice(6)}`,
      };
    }
    return {
      formatted: trimmed,
      rawDigits: digits,
      isValid: false,
      message: `Entered ${digits.length} digits. US phone must have 10 digits (e.g. 555-234-5678)`,
    };
  }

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

export function SettingsScreen() {
  const session = useQuery(sessionQuery);
  const clinic = session.data?.clinic;
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [ahead, setAhead] = useState(2);
  const [whatsappDisplayPhone, setWhatsappDisplayPhone] = useState("");
  const [whatsappPhoneNumberId, setWhatsappPhoneNumberId] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [bannerUrl, setBannerUrl] = useState("");
  const [googleReviewUrl, setGoogleReviewUrl] = useState("");
  const [deskUpiVpa, setDeskUpiVpa] = useState("");
  const [country, setCountry] = useState<"IN" | "US">("IN");
  const [currency, setCurrency] = useState<"INR" | "USD">("INR");
  const [currencySymbol, setCurrencySymbol] = useState("₹");
  const [dateFormat, setDateFormat] = useState<"DD/MM/YYYY" | "MM/DD/YYYY">("DD/MM/YYYY");
  const [timezone, setTimezone] = useState("Asia/Kolkata");
  const [phoneCountryCode, setPhoneCountryCode] = useState("+91");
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

  useEffect(() => {
    if (!clinic || filled) return;
    setName(clinic.name);
    setAddress(clinic.address ?? "");
    setPhone(clinic.phone ?? "");
    setAhead(clinic.turnAlertAhead);
    setWhatsappDisplayPhone(clinic.whatsappDisplayPhone ?? "");
    setWhatsappPhoneNumberId(clinic.whatsappPhoneNumberId ?? "");
    setGoogleReviewUrl(clinic.googleReviewUrl ?? "");
    setDeskUpiVpa(clinic.deskUpiVpa ?? "");
    setLogoUrl(clinic.logoUrl ?? "");
    setBannerUrl(clinic.bannerUrl ?? "");
    setCountry(clinic.country || "IN");
    setCurrency(clinic.currency || "INR");
    setCurrencySymbol(clinic.currencySymbol || (clinic.currency === "USD" ? "$" : "₹"));
    setDateFormat(clinic.dateFormat || "DD/MM/YYYY");
    setTimezone(clinic.timezone || "Asia/Kolkata");
    setPhoneCountryCode(clinic.phoneCountryCode || (clinic.country === "US" ? "+1" : "+91"));
    setFilled(true);
  }, [clinic, filled]);

  const phoneInfo = useMemo(() => parsePhoneInput(phone, country), [phone, country]);

  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: () =>
      updateSettings({
        name,
        address: address || null,
        phone: phone || null,
        turnAlertAhead: ahead,
        whatsappDisplayPhone: clinic?.allowDedicatedWhatsApp ? whatsappDisplayPhone || null : null,
        whatsappPhoneNumberId: clinic?.allowDedicatedWhatsApp ? whatsappPhoneNumberId || null : null,
        googleReviewUrl: clinic?.allowGoogleReview ? googleReviewUrl || null : null,
        deskUpiVpa: clinic?.allowDeskUpi ? deskUpiVpa || null : null,
        logoUrl: logoUrl || null,
        bannerUrl: bannerUrl || null,
        country,
        currency,
        currencySymbol,
        dateFormat,
        timezone,
        phoneCountryCode,
      }),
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

  function copyLink() {
    if (!clinic?.bookingLink) return;
    navigator.clipboard.writeText(clinic.bookingLink);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function handlePrintQr() {
    window.print();
  }

  const testWaUrl = phoneInfo.isValid
    ? `https://wa.me/${phoneInfo.rawDigits}?text=${encodeURIComponent(`Test message to ${name || "Clinic"}`)}`
    : null;

  const currentBookingUrl = clinic?.bookingLink
    ? clinic.bookingLink
    : phoneInfo.isValid && clinic?.slug
    ? `https://wa.me/${phoneInfo.rawDigits}?text=${encodeURIComponent(`BOOK ${clinic.slug}`)}`
    : null;

  const qrCodeApiUrl = currentBookingUrl
    ? `https://api.qrserver.com/v1/create-qr-code/?size=240x240&margin=8&data=${encodeURIComponent(currentBookingUrl)}`
    : null;

  return (
    <Page>
      <h1 className="sr-only">Clinic settings</h1>
      {!filled ? (
        <div className="grid w-full min-w-0 max-w-6xl grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
          <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4 sm:p-5">
            <Skeleton className="h-6 w-40" />
            <Skeleton className="h-11 w-full" />
            <Skeleton className="h-11 w-full" />
            <Skeleton className="h-11 w-full" />
            <Skeleton className="h-36 w-full rounded-2xl" />
            <Skeleton className="h-24 w-full rounded-2xl" />
            <Skeleton className="h-11 w-32 self-end" />
          </div>
          <div className="flex flex-col gap-4">
            <Skeleton className="h-56 w-full rounded-3xl" />
            <Skeleton className="h-48 w-full rounded-3xl" />
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] w-full min-w-0 max-w-6xl items-start">
          {/* Main Profile Form */}
          <form
            className="flex flex-col gap-5 rounded-xl border border-border bg-card p-4 sm:p-5"
            onSubmit={(event) => {
              event.preventDefault();
              setSaved(false);
              save.mutate();
            }}
          >
            <div>
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div>
                  <h3 className="text-base font-semibold text-foreground">Clinic profile</h3>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Public clinic name, logo, address, and official WhatsApp number.
                  </p>
                </div>
              </div>
            </div>

            {/* Clinic logo upload */}
            <div className="rounded-2xl border border-primary/20 bg-primary/5 p-4 sm:p-5 flex flex-col sm:flex-row items-center gap-4 sm:gap-6">
              <div className="relative shrink-0">
                {logoUrl ? (
                  <img
                    src={logoUrl}
                    alt={name || "Clinic Logo"}
                    className="size-20 rounded-2xl object-contain border-2 border-primary/30 bg-white dark:bg-slate-900 p-1 shadow-md"
                  />
                ) : (
                  <div className="grid size-20 place-items-center rounded-2xl border-2 border-dashed border-primary/30 bg-background/80 text-muted-foreground">
                    <ImageIcon className="size-8 text-primary/60" />
                  </div>
                )}
                {uploadingLogo && (
                  <div className="absolute inset-0 flex items-center justify-center rounded-2xl bg-black/50 text-white backdrop-blur-2xs">
                    <Loader2 className="size-6 animate-spin" />
                  </div>
                )}
              </div>

              <div className="flex-1 text-center sm:text-left space-y-1.5">
                <div className="flex items-center justify-center sm:justify-start gap-2">
                  <h4 className="text-sm font-bold text-foreground">Clinic Logo &amp; Reception Image</h4>
                </div>
                <p className="text-xs text-muted-foreground">
                  Shown on the waiting-room TV, patient queue pass, and desk header.
                </p>

                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1.5">
                  <label className="relative inline-flex items-center gap-1.5 cursor-pointer rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold px-3 py-1.5 shadow-xs transition-colors">
                    <Upload className="size-3.5" />
                    <span>{logoUrl ? "Change Logo" : "Upload Logo"}</span>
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

                  {logoUrl && (
                    <button
                      type="button"
                      onClick={() => setLogoUrl("")}
                      className="inline-flex items-center gap-1 rounded-xl border border-destructive/30 bg-destructive/10 hover:bg-destructive/20 text-destructive text-xs font-semibold px-2.5 py-1.5 transition-colors cursor-pointer"
                    >
                      <Trash2 className="size-3.5" />
                      <span>Remove</span>
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-4">
              <label className="label">
                Clinic Name *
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

              <label className="label">
                Clinic Physical Address
                <div className="relative">
                  <MapPin className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
                  <input
                    className="field pl-10"
                    placeholder="e.g. 102 Apollo Enclave, Navrangpura"
                    value={address}
                    onChange={(event) => setAddress(event.target.value)}
                  />
                </div>
              </label>

              {/* REGION, CURRENCY & TIMEZONE CARD */}
              <div className="rounded-2xl border-2 border-primary/20 bg-primary/5 p-4 sm:p-5 flex flex-col gap-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <div className="grid size-8 place-items-center rounded-xl bg-primary text-primary-foreground shadow-xs">
                      <Globe className="size-4" />
                    </div>
                    <div>
                      <span className="text-sm font-bold text-foreground flex items-center gap-1.5">
                        Country, Currency & Timezone
                      </span>
                      <p className="text-[11px] text-muted-foreground">
                        Configure clinic market region, date format, and timezone
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full border border-primary/30 bg-primary/10 px-2.5 py-0.5 text-[10px] font-bold text-primary">
                    {country === "US" ? "🇺🇸 USA Market" : "🇮🇳 India Market"}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {/* Country Selector */}
                  <div>
                    <span className="label mb-1.5 block">Market Country *</span>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setCountry("IN");
                          setCurrency("INR");
                          setCurrencySymbol("₹");
                          setDateFormat("DD/MM/YYYY");
                          setPhoneCountryCode("+91");
                          setTimezone("Asia/Kolkata");
                        }}
                        className={cn(
                          "flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-bold transition-all cursor-pointer",
                          country === "IN"
                            ? "border-primary bg-primary/15 text-primary ring-2 ring-primary/20 shadow-xs"
                            : "border-border/80 bg-card/60 text-muted-foreground hover:bg-card hover:text-foreground"
                        )}
                      >
                        <span className="text-base">🇮🇳</span>
                        <span>India (INR ₹)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCountry("US");
                          setCurrency("USD");
                          setCurrencySymbol("$");
                          setDateFormat("MM/DD/YYYY");
                          setPhoneCountryCode("+1");
                          if (timezone === "Asia/Kolkata") setTimezone("America/New_York");
                        }}
                        className={cn(
                          "flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-bold transition-all cursor-pointer",
                          country === "US"
                            ? "border-primary bg-primary/15 text-primary ring-2 ring-primary/20 shadow-xs"
                            : "border-border/80 bg-card/60 text-muted-foreground hover:bg-card hover:text-foreground"
                        )}
                      >
                        <span className="text-base">🇺🇸</span>
                        <span>USA (USD $)</span>
                      </button>
                    </div>
                  </div>

                  {/* Timezone Selector */}
                  <div>
                    <label className="label">
                      <span className="flex items-center gap-1">
                        <Clock className="size-3.5 text-primary" />
                        Clinic Timezone *
                      </span>
                      <select
                        value={timezone}
                        onChange={(e) => setTimezone(e.target.value)}
                        className="field text-xs font-medium cursor-pointer"
                      >
                        {country === "US" ? (
                          <>
                            <option value="America/New_York">Eastern Time (ET) — New York / Miami</option>
                            <option value="America/Chicago">Central Time (CT) — Chicago / Dallas</option>
                            <option value="America/Denver">Mountain Time (MT) — Denver / Salt Lake</option>
                            <option value="America/Phoenix">Mountain Time (No DST) — Phoenix / Arizona</option>
                            <option value="America/Los_Angeles">Pacific Time (PT) — Los Angeles / Seattle</option>
                          </>
                        ) : (
                          <>
                            <option value="Asia/Kolkata">India Standard Time (IST) — Asia/Kolkata (UTC+5:30)</option>
                          </>
                        )}
                      </select>
                    </label>
                  </div>

                  {/* Currency & Symbol */}
                  <div>
                    <label className="label">
                      Currency Code & Symbol
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          className="field text-xs font-mono font-bold bg-muted/40"
                          value={currency}
                          disabled
                        />
                        <input
                          className="field text-xs font-mono font-bold text-center bg-muted/40"
                          aria-label="Currency symbol" value={currencySymbol}
                          disabled
                        />
                      </div>
                    </label>
                  </div>

                  {/* Date Format */}
                  <div>
                    <label className="label">
                      Date Display Format *
                      <select
                        value={dateFormat}
                        onChange={(e) => setDateFormat(e.target.value as "DD/MM/YYYY" | "MM/DD/YYYY")}
                        className="field text-xs font-medium cursor-pointer"
                      >
                        <option value="DD/MM/YYYY">DD/MM/YYYY (e.g. 22/10/2026 — India Standard)</option>
                        <option value="MM/DD/YYYY">MM/DD/YYYY (e.g. 10/22/2026 — US Standard)</option>
                      </select>
                    </label>
                  </div>
                </div>
              </div>

              {/* DEDICATED 1-NUMBER OFFICIAL CLINIC WHATSAPP SECTION */}
              <div className="rounded-2xl border-2 border-emerald-500/25 bg-emerald-500/5 p-4 sm:p-5 flex flex-col gap-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <div className="grid size-8 place-items-center rounded-xl bg-emerald-600 text-white shadow-xs">
                      <MessageCircle className="size-4" />
                    </div>
                    <div>
                      <span className="text-sm font-bold text-foreground flex items-center gap-1.5">
                        Official Clinic WhatsApp Number
                      </span>
                      <p className="text-[11px] text-muted-foreground">
                        Single official number for all incoming bookings, tokens & queue alerts
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                    1 Number Setup
                  </span>
                </div>

                <div className="flex flex-col gap-2">
                  <div className="flex items-stretch gap-2">
                    <div className="flex items-center gap-1.5 rounded-xl border border-border/80 bg-background/80 px-3 py-2 text-xs font-semibold text-foreground select-none">
                      <span className="text-base">{country === "US" ? "🇺🇸" : "🇮🇳"}</span>
                      <span>{phoneCountryCode}</span>
                    </div>

                    <div className="relative flex-1">
                      <Phone className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
                      <input
                        className={cn(
                          "field pl-10 pr-4 font-mono font-medium",
                          phoneInfo.isValid
                            ? "border-emerald-500/50 focus:border-emerald-500"
                            : phone.length > 0
                            ? "border-amber-500/50 focus:border-amber-500"
                            : ""
                        )}
                        placeholder="e.g. 9876543210 or +919876543210"
                        aria-label="Official clinic WhatsApp number" value={phone}
                        onChange={(event) => setPhone(event.target.value)}
                      />
                    </div>

                    {testWaUrl ? (
                      <a
                        href={testWaUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors shrink-0"
                        title="Open WhatsApp on this number"
                      >
                        <ExternalLink className="size-3.5" />
                        <span className="hidden sm:inline">Test WhatsApp</span>
                      </a>
                    ) : null}
                  </div>

                  {/* Live Validation Pill */}
                  <div className="flex items-center justify-between text-xs px-1">
                    <span
                      className={cn(
                        "flex items-center gap-1.5 font-medium text-[11px]",
                        phoneInfo.isValid
                          ? "text-emerald-600 dark:text-emerald-400 font-semibold"
                          : phone.length > 0
                          ? "text-amber-600 dark:text-amber-400"
                          : "text-muted-foreground"
                      )}
                    >
                      {phoneInfo.isValid ? (
                        <>
                          <CheckCircle2 className="size-3.5" />
                          <span>{phoneInfo.message}</span>
                        </>
                      ) : phone.length > 0 ? (
                        <>
                          <AlertCircle className="size-3.5" />
                          <span>{phoneInfo.message}</span>
                        </>
                      ) : (
                        <>
                          <Info className="size-3.5" />
                          <span>Enter 10-digit mobile number for reception WhatsApp desk</span>
                        </>
                      )}
                    </span>

                    {phoneInfo.isValid ? (
                      <span className="text-[10px] text-muted-foreground font-mono">
                        E.164: +{phoneInfo.rawDigits}
                      </span>
                    ) : null}
                  </div>
                </div>

                {/* WhatsApp Channel Mode Card */}
                {clinic?.allowDedicatedWhatsApp ? (
                  <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 flex flex-col gap-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Sparkles className="size-4 text-emerald-600 dark:text-emerald-400" />
                        <span className="text-xs font-bold text-foreground">
                          Dedicated WhatsApp Business Line (Pro/Enterprise)
                        </span>
                      </div>
                      <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                        Zero Prefix Needed
                      </span>
                    </div>

                    <p className="text-[11px] text-muted-foreground">
                      Patients message your clinic's own WhatsApp number directly (e.g. "Hi") without typing any prefix.
                    </p>

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <label className="label text-[11px]">
                        Dedicated WhatsApp Number
                        <input
                          className="field text-xs font-mono"
                          placeholder="e.g. +91 98765 43210"
                          value={whatsappDisplayPhone}
                          onChange={(e) => setWhatsappDisplayPhone(e.target.value)}
                        />
                      </label>

                      <label className="label text-[11px]">
                        Meta Phone Number ID
                        <input
                          className="field text-xs font-mono"
                          placeholder="WhatsApp number from your provider"
                          value={whatsappPhoneNumberId}
                          onChange={(e) => setWhatsappPhoneNumberId(e.target.value)}
                        />
                      </label>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl border border-blue-500/20 bg-blue-500/5 p-3 text-[11px] text-muted-foreground flex flex-col gap-1.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 font-semibold text-foreground">
                        <Sparkles className="size-3.5 text-blue-600 dark:text-blue-400" />
                        <span>Shared Platform Channel (Starter Tier)</span>
                      </div>
                      <span className="rounded-full bg-blue-500/15 border border-blue-500/30 px-2 py-0.5 text-[10px] font-bold text-blue-700 dark:text-blue-300">
                        100% Free / Zero Setup
                      </span>
                    </div>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      Patients book by scanning the QR standee at your counter or sending <code className="font-mono text-foreground font-semibold">BOOK {clinic?.slug || "clinic"}</code> to the central desk line.
                    </p>
                    <p className="text-[10px] text-muted-foreground">
                      Want patients to message your clinic's own number directly? Ask support about upgrading your plan.
                    </p>
                  </div>
                )}
              </div>

              {/* Turn Alert Threshold Rule */}
              <div className="rounded-2xl border border-border/80 bg-muted/20 p-4">
                <div className="flex items-center gap-2">
                  <BellRing className="size-4 text-primary" />
                  <label className="label mb-0 text-foreground font-semibold">
                    Automated Turn Alert Trigger
                  </label>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  Sends WhatsApp notification to the patient when this many people are ahead of them in queue.
                </p>

                <div className="mt-3 flex items-center gap-2">
                  {[1, 2, 3, 4, 5].map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setAhead(val)}
                      className={cn(
                        "grid size-10 place-items-center rounded-xl border text-sm font-bold transition-all duration-150 tabular-nums",
                        ahead === val
                          ? "border-primary bg-primary text-primary-foreground shadow-xs"
                          : "border-border/80 bg-card hover:bg-muted text-foreground"
                      )}
                    >
                      {val}
                    </button>
                  ))}
                  <span className="text-xs text-muted-foreground ml-2 font-medium">
                    {ahead === 1 ? "1 patient ahead" : `${ahead} patients ahead`}
                  </span>
                </div>
              </div>

              {/* Desk UPI ID — powers walk-in / payment QR */}
              {clinic?.allowDeskUpi && country === "IN" ? (
                <div className="rounded-2xl border border-violet-500/25 bg-violet-500/5 p-4 sm:p-5 flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-bold text-foreground">Clinic UPI ID for desk QR</h4>
                      <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
                        Walk-in and payment screens build a live UPI QR from this ID + the fee amount.
                        Use the same VPA patients already pay to (GPay / PhonePe / Paytm).
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-violet-500/15 px-2.5 py-0.5 text-[10px] font-bold text-violet-700 dark:text-violet-300">
                      Pro+
                    </span>
                  </div>
                  <label className="text-xs font-semibold text-foreground">
                    UPI ID / VPA
                    <input
                      className="field mt-1.5 font-mono text-xs"
                      placeholder="yourclinic@oksbi"
                      value={deskUpiVpa}
                      onChange={(e) => setDeskUpiVpa(e.target.value)}
                      autoComplete="off"
                    />
                  </label>
                </div>
              ) : null}

              {/* Google review flywheel — Pro / Enterprise */}
              {clinic?.allowGoogleReview ? (
                <div className="rounded-2xl border border-amber-500/25 bg-amber-500/5 p-4 sm:p-5 flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Star className="size-4 text-amber-500 fill-amber-500" />
                      <h4 className="text-sm font-bold text-foreground">
                        5-Star Google Maps Reputation Engine
                      </h4>
                    </div>
                    <span className="rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                      Rating Shield Active
                    </span>
                  </div>

                  <p className="text-xs text-muted-foreground leading-relaxed">
                    30 minutes post-visit, patients receive a WhatsApp feedback survey (1 to 5 stars).
                    <strong className="text-foreground"> 4–5 star patients</strong> are directed to your public Google Maps
                    profile to leave 5-star reviews.
                    <strong className="text-foreground"> 1–3 star concerns</strong> are diverted privately to clinic
                    management so your public rating stays protected.
                  </p>

                  <div className="flex flex-col gap-1.5 mt-1">
                    <label className="text-xs font-semibold text-foreground">
                      Google Maps Business Review Link
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        className="field flex-1 font-mono text-xs"
                        placeholder="e.g. https://g.page/r/YOUR_CLINIC_ID/review"
                        aria-label="Google Maps review link"
                        value={googleReviewUrl}
                        onChange={(e) => setGoogleReviewUrl(e.target.value)}
                      />
                      {googleReviewUrl ? (
                        <a
                          href={googleReviewUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-800 dark:text-amber-300 text-xs font-semibold hover:bg-amber-500/25 transition-colors shrink-0"
                        >
                          <ExternalLink className="size-3.5" />
                          <span>Test Link</span>
                        </a>
                      ) : null}
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      Get this from Google Business Profile &rarr; Ask for reviews &rarr; Copy link.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl border border-border/80 bg-muted/20 p-4 sm:p-5 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Star className="size-4 text-muted-foreground" />
                      <h4 className="text-sm font-bold text-foreground">Google review prompts</h4>
                    </div>
                    <span className="rounded-full bg-muted px-2.5 py-0.5 text-[10px] font-bold text-muted-foreground">
                      Pro / Enterprise
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    Post-consult review prompts and a Google Maps review link unlock on Pro and Enterprise. Starter keeps
                    tokens and turn alerts only.
                  </p>
                </div>
              )}
            </div>

            {error ? <ErrorText>{error}</ErrorText> : null}

            <div className="flex items-center justify-between border-t border-border/60 pt-4">
              <div>
                {saved ? (
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                    <Check className="size-4" />
                    Clinic settings & WhatsApp number saved!
                  </span>
                ) : null}
              </div>

              <Button
                className="action font-semibold bg-primary hover:bg-primary/90 text-primary-foreground shadow-sm flex items-center gap-2"
                type="submit"
                disabled={save.isPending}
              >
                {save.isPending ? (
                  <span className="flex items-center gap-2">
                    <span className="size-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                    Saving…
                  </span>
                ) : (
                  <>
                    <Save className="size-4" />
                    <span>Save Clinic Settings</span>
                  </>
                )}
              </Button>
            </div>
          </form>

          {/* Right Column: Printable Counter Stand & Subscription Details */}
          <div className="flex flex-col gap-5">
            <AutomationCard />

            {/* Reception Counter QR Card (Printable Acrylic Stand Preview) */}
            <Panel className="flex flex-col gap-4 rounded-3xl border-2 border-emerald-500/20 bg-linear-to-br from-card via-card to-emerald-500/5 p-5 sm:p-6 shadow-sm card-interactive">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-xs font-bold tracking-wider uppercase text-emerald-600 dark:text-emerald-400">
                  <QrCode className="size-4" />
                  Reception Counter QR Stand
                </span>
                <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                  Ready to Print
                </span>
              </div>

              <p className="text-xs text-muted-foreground leading-relaxed">
                Display this QR stand at your clinic entrance or reception counter. Patients scan with their phone camera to instantly receive a digital token on WhatsApp.
              </p>

              {/* Visual Counter Acrylic Stand Preview */}
              <div className="flex flex-col items-center justify-center rounded-2xl border border-border/80 bg-background/95 p-5 text-center shadow-xs">
                <div className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                  <Building className="size-3.5 text-primary" />
                  <span>{name || clinic?.name || "Clinic Reception"}</span>
                </div>
                <p className="text-[10px] text-muted-foreground mt-0.5">
                  Scan to Book Token & Get Turn Alerts
                </p>

                {/* QR Code Graphic */}
                <div className="mt-3.5 relative grid size-44 place-items-center rounded-2xl border-2 border-emerald-500/30 bg-white p-2.5 shadow-xs">
                  {qrCodeApiUrl && !qrImgError ? (
                    <img
                      src={qrCodeApiUrl}
                      alt="Clinic WhatsApp Booking QR"
                      className="size-full object-contain"
                      onError={() => setQrImgError(true)}
                    />
                  ) : (
                    <div className="flex flex-col items-center justify-center gap-2 text-center p-2 text-slate-800">
                      <QrCode className="size-16 text-emerald-600" />
                      <span className="text-[10px] font-mono font-bold">
                        BOOK {clinic?.slug || "clinic"}
                      </span>
                    </div>
                  )}
                </div>

                <div className="mt-3 flex items-center gap-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 px-3 py-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                  <Smartphone className="size-3" />
                  <span>
                    WhatsApp:{" "}
                    {clinic?.whatsappChannelType === "dedicated" && clinic?.whatsappDisplayPhone
                      ? clinic.whatsappDisplayPhone
                      : phoneInfo.isValid
                      ? phoneInfo.formatted
                      : clinic?.phone || "Not Set"}
                  </span>
                </div>

                <p className="mt-2 text-[10px] font-medium text-muted-foreground">
                  {clinic?.whatsappChannelType === "dedicated" ? (
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                      🟢 Dedicated Clinic Line (Direct conversation, no prefix required)
                    </span>
                  ) : (
                    <span className="font-mono">Prefilled text: BOOK {clinic?.slug}</span>
                  )}
                </p>
              </div>

              {/* Booking URL Details */}
              <div className="rounded-xl border border-border/70 bg-card p-3">
                <p className="text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
                  Patient Direct WhatsApp Link
                </p>
                <p className="mt-1 font-mono text-xs font-medium text-foreground break-all select-all">
                  {currentBookingUrl || "https://wa.me/?text=BOOK%20clinic"}
                </p>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  className="action flex-1 font-semibold flex items-center justify-center gap-1.5 text-xs"
                  type="button"
                  variant="outline"
                  onClick={copyLink}
                  disabled={!currentBookingUrl}
                >
                  {copied ? (
                    <>
                      <Check className="size-3.5 text-emerald-500" />
                      <span>Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="size-3.5" />
                      <span>Copy Link</span>
                    </>
                  )}
                </Button>

                {currentBookingUrl ? (
                  <a
                    href={currentBookingUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3 py-2 text-xs font-semibold text-white transition-colors"
                    title="Preview the booking flow in WhatsApp"
                  >
                    <ExternalLink className="size-3.5" />
                    <span>Preview booking</span>
                  </a>
                ) : null}

                <Button
                  type="button"
                  variant="outline"
                  onClick={handlePrintQr}
                  className="action font-semibold flex items-center gap-1.5 text-xs border-border/80"
                  title="Print this counter stand for your desk"
                >
                  <Printer className="size-3.5" />
                  <span>Print Stand</span>
                </Button>
              </div>
            </Panel>

            <Panel className="flex flex-col gap-4 rounded-3xl border-border/80 bg-card p-5 sm:p-6 card-interactive">
              <div className="flex items-center gap-2 text-xs font-bold tracking-wider uppercase text-foreground">
                <KeyRound className="size-4 text-primary" />
                Sign-in password
              </div>
              <p className="text-xs text-muted-foreground">
                Changing your password signs out every other device using this account.
              </p>
              <form
                className="flex flex-col gap-3"
                onSubmit={(event) => {
                  event.preventDefault();
                  passwordChange.mutate();
                }}
              >
                <label className="flex flex-col gap-1 text-xs font-semibold">
                  Current password
                  <input
                    type="password"
                    autoComplete="current-password"
                    value={currentPassword}
                    onChange={(event) => setCurrentPassword(event.target.value)}
                    className="h-9 rounded-xl border border-border/80 bg-background px-3 text-sm font-normal"
                    required
                  />
                </label>
                <label className="flex flex-col gap-1 text-xs font-semibold">
                  New password
                  <input
                    type="password"
                    autoComplete="new-password"
                    minLength={8}
                    value={nextPassword}
                    onChange={(event) => setNextPassword(event.target.value)}
                    className="h-9 rounded-xl border border-border/80 bg-background px-3 text-sm font-normal"
                    required
                  />
                </label>
                <label className="flex flex-col gap-1 text-xs font-semibold">
                  Confirm new password
                  <input
                    type="password"
                    autoComplete="new-password"
                    minLength={8}
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    className="h-9 rounded-xl border border-border/80 bg-background px-3 text-sm font-normal"
                    required
                  />
                </label>
                {passwordChange.error ? (
                  <ErrorText>
                    {passwordChange.error instanceof ApiError ? passwordChange.error.message : "Could not change password"}
                  </ErrorText>
                ) : null}
                {passwordSaved ? <p className="text-xs font-semibold text-emerald-600">Password updated.</p> : null}
                <Button type="submit" className="action self-start text-xs font-semibold" disabled={passwordChange.isPending}>
                  {passwordChange.isPending ? "Updating…" : "Update password"}
                </Button>
              </form>
            </Panel>

            {/* Practice Subscription Plan & High-Value Capabilities Card */}
            <Panel className="flex flex-col gap-4 rounded-3xl border-border/80 bg-card p-5 sm:p-6 card-interactive">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-xs font-bold tracking-wider uppercase text-foreground">
                  {clinic?.plan === "enterprise" ? (
                    <Crown className="size-4 text-purple-600 dark:text-purple-400" />
                  ) : clinic?.plan === "pro" ? (
                    <Zap className="size-4 text-primary" />
                  ) : (
                    <Shield className="size-4 text-muted-foreground" />
                  )}
                  Practice Plan Capabilities
                </span>
                <span
                  className={cn(
                    "rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider",
                    clinic?.plan === "enterprise"
                      ? "border-purple-500/30 bg-purple-500/10 text-purple-700 dark:text-purple-300"
                      : clinic?.plan === "pro"
                      ? "border-primary/30 bg-primary/10 text-primary"
                      : "border-border bg-muted text-muted-foreground"
                  )}
                >
                  {clinic?.plan || "Starter"} Tier
                </span>
              </div>

              <div className="rounded-2xl border border-border/70 bg-muted/20 p-3.5 flex flex-col gap-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-foreground">Operational Status</span>
                  <span className={cn(
                    "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider border",
                    clinic?.status === "active" ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" :
                    clinic?.status === "inactive" ? "border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400" :
                    "border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400"
                  )}>
                    <span className={cn("size-1.5 rounded-full", clinic?.status === "active" ? "bg-emerald-500" : clinic?.status === "inactive" ? "bg-amber-500" : "bg-rose-500")} />
                    {clinic?.status || "active"}
                  </span>
                </div>
                {clinic?.statusReason && (
                  <p className="text-[11px] text-muted-foreground border-l-2 border-primary/40 pl-2 py-0.5">
                    Note: {clinic.statusReason}
                  </p>
                )}
                <div className="flex items-center justify-between text-xs border-t border-border/50 pt-2">
                  <span className="font-semibold text-foreground">Doctor Practice Limit</span>
                  <span className={cn("font-mono font-bold text-xs", clinic?.isDowngradedExceeded ? "text-rose-600 dark:text-rose-400" : "text-primary")}>
                    {clinic?.activeDoctorCount ?? 1} / {clinic?.maxDoctors ?? 1} Active Seats
                  </span>
                </div>
                {clinic?.isDowngradedExceeded && (
                  <div className="rounded-lg bg-amber-500/15 border border-amber-500/30 p-2 text-[10px] text-amber-900 dark:text-amber-100 font-medium">
                    ⚠️ Plan limit exceeded: Please deactivate {(clinic?.activeDoctorCount ?? 0) - (clinic?.maxDoctors ?? 1)} doctor(s) or upgrade to restore compliance.
                  </div>
                )}
                <div className="flex items-center justify-between text-xs border-t border-border/50 pt-2">
                  <span className="font-semibold text-foreground">WhatsApp Routing</span>
                  <span className="font-mono text-muted-foreground text-[11px]">
                    {clinic?.whatsappChannelType === "dedicated" ? "Dedicated Line" : "Shared Reception Line"}
                  </span>
                </div>
              </div>

              {/* High-Value Feature Entitlements Checklist */}
              <div className="flex flex-col gap-1.5 text-[11px] border-t border-border/60 pt-3">
                <p className="text-[10px] font-bold tracking-wider text-muted-foreground uppercase mb-1">
                  Active Features on Your Tier
                </p>

                <div className="flex items-center justify-between py-1 border-b border-border/40">
                  <span className="flex items-center gap-1.5 text-foreground font-medium">
                    <MessageCircle className="size-3.5 text-emerald-500" />
                    <span>Dedicated WhatsApp line</span>
                  </span>
                  <span className={clinic?.allowDedicatedWhatsApp ? "text-emerald-600 font-bold" : "text-muted-foreground/60"}>
                    {clinic?.allowDedicatedWhatsApp ? "✓ Active" : "Pro / Enterprise"}
                  </span>
                </div>

                <div className="flex items-center justify-between py-1 border-b border-border/40">
                  <span className="flex items-center gap-1.5 text-foreground font-medium">
                    <Zap className="size-3.5 text-emerald-500" />
                    <span>Waiting-room TV display</span>
                  </span>
                  <span className={clinic?.allowTvDisplay ? "text-emerald-600 font-bold" : "text-muted-foreground/60"}>
                    {clinic?.allowTvDisplay ? "✓ Active" : "Pro / Enterprise"}
                  </span>
                </div>

                <div className="flex items-center justify-between py-1 border-b border-border/40">
                  <span className="flex items-center gap-1.5 text-foreground font-medium">
                    <MessageCircle className="size-3.5 text-emerald-500" />
                    <span>WhatsApp message log</span>
                  </span>
                  <span className={clinic?.allowDedicatedWhatsApp ? "text-emerald-600 font-bold" : "text-muted-foreground/60"}>
                    {clinic?.allowDedicatedWhatsApp ? "✓ Active" : "Pro / Enterprise"}
                  </span>
                </div>

                <div className="flex items-center justify-between py-1 border-b border-border/40">
                  <span className="flex items-center gap-1.5 text-foreground font-medium">
                    <Star className="size-3.5 text-emerald-500" />
                    <span>Google review link</span>
                  </span>
                  <span className={clinic?.allowGoogleReview ? "text-emerald-600 font-bold" : "text-muted-foreground/60"}>
                    {clinic?.allowGoogleReview ? "✓ Active" : "Pro / Enterprise"}
                  </span>
                </div>

                <div className="flex items-center justify-between py-1 border-b border-border/40">
                  <span className="flex items-center gap-1.5 text-foreground font-medium">
                    <Inbox className="size-3.5 text-emerald-500" />
                    <span>Staff inbox & alerts</span>
                  </span>
                  <span className={clinic?.allowStaffInbox ? "text-emerald-600 font-bold" : "text-muted-foreground/60"}>
                    {clinic?.allowStaffInbox ? "✓ Active" : "Pro / Enterprise"}
                  </span>
                </div>

                <div className="flex items-center justify-between py-1 border-b border-border/40">
                  <span className="flex items-center gap-1.5 text-foreground font-medium">
                    <CreditCard className="size-3.5 text-emerald-500" />
                    <span>Desk UPI / Zelle records</span>
                  </span>
                  <span className={clinic?.allowDeskUpi ? "text-emerald-600 font-bold" : "text-muted-foreground/60"}>
                    {clinic?.allowDeskUpi ? "✓ Active" : "Pro / Enterprise"}
                  </span>
                </div>

                <div className="flex items-center justify-between py-1 border-b border-border/40">
                  <span className="flex items-center gap-1.5 text-foreground font-medium">
                    <CreditCard className="size-3.5 text-emerald-500" />
                    <span>Desk card collection</span>
                  </span>
                  <span className={clinic?.allowDeskCard ? "text-emerald-600 font-bold" : "text-muted-foreground/60"}>
                    {clinic?.allowDeskCard ? "✓ Active" : "Pro"}
                  </span>
                </div>

                <div className="flex items-center justify-between py-1 border-b border-border/40">
                  <span className="flex items-center gap-1.5 text-foreground font-medium">
                    <LifeBuoy className="size-3.5 text-emerald-500" />
                    <span>Priority support tickets</span>
                  </span>
                  <span className={clinic?.allowPrioritySupport ? "text-emerald-600 font-bold" : "text-muted-foreground/60"}>
                    {clinic?.allowPrioritySupport ? "✓ Active" : "Enterprise"}
                  </span>
                </div>

                <div className="flex items-center justify-between py-1">
                  <span className="flex items-center gap-1.5 text-foreground font-medium">
                    <FileText className="size-3.5 text-emerald-500" />
                    <span>Digital Rx (clinic records)</span>
                  </span>
                  <span className={clinic?.allowDigitalRx !== false ? "text-emerald-600 font-bold" : "text-muted-foreground/60"}>
                    {clinic?.allowDigitalRx !== false ? "✓ Active" : "Not on this plan"}
                  </span>
                </div>
              </div>

              {/* Compare Button */}
              <Button
                type="button"
                variant="outline"
                onClick={() => setComparingPlans(true)}
                className="action w-full text-xs font-semibold flex items-center justify-center gap-1.5 border-border/80 hover:bg-muted"
              >
                <Sparkles className="size-3.5 text-primary" />
                <span>Compare All 3 Plans & Features</span>
                <ChevronRight className="size-3.5 text-muted-foreground ml-auto" />
              </Button>
            </Panel>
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
          currencySymbol={clinic?.currencySymbol || "₹"}
          subscriptionStatus={clinic?.subscriptionStatus}
          planPrices={clinic?.planPrices}
          canPayOnline={clinic?.onlinePaymentAvailable === true}
          onClose={() => setComparingPlans(false)}
        />
      </Modal>
    </Page>
  );
}

function planCards(country: "IN" | "US"): Array<{
  id: "starter" | "pro" | "enterprise";
  title: string;
  blurb: string;
  popular?: boolean;
  accent: "muted" | "primary" | "purple";
  features: string[];
}> {
  const desk =
    country === "US"
      ? {
          starter: "Desk billing: cash only",
          pro: "Desk billing: cash + Zelle + card",
          enterprise: "Desk billing: cash + Zelle + card + insurance",
        }
      : {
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
  country,
  currencySymbol,
  subscriptionStatus,
  planPrices,
  canPayOnline,
  onClose,
}: {
  canPayOnline: boolean;
  plan?: string;
  requested?: string;
  country: "IN" | "US";
  currencySymbol: string;
  subscriptionStatus?: string;
  planPrices?: { starter: number; pro: number; enterprise: number };
  onClose: () => void;
}) {
  const current = (plan || "starter") as "starter" | "pro" | "enterprise";
  const prices = planPrices ?? defaultPlanPrices(country);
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
        {planCards(country).map((card) => {
          const active = current === card.id;
          const price = formatPlanPrice(prices[card.id], currencySymbol, country);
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
