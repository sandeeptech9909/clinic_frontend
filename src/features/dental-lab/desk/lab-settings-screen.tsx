"use client";

import { changePassword, sessionQuery } from "@/api/auth/auth.api";
import { ApiError } from "@/api/client";
import { createPlanPaymentLink, updateSettings } from "@/api/settings/settings.api";
import { Page } from "@/components/shell/page";
import { SettingsSection } from "@/components/shell/settings-section";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { LAB_ANNUAL, LAB_MONTHLY, labInr } from "@/features/dental-lab/lab-price";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, CalendarClock, Check, ChevronDown, KeyRound, Loader2, MessageCircle, Palette, Save, Zap, type LucideIcon } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { InvoiceDesignSection } from "./lab-invoice-design";
import { labProfileQuery, saveLabAutomation, saveLabInvoiceStyle, type LabAutomation as Automation } from "@/api/dental-lab/dental-lab.api";

const GSTIN = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const errorText = (error: unknown, fallback: string) => (error instanceof ApiError ? error.message : fallback);

type Tab = "details" | "invoice" | "automation" | "whatsapp" | "plan" | "password";

const NAV: Array<{ group: string; items: Array<{ id: Tab; label: string; icon: LucideIcon }> }> = [
  {
    group: "Lab",
    items: [
      { id: "details", label: "Lab details", icon: Building2 },
      { id: "invoice", label: "Invoice design", icon: Palette },
      { id: "automation", label: "Automation", icon: Zap },
      { id: "whatsapp", label: "WhatsApp", icon: MessageCircle },
    ],
  },
  {
    group: "Account",
    items: [
      { id: "plan", label: "Plan & billing", icon: CalendarClock },
      { id: "password", label: "Password", icon: KeyRound },
    ],
  },
];
const TABS = NAV.flatMap((group) => group.items);
const tabFrom = (hash: string): Tab | null => (TABS.some((item) => item.id === hash) ? (hash as Tab) : null);

/**
 * A dental lab's settings, laid out like a clinic's: sections on the left, one section at a time on
 * the right with its own save bar. The section is kept in the URL hash (#invoice, #plan…).
 */
export function LabSettingsScreen() {
  const session = useQuery(sessionQuery);
  const clinic = session.data?.clinic;
  const [tab, setTab] = useState<Tab>("details");
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const read = () => {
      const next = tabFrom(window.location.hash.slice(1));
      if (next) setTab(next);
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  const select = (next: Tab) => {
    setTab(next);
    setOpen(false);
    window.history.replaceState(null, "", `#${next}`);
  };
  const current = TABS.find((item) => item.id === tab)!;

  const navButton = (item: (typeof TABS)[number]) => {
    const Icon = item.icon;
    const active = tab === item.id;
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => select(item.id)}
        className={cn(
          "relative inline-flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[13px] font-medium transition-colors",
          active ? "bg-primary/10 font-semibold text-primary" : "text-foreground/70 hover:bg-muted hover:text-foreground",
        )}
      >
        {active ? <span aria-hidden className="absolute inset-y-1 -left-2 w-[3px] rounded-r-full bg-primary" /> : null}
        <Icon className={cn("size-3.5 shrink-0", active ? "text-primary" : "text-muted-foreground")} />
        {item.label}
      </button>
    );
  };

  return (
    <Page className="flex h-full min-h-0 flex-1 flex-col gap-0 overflow-hidden p-0">
      <h1 className="sr-only">Settings</h1>
      {!clinic ? (
        <div className="grid h-full min-h-0 flex-1 grid-cols-1 gap-2 lg:grid-cols-[200px_minmax(0,1fr)]">
          <Skeleton className="hidden h-full rounded-lg lg:block" />
          <Skeleton className="h-64 w-full rounded-lg" />
        </div>
      ) : (
        <div className="flex h-full min-h-0 flex-1 flex-col gap-2 overflow-hidden lg:flex-row">
          <aside className="hidden h-full w-[200px] shrink-0 flex-col overflow-hidden rounded-lg border border-border bg-card shadow-card lg:flex">
            <nav aria-label="Settings sections" className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto p-2">
              {NAV.map((group) => (
                <div key={group.group} className="flex flex-col gap-px">
                  <p className="px-2.5 pb-1 text-[10.5px] font-semibold tracking-[0.08em] text-muted-foreground/75 uppercase">{group.group}</p>
                  {group.items.map(navButton)}
                </div>
              ))}
            </nav>
          </aside>

          <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
            <div className="shrink-0 pb-2 lg:hidden">
              <button
                type="button"
                onClick={() => setOpen((value) => !value)}
                aria-expanded={open}
                className="flex w-full items-center gap-2.5 rounded-lg border border-border bg-card px-3 py-2 text-left hover:bg-muted/40"
              >
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                  <current.icon className="size-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[11px] text-muted-foreground">Settings</span>
                  <span className="block truncate text-sm font-semibold">{current.label}</span>
                </span>
                <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-primary">
                  All <ChevronDown className="size-4" />
                </span>
              </button>
              {open ? <div className="mt-2 flex flex-col gap-px rounded-lg border border-border bg-card p-2">{TABS.map(navButton)}</div> : null}
            </div>

            <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
              {tab === "details" ? <LabProfile key={clinic.id} /> : null}
              {tab === "invoice" ? <InvoiceDesignSection dense /> : null}
              {tab === "whatsapp" ? <LabWhatsApp key={clinic.id} /> : null}
              {tab === "automation" ? <LabAutomation /> : null}
              {tab === "plan" ? <LabPlan /> : null}
              {tab === "password" ? <LabPassword /> : null}
            </div>
          </div>
        </div>
      )}
    </Page>
  );
}

/** The save bar under a section, as on a clinic's settings. */
function SaveBar({ busy, disabled, saved, error, label = "Save changes", onSave }: { busy: boolean; disabled?: boolean; saved: boolean; error: string; label?: string; onSave: () => void }) {
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 text-xs">
        {error ? (
          <span className="font-medium text-destructive">{error}</span>
        ) : saved ? (
          <span className="flex items-center gap-1.5 font-semibold text-success">
            <Check className="size-3.5" /> Saved
          </span>
        ) : (
          <span className="text-muted-foreground">Changes here apply after you save.</span>
        )}
      </div>
      <Button type="button" className="h-9 gap-1.5 rounded-lg" disabled={busy || disabled} onClick={onSave}>
        {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Save className="size-4" />} {busy ? "Saving…" : label}
      </Button>
    </div>
  );
}

function Grid({ children, cols = 2 }: { children: ReactNode; cols?: 2 | 3 }) {
  return <div className={cn("grid gap-3", cols === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2")}>{children}</div>;
}

const fieldInput = "h-10 rounded-lg";

function LabProfile() {
  const queryClient = useQueryClient();
  const clinic = useQuery(sessionQuery).data!.clinic!;
  const [name, setName] = useState(clinic.name);
  const [legalName, setLegalName] = useState(clinic.legalName ?? "");
  const [phone, setPhone] = useState(clinic.phone ?? "");
  const [address, setAddress] = useState(clinic.address ?? "");
  const [gstin, setGstin] = useState(clinic.gstin ?? "");
  const [upi, setUpi] = useState(clinic.deskUpiVpa ?? "");
  const [prefix, setPrefix] = useState(clinic.invoicePrefix ?? "");
  const [saved, setSaved] = useState(false);
  const gstinBad = gstin.trim() !== "" && !GSTIN.test(gstin.trim().toUpperCase());
  const save = useMutation({
    mutationFn: () =>
      updateSettings({
        name: name.trim(),
        legalName: legalName.trim() || null,
        phone: phone.trim() || null,
        address: address.trim() || null,
        turnAlertAhead: clinic.turnAlertAhead,
        gstin: gstin.trim().toUpperCase() || null,
        deskUpiVpa: upi.trim() || null,
        invoicePrefix: prefix.trim() || null,
      }),
    onSuccess: async () => {
      setSaved(true);
      await queryClient.invalidateQueries({ queryKey: sessionQuery.queryKey });
    },
  });
  const edit = <T,>(setter: (value: T) => void) => (value: T) => (setSaved(false), setter(value));
  return (
    <SettingsSection
      dense
      title="Lab details"
      detail="Your name, contacts and tax details. They print on every invoice."
      footer={<SaveBar busy={save.isPending} disabled={gstinBad || name.trim().length < 2} saved={saved} error={save.isError ? errorText(save.error, "Could not save.") : ""} onSave={() => save.mutate()} />}
    >
      <Grid>
        <Field label="Lab name">
          <Input className={fieldInput} value={name} onChange={(event) => edit(setName)(event.target.value)} maxLength={120} />
        </Field>
        <Field label="Legal name (optional)" hint="Printed on invoices instead of the lab name.">
          <Input className={fieldInput} value={legalName} onChange={(event) => edit(setLegalName)(event.target.value)} maxLength={120} />
        </Field>
        <Field label="Phone">
          <Input className={fieldInput} value={phone} onChange={(event) => edit(setPhone)(event.target.value)} inputMode="tel" maxLength={20} />
        </Field>
        <Field label="Address">
          <Input className={fieldInput} value={address} onChange={(event) => edit(setAddress)(event.target.value)} maxLength={200} />
        </Field>
        <Field label="GSTIN" hint={gstinBad ? "This is not a valid GSTIN." : "Needed to charge GST on invoices."}>
          <Input className={fieldInput} value={gstin} onChange={(event) => edit(setGstin)(event.target.value.toUpperCase())} maxLength={15} />
        </Field>
        <Field label="UPI ID for payments" hint="Clinics see it on the invoice.">
          <Input className={fieldInput} value={upi} onChange={(event) => edit(setUpi)(event.target.value)} maxLength={60} placeholder="lab@upi" />
        </Field>
        <Field label="Invoice prefix" hint="Invoices are numbered PREFIX-2026-001.">
          <Input className={fieldInput} value={prefix} onChange={(event) => edit(setPrefix)(event.target.value.replace(/[^A-Za-z0-9-]/g, ""))} maxLength={12} placeholder="LAB" />
        </Field>
      </Grid>
    </SettingsSection>
  );
}

const AUTOMATIONS: Array<{ key: keyof Automation | "autoReminders"; title: string; detail: string }> = [
  { key: "autoReminders", title: "Payment reminders to clinics", detail: "Overdue invoices are reminded 1, 7, 15 and 30 days after the due date, 10 am to 7 pm, from your WhatsApp or by email. Stops once paid." },
  { key: "monthlyDrafts", title: "Monthly draft invoices", detail: "On the 1st, last month's delivered but unbilled orders become draft invoices, one per clinic. You check and send them." },
  { key: "weeklyDues", title: "Monday dues report", detail: "Every Monday morning you get an email with who owes what and how late, with the dues report PDF." },
  { key: "dailyDigest", title: "Morning digest", detail: "Each morning: orders due today, late orders, orders not billed and overdue money. Nothing is sent on a quiet day." },
];

/** The work the desk does by itself. Each switch saves at once. */
function LabAutomation() {
  const queryClient = useQueryClient();
  const profile = useQuery(labProfileQuery);
  const [error, setError] = useState("");
  const toggle = useMutation({
    mutationFn: async ({ key, on }: { key: (typeof AUTOMATIONS)[number]["key"]; on: boolean }) => {
      if (key === "autoReminders") await saveLabInvoiceStyle({ ...profile.data!.invoice, autoReminders: on });
      else await saveLabAutomation({ [key]: on });
    },
    onSuccess: () => {
      setError("");
      return queryClient.invalidateQueries({ queryKey: labProfileQuery.queryKey });
    },
    onError: (reason) => setError(errorText(reason, "Could not save.")),
  });
  const value = (key: (typeof AUTOMATIONS)[number]["key"]) => (key === "autoReminders" ? profile.data?.invoice.autoReminders : profile.data?.automation[key]) ?? false;
  return (
    <SettingsSection dense title="Automation" detail="Let the desk do the routine work. Emails go to the owner's email; reminders go to the clinic.">
      {!profile.data ? (
        <Skeleton className="h-48" />
      ) : (
        <ul className="flex flex-col divide-y divide-border/60">
          {AUTOMATIONS.map((item) => (
            <li key={item.key} className="flex items-start justify-between gap-4 py-3.5 first:pt-0 last:pb-0">
              <div className="min-w-0">
                <p className="text-sm font-medium">{item.title}</p>
                <p className="text-xs text-muted-foreground">{item.detail}</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={value(item.key)}
                aria-label={item.title}
                disabled={toggle.isPending}
                onClick={() => toggle.mutate({ key: item.key, on: !value(item.key) })}
                className={cn("relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-60", value(item.key) ? "bg-primary" : "bg-muted-foreground/30")}
              >
                <span className={cn("absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow transition-transform", value(item.key) && "translate-x-5")} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {error ? <p className="mt-3 text-sm text-destructive">{error}</p> : null}
    </SettingsSection>
  );
}

function LabWhatsApp() {
  const queryClient = useQueryClient();
  const clinic = useQuery(sessionQuery).data!.clinic!;
  const [waPhone, setWaPhone] = useState(clinic.whatsappDisplayPhone ?? "");
  const [waId, setWaId] = useState(clinic.whatsappPhoneNumberId ?? "");
  const [waAccount, setWaAccount] = useState(clinic.whatsappBusinessAccountId ?? "");
  const [saved, setSaved] = useState(false);
  const save = useMutation({
    mutationFn: () =>
      updateSettings({
        name: clinic.name,
        address: clinic.address ?? null,
        phone: clinic.phone ?? null,
        turnAlertAhead: clinic.turnAlertAhead,
        whatsappDisplayPhone: waPhone.trim() || null,
        whatsappPhoneNumberId: waId.trim() || null,
        whatsappBusinessAccountId: waAccount.trim() || null,
      }),
    onSuccess: async () => {
      setSaved(true);
      await queryClient.invalidateQueries({ queryKey: sessionQuery.queryKey });
    },
  });
  return (
    <SettingsSection
      dense
      title="WhatsApp"
      detail="Clinics hear about their orders and bills from your own number. Until it is set up, they get an email."
      footer={<SaveBar busy={save.isPending} saved={saved} error={save.isError ? errorText(save.error, "Could not save.") : ""} onSave={() => save.mutate()} />}
    >
      <p className="mb-3 rounded-lg border border-border bg-muted/30 px-3 py-2 text-sm">
        {clinic.whatsappChannelType === "dedicated" ? "Your own WhatsApp number is connected." : "Not connected yet: clinics get an email for each update and bill."}
      </p>
      <Grid cols={3}>
        <Field label="WhatsApp number">
          <Input className={fieldInput} value={waPhone} onChange={(event) => (setSaved(false), setWaPhone(event.target.value))} inputMode="tel" maxLength={20} placeholder="98765 43210" />
        </Field>
        <Field label="Phone number ID" hint="From Meta WhatsApp Manager.">
          <Input className={fieldInput} value={waId} onChange={(event) => (setSaved(false), setWaId(event.target.value.trim()))} maxLength={40} />
        </Field>
        <Field label="Business account ID">
          <Input className={fieldInput} value={waAccount} onChange={(event) => (setSaved(false), setWaAccount(event.target.value.trim()))} maxLength={40} />
        </Field>
      </Grid>
      <p className="mt-3 text-xs text-muted-foreground">Not sure? ClinicTurn support can connect your number for you.</p>
    </SettingsSection>
  );
}

function LabPlan() {
  const clinic = useQuery(sessionQuery).data!.clinic!;
  const pay = useMutation({
    mutationFn: (months: 1 | 12) => createPlanPaymentLink("pro", months),
    onSuccess: (link) => window.location.assign(link.url),
  });
  const trialing = clinic.subscriptionStatus === "trialing";
  const days = trialing ? clinic.trialDaysRemaining : clinic.planDaysRemaining;
  const status = trialing
    ? `Free trial · ${days} day${days === 1 ? "" : "s"} left`
    : clinic.subscriptionStatus === "active"
      ? days != null ? `Paid · ${days} day${days === 1 ? "" : "s"} left` : "Paid"
      : "Not paid";
  return (
    <SettingsSection dense title="Plan & billing" detail={`Dental Lab plan · ${status}`}>
      <p className="text-sm text-muted-foreground">
        {labInr(LAB_ANNUAL)} for a year or {labInr(LAB_MONTHLY)} for a month. Paying early adds on after the current period ends.
      </p>
      {clinic.onlinePaymentAvailable ? (
        <div className="mt-3 flex flex-wrap gap-2">
          <Button className="h-9 rounded-lg" disabled={pay.isPending} onClick={() => pay.mutate(12)}>
            Pay {labInr(LAB_ANNUAL)} for a year
          </Button>
          <Button variant="outline" className="h-9 rounded-lg" disabled={pay.isPending} onClick={() => pay.mutate(1)}>
            Pay {labInr(LAB_MONTHLY)} for a month
          </Button>
        </div>
      ) : (
        <p className="mt-3 text-sm text-muted-foreground">Online payment is not on yet. Contact ClinicTurn to renew.</p>
      )}
      {pay.isError ? <p className="mt-2 text-sm text-destructive">{errorText(pay.error, "Could not open the payment page.")}</p> : null}
    </SettingsSection>
  );
}

function LabPassword() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [message, setMessage] = useState("");
  const save = useMutation({
    mutationFn: () => changePassword(current, next),
    onSuccess: () => {
      setCurrent("");
      setNext("");
      setMessage("Password changed.");
    },
    onError: (error) => setMessage(errorText(error, "Could not change the password.")),
  });
  return (
    <SettingsSection
      dense
      title="Password"
      detail="The owner's password for this lab's login."
      footer={
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <span className="text-xs text-muted-foreground" role="status">
            {message || "At least 8 characters."}
          </span>
          <Button type="button" className="h-9 gap-1.5 rounded-lg" disabled={save.isPending || !current || next.length < 8} onClick={() => save.mutate()}>
            <KeyRound className="size-4" /> Change password
          </Button>
        </div>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Current password">
          <Input className={fieldInput} type="password" autoComplete="current-password" value={current} onChange={(event) => setCurrent(event.target.value)} />
        </Field>
        <Field label="New password">
          <Input className={fieldInput} type="password" autoComplete="new-password" value={next} onChange={(event) => setNext(event.target.value)} />
        </Field>
      </div>
    </SettingsSection>
  );
}
