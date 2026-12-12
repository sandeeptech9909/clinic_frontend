"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { ApiError } from "@/api/client";
import { labProfileQuery, openInvoicePreview, saveLabInvoiceStyle, type LabInvoiceStyle } from "@/api/dental-lab/dental-lab.api";
import { updateSettings, uploadClinicLogo } from "@/api/settings/settings.api";
import { SettingsSection } from "@/components/shell/settings-section";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { PanelHead } from "@/components/ui/panel-kit";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Eye, FileText, ImageUp, Loader2, Palette, Save, Trash2 } from "lucide-react";
import { useRef, useState } from "react";

const COLOURS = ["#1d4d3f", "#0f766e", "#0e7490", "#1d4ed8", "#4338ca", "#7c3aed", "#be185d", "#b91c1c", "#c2410c", "#374151"];
const errorText = (error: unknown, fallback: string) => (error instanceof ApiError ? error.message : fallback);

/** Settings → Invoice design: logo, letterhead, colour, bank details, terms and signature, with a preview. */
export function InvoiceDesignSection({ dense = false }: { dense?: boolean }) {
  const profile = useQuery(labProfileQuery);
  // Mounted once with the saved style: a refetch (after a logo upload) must not wipe unsaved edits.
  if (!profile.data) return <Skeleton className={cn("h-96 flex-1", dense ? "rounded-lg" : "rounded-xl")} />;
  return <Designer saved={profile.data.invoice} logoUrl={profile.data.logoUrl} dense={dense} />;
}

function Designer({ saved, logoUrl, dense = false }: { saved: LabInvoiceStyle; logoUrl: string | null; dense?: boolean }) {
  const queryClient = useQueryClient();
  const clinic = useQuery(sessionQuery).data?.clinic;
  const [style, setStyle] = useState<LabInvoiceStyle>(saved);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const set = (patch: Partial<LabInvoiceStyle>) => setStyle((current) => ({ ...current, ...patch }));
  const dirty = JSON.stringify(style) !== JSON.stringify(saved);
  const save = useMutation({
    // Reminders are set under Automation: the design never changes them.
    mutationFn: () => saveLabInvoiceStyle({ ...style, autoReminders: undefined } as unknown as LabInvoiceStyle),
    onSuccess: (data) => {
      queryClient.setQueryData(labProfileQuery.queryKey, data);
      setMessage("Saved. New PDFs use this design.");
      setError("");
    },
    onError: (reason) => setError(errorText(reason, "Could not save.")),
  });
  const preview = useMutation({ mutationFn: () => openInvoicePreview(style), onError: (reason) => setError(errorText(reason, "Could not open the sample.")) });
  const legal = clinic?.legalName?.trim() || clinic?.name || "Your lab";
  const address = clinic?.address ?? "";

  const footer = (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 text-xs">
        {error ? (
          <span className="font-medium text-destructive">{error}</span>
        ) : message && !dirty ? (
          <span className="flex items-center gap-1.5 font-semibold text-success">
            <Check className="size-3.5" /> {message}
          </span>
        ) : (
          <span className="text-muted-foreground">{dirty ? "You have changes. Save to use them on new PDFs." : "New invoice PDFs use this design."}</span>
        )}
      </div>
      <div className="flex gap-2">
        <Button type="button" variant="outline" className="h-9 gap-1.5 rounded-lg" disabled={preview.isPending} onClick={() => (setError(""), preview.mutate())}>
          <FileText className="size-4" /> {preview.isPending ? "Opening…" : "Sample PDF"}
        </Button>
        {dirty ? (
          <Button type="button" variant="ghost" className="h-9 rounded-lg" onClick={() => setStyle(saved)}>
            Undo
          </Button>
        ) : null}
        <Button type="button" className="h-9 gap-1.5 rounded-lg" disabled={!dirty || save.isPending} onClick={() => (setMessage(""), save.mutate())}>
          {save.isPending ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />} {save.isPending ? "Saving…" : "Save design"}
        </Button>
      </div>
    </div>
  );

  return (
    <SettingsSection dense={dense} title="Invoice design" detail="Your letterhead on every invoice and PDF you send to clinics. Name, address, phone and GSTIN come from Lab details." footer={footer} wide>
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="flex flex-col gap-5">
        <LogoPanel logoUrl={logoUrl} />
        <div className="rounded-xl border border-border/60 p-4">
          <PanelHead icon={Palette} title="Letterhead" hint="Name, address, phone and GSTIN come from Settings." />
          <div className="mt-4 grid gap-4">
            <div>
              <p className="mb-1.5 text-sm font-medium">Colour</p>
              <div className="flex flex-wrap items-center gap-2">
                {COLOURS.map((colour) => (
                  <button
                    key={colour}
                    type="button"
                    aria-label={`Colour ${colour}`}
                    aria-pressed={style.accent === colour}
                    onClick={() => set({ accent: colour })}
                    className={cn("size-8 rounded-full ring-offset-2 ring-offset-card", style.accent === colour && "ring-2 ring-foreground")}
                    style={{ background: colour }}
                  />
                ))}
                <label className="ml-1 inline-flex items-center gap-2 text-xs text-muted-foreground">
                  <input type="color" value={style.accent} onChange={(event) => set({ accent: event.target.value })} className="size-8 cursor-pointer rounded border border-border bg-transparent" />
                  Own colour
                </label>
              </div>
            </div>
            <div>
              <p className="mb-1.5 text-sm font-medium">Layout</p>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    ["left", "Logo on the left"],
                    ["center", "Logo in the centre"],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={style.layout === value}
                    onClick={() => set({ layout: value })}
                    className={cn("rounded-xl border px-3 py-2.5 text-left text-sm", style.layout === value ? "border-primary bg-primary/5 font-medium" : "border-border hover:bg-muted/40")}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <Field label="Tagline (under your name)">
              <Input value={style.tagline ?? ""} maxLength={80} placeholder="Crowns · Bridges · Dentures · Implants" onChange={(event) => set({ tagline: event.target.value || null })} />
            </Field>
          </div>
        </div>
        <div className="rounded-xl border border-border/60 p-4">
          <PanelHead icon={FileText} title="On every invoice" hint="Printed under the totals and at the bottom." />
          <div className="mt-4 grid gap-3">
            <Field label="Bank details">
              <textarea
                className="min-h-20 rounded-xl border border-border bg-card px-3 py-2 text-sm"
                maxLength={300}
                placeholder={"Bank name, branch\nA/c no.\nIFSC"}
                value={style.bankDetails ?? ""}
                onChange={(event) => set({ bankDetails: event.target.value || null })}
              />
            </Field>
            <Field label="Terms">
              <textarea
                className="min-h-20 rounded-xl border border-border bg-card px-3 py-2 text-sm"
                maxLength={600}
                placeholder="Payment due within 15 days. Remakes free within 30 days for lab errors."
                value={style.terms ?? ""}
                onChange={(event) => set({ terms: event.target.value || null })}
              />
            </Field>
            <Field label="Signed by (name above the signature line)">
              <Input value={style.signatory ?? ""} maxLength={60} placeholder="Riya Patel" onChange={(event) => set({ signatory: event.target.value || null })} />
            </Field>
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-3 xl:sticky xl:top-0 xl:self-start">
        <div className="rounded-xl border border-border/60 p-4">
          <PanelHead icon={Eye} title="Preview" hint="How the top and bottom of your invoice look." />
          <div className="mt-4 rounded-xl border border-border bg-white p-5 text-[11px] text-[#102f2b] shadow-sm">
            <div className={cn("flex gap-3", style.layout === "center" ? "flex-col items-center text-center" : "items-start")}>
              <LogoMark url={logoUrl} />
              <div className="min-w-0 flex-1">
                <p className="text-base font-semibold leading-tight">{legal}</p>
                {style.tagline ? <p style={{ color: style.accent }}>{style.tagline}</p> : null}
                {address ? <p className="text-[#5b6f6a]">{address}</p> : null}
                {style.layout === "center" ? <p className="text-[#5b6f6a]">{[clinic?.phone, clinic?.gstin ? `GSTIN ${clinic.gstin}` : null].filter(Boolean).join(" · ")}</p> : null}
              </div>
              {style.layout === "left" ? (
                <div className="shrink-0 text-right text-[#5b6f6a]">
                  <p className="text-[9px] tracking-wide" style={{ color: style.accent }}>
                    DENTAL LABORATORY
                  </p>
                  {clinic?.phone ? <p>{clinic.phone}</p> : null}
                  {clinic?.gstin ? <p>GSTIN {clinic.gstin}</p> : null}
                </div>
              ) : null}
            </div>
            <div className="mt-3 h-0.5" style={{ background: style.accent }} />
            <p className="mt-3 text-lg">Invoice</p>
            <div className="mt-2 flex rounded px-2 py-1.5 text-[9px] font-medium text-white" style={{ background: style.accent }}>
              <span className="flex-1">SERVICE / CASE DETAILS</span>
              <span className="w-14 text-right">UNITS</span>
              <span className="w-20 text-right">AMOUNT (₹)</span>
            </div>
            {[
              ["Zirconia crown", "Teeth 11, 21 · Shade A2", "2", "3,600.00"],
              ["PFM bridge unit", "Teeth 45–47 · Shade A3", "3", "2,700.00"],
            ].map(([work, detail, units, amount]) => (
              <div key={work} className="flex border-b border-[#d5dfdb] px-2 py-1.5">
                <span className="flex-1">
                  {work}
                  <span className="block text-[9px] text-[#5b6f6a]">{detail}</span>
                </span>
                <span className="w-14 text-right">{units}</span>
                <span className="w-20 text-right">{amount}</span>
              </div>
            ))}
            <div className="mt-3 grid grid-cols-2 gap-3">
              <div className="text-[#5b6f6a]">
                {style.bankDetails ? (
                  <>
                    <p className="text-[9px]" style={{ color: style.accent }}>
                      BANK TRANSFER
                    </p>
                    <p className="whitespace-pre-line">{style.bankDetails}</p>
                  </>
                ) : null}
              </div>
              <div className="flex items-center justify-between rounded px-2 py-2" style={{ background: `color-mix(in srgb, ${style.accent} 14%, white)` }}>
                <span>Balance due</span>
                <span className="text-sm font-semibold" style={{ color: style.accent }}>
                  ₹6,300.00
                </span>
              </div>
            </div>
            {style.terms ? <p className="mt-3 text-[9px] whitespace-pre-line text-[#5b6f6a]">{style.terms}</p> : null}
            <div className="mt-4 flex items-end justify-between border-t border-[#d5dfdb] pt-2 text-[9px] text-[#5b6f6a]">
              <span>For {legal}</span>
              <span className="w-28 border-t border-[#5b6f6a] pt-0.5 text-center">
                {style.signatory ? <span className="-mt-4 block text-[#102f2b]">{style.signatory}</span> : null}
                Authorised signature
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
    </SettingsSection>
  );
}

/** The lab's logo, or the ClinicTurn mark that prints in its place. */
function LogoMark({ url }: { url: string | null }) {
  if (url) {
    return <img src={url} alt="Lab logo" className="size-12 shrink-0 rounded-lg object-contain" />;
  }
  return <img src="/brand/clinicturn-mark.svg" alt="ClinicTurn" className="size-12 shrink-0" />;
}

function LogoPanel({ logoUrl }: { logoUrl: string | null }) {
  const queryClient = useQueryClient();
  const session = useQuery(sessionQuery);
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  const refresh = () => Promise.all([queryClient.invalidateQueries({ queryKey: labProfileQuery.queryKey }), queryClient.invalidateQueries({ queryKey: sessionQuery.queryKey })]);
  const upload = useMutation({
    mutationFn: async (file: File) => {
      if (!["image/png", "image/jpeg"].includes(file.type)) throw new Error("png");
      if (file.size > 2 * 1024 * 1024) throw new Error("size");
      const data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(file);
      });
      return uploadClinicLogo(data, file.type);
    },
    onSuccess: () => (setError(""), void refresh()),
    onError: (reason) =>
      setError(reason instanceof Error && reason.message === "png" ? "Use a PNG or JPG image." : reason instanceof Error && reason.message === "size" ? "Keep the logo under 2 MB." : errorText(reason, "Could not upload.")),
  });
  const remove = useMutation({
    mutationFn: () => {
      const clinic = session.data!.clinic!;
      return updateSettings({ name: clinic.name, address: clinic.address ?? null, phone: clinic.phone ?? null, turnAlertAhead: clinic.turnAlertAhead, logoUrl: null });
    },
    onSuccess: () => void refresh(),
    onError: (reason) => setError(errorText(reason, "Could not remove.")),
  });
  return (
    <div className="rounded-xl border border-border/60 p-4">
      <PanelHead icon={ImageUp} title="Logo" hint="PNG or JPG, square works best. Without one, the ClinicTurn mark prints in its place." />
      <div className="mt-4 flex items-center gap-4">
        <div className="grid size-20 place-items-center rounded-2xl border border-border bg-white p-2">
          <LogoMark url={logoUrl} />
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            ref={input}
            type="file"
            accept="image/png,image/jpeg"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) upload.mutate(file);
            }}
          />
          <Button variant="outline" disabled={upload.isPending} onClick={() => input.current?.click()}>
            <ImageUp className="size-4" /> {upload.isPending ? "Uploading…" : logoUrl ? "Change logo" : "Upload logo"}
          </Button>
          {logoUrl ? (
            <Button variant="ghost" disabled={remove.isPending} onClick={() => remove.mutate()}>
              <Trash2 className="size-4" /> Remove
            </Button>
          ) : null}
        </div>
      </div>
      {error ? <p className="mt-2 text-sm text-destructive">{error}</p> : null}
    </div>
  );
}
