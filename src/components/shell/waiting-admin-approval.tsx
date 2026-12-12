"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { ApiError, SIGN_OUT_FAILED, signOutOnServer } from "@/api/client";
import { toast } from "@/components/ui/toaster";
import { updateSettings } from "@/api/settings/settings.api";
import { ClinicTurnLogo } from "@/components/brand/logo";
import { Button, buttonVariants } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, Check, Loader2, LogOut, Phone, Save, ShieldAlert, UserRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

const FALLBACK = {
  name: "Sandeep Prajapati",
  phone: "9909228051",
  phoneDisplay: "+91 99092 28051",
} as const;

const GSTIN = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const fieldInput = "h-10 rounded-lg";

function digitsPhone(value: string) {
  return value.replace(/\D/g, "").replace(/^91/, "");
}

/**
 * Self-serve register / free trial accounts can sign in, but the desk stays locked until
 * ClinicTurn admin Approves. Shows who to call, and lets the owner keep profile details correct.
 */
export function WaitingAdminApproval({
  accountName,
  accountLabel = "clinic",
  ownerName,
  ownerEmail,
  contact,
  canEditProfile = true,
}: {
  accountName: string;
  /** Shown in copy: clinic | lab | dental lab */
  accountLabel?: string;
  ownerName?: string;
  ownerEmail?: string;
  contact?: { name: string; phone: string; phoneDisplay: string } | null;
  canEditProfile?: boolean;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const person = contact ?? FALLBACK;
  const tel = `+91${digitsPhone(person.phone)}`;
  const wa = `https://wa.me/91${digitsPhone(person.phone)}`;

  async function signOut() {
    try {
      await signOutOnServer();
    } catch {
      toast.error(SIGN_OUT_FAILED);
      return;
    }
    queryClient.clear();
    router.replace("/login");
  }

  return (
    <div className="flex min-h-dvh flex-col items-center bg-background px-4 py-8 sm:py-10">
      <div className="flex w-full max-w-2xl flex-col gap-4">
        <div className="rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-3">
            <ClinicTurnLogo className="size-9" iconClassName="size-6" />
            <Button type="button" variant="outline" size="sm" className="h-8 gap-1.5 text-xs" onClick={signOut}>
              <LogOut className="size-3.5" />
              Sign out
            </Button>
          </div>

          <div className="mb-3 grid size-11 place-items-center rounded-2xl border border-warning/30 bg-warning/10 text-warning">
            <ShieldAlert className="size-5" />
          </div>

          <h1 className="text-lg font-semibold tracking-tight text-foreground">Waiting for ClinicTurn admin approval</h1>
          <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
            <span className="font-medium text-foreground">{accountName}</span> registered successfully and is signed in, but every desk page and action stays
            locked until ClinicTurn admin approves this account.
          </p>
          {ownerName || ownerEmail ? (
            <p className="mt-2 text-xs text-muted-foreground">
              Signed in as <span className="font-medium text-foreground">{ownerName || "Owner"}</span>
              {ownerEmail ? <> · {ownerEmail}</> : null}
            </p>
          ) : null}

          <div className="mt-5 space-y-3 rounded-xl border border-border bg-muted/25 p-3.5">
            <p className="text-[11px] font-bold tracking-wide text-muted-foreground uppercase">Call or WhatsApp for approval</p>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 space-y-1.5">
                <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                  <UserRound className="size-4 shrink-0 text-primary" />
                  {person.name}
                </div>
                <a href={`tel:${tel}`} className="inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline">
                  <Phone className="size-4 shrink-0" />
                  {person.phoneDisplay}
                </a>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Tell them your {accountLabel} name ({accountName})
                  {ownerEmail ? <> and login email ({ownerEmail})</> : null}. After they approve, refresh this page or sign in again.
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                <a href={`tel:${tel}`} className={cn(buttonVariants({ size: "sm" }), "h-8 gap-1.5 rounded-lg text-xs")}>
                  <Phone className="size-3.5" />
                  Call
                </a>
                <a
                  href={wa}
                  target="_blank"
                  rel="noreferrer"
                  className={cn(buttonVariants({ size: "sm", variant: "outline" }), "h-8 gap-1.5 rounded-lg text-xs")}
                >
                  WhatsApp
                </a>
              </div>
            </div>
          </div>
        </div>

        {canEditProfile ? <WaitingProfileEditor accountLabel={accountLabel} /> : null}
      </div>
    </div>
  );
}

function WaitingProfileEditor({ accountLabel }: { accountLabel: string }) {
  const queryClient = useQueryClient();
  const session = useQuery(sessionQuery);
  const clinic = session.data?.clinic;
  const [name, setName] = useState("");
  const [legalName, setLegalName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [gstin, setGstin] = useState("");
  const [upi, setUpi] = useState("");
  const [saved, setSaved] = useState(false);
  const dentalLab = clinic?.kind === "dental_lab";

  useEffect(() => {
    if (!clinic) return;
    setName(clinic.name);
    setLegalName(clinic.legalName ?? "");
    setPhone(clinic.phone ?? "");
    setAddress(clinic.address ?? "");
    setGstin(clinic.gstin ?? "");
    setUpi(clinic.deskUpiVpa ?? "");
  }, [clinic]);

  const gstinBad = gstin.trim() !== "" && !GSTIN.test(gstin.trim().toUpperCase());
  const save = useMutation({
    mutationFn: () =>
      updateSettings({
        name: name.trim(),
        legalName: legalName.trim() || null,
        phone: phone.trim() || null,
        address: address.trim() || null,
        turnAlertAhead: clinic?.turnAlertAhead ?? 2,
        gstin: gstin.trim().toUpperCase() || null,
        deskUpiVpa: upi.trim() || null,
      }),
    onSuccess: async () => {
      setSaved(true);
      await queryClient.invalidateQueries({ queryKey: sessionQuery.queryKey });
    },
  });

  const edit = <T,>(setter: (value: T) => void) => (value: T) => {
    setSaved(false);
    setter(value);
  };

  if (!clinic) {
    return (
      <div className="rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-6">
        <div className="h-40 animate-pulse rounded-xl bg-muted/40" />
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-6">
      <div className="mb-4 flex items-start gap-3">
        <div className="grid size-10 shrink-0 place-items-center rounded-xl border border-border bg-muted/30 text-primary">
          <Building2 className="size-5" />
        </div>
        <div className="min-w-0">
          <h2 className="text-base font-semibold tracking-tight text-foreground">Edit {accountLabel} profile</h2>
          <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
            Keep details correct while you wait. ClinicTurn admin uses this name, phone and address when approving.
          </p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={`${accountLabel.charAt(0).toUpperCase()}${accountLabel.slice(1)} name`}>
          <Input className={fieldInput} value={name} onChange={(event) => edit(setName)(event.target.value)} maxLength={120} />
        </Field>
        <Field label="Legal name (optional)" hint={dentalLab ? "Printed on invoices instead of the lab name." : "Official name if different."}>
          <Input className={fieldInput} value={legalName} onChange={(event) => edit(setLegalName)(event.target.value)} maxLength={120} />
        </Field>
        <Field label="Phone">
          <Input className={fieldInput} value={phone} onChange={(event) => edit(setPhone)(event.target.value)} inputMode="tel" maxLength={20} />
        </Field>
        <Field label="Address">
          <Input className={fieldInput} value={address} onChange={(event) => edit(setAddress)(event.target.value)} maxLength={200} />
        </Field>
        {dentalLab ? (
          <>
            <Field label="GSTIN" hint={gstinBad ? "This is not a valid GSTIN." : "Needed to charge GST on invoices."} error={gstinBad ? "Invalid GSTIN" : undefined}>
              <Input className={fieldInput} value={gstin} onChange={(event) => edit(setGstin)(event.target.value.toUpperCase())} maxLength={15} />
            </Field>
            <Field label="UPI ID for payments" hint="Clinics see it on the invoice.">
              <Input className={fieldInput} value={upi} onChange={(event) => edit(setUpi)(event.target.value)} maxLength={60} placeholder="lab@upi" />
            </Field>
          </>
        ) : null}
      </div>

      <div className="mt-4 flex flex-col gap-2 border-t border-border pt-3 sm:flex-row sm:items-center sm:justify-between">
        <p className={cn("text-xs", save.isError ? "text-destructive" : "text-muted-foreground")} role="status">
          {save.isError ? (save.error instanceof ApiError ? save.error.message : "Could not save.") : saved ? (
            <span className="inline-flex items-center gap-1 text-success">
              <Check className="size-3.5" />
              Profile saved.
            </span>
          ) : (
            "You can edit this anytime while waiting. Desk pages stay locked until approval."
          )}
        </p>
        <Button
          type="button"
          className="h-9 gap-1.5 rounded-lg"
          disabled={save.isPending || (dentalLab && gstinBad) || name.trim().length < 2}
          onClick={() => save.mutate()}
        >
          {save.isPending ? <Loader2 className="size-3.5 animate-spin" /> : <Save className="size-4" />}
          {save.isPending ? "Saving…" : "Save profile"}
        </Button>
      </div>
    </div>
  );
}
