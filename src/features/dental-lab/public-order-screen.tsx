"use client";

import { ApiError } from "@/api/client";
import { placePublicOrder, publicOrderFormQuery, uploadPublicOrderFile, type CaseInput } from "@/api/dental-lab/dental-lab.api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { Skeleton } from "@/components/ui/skeleton";
import { useMutation, useQuery } from "@tanstack/react-query";
import { CheckCircle2, FlaskConical, Paperclip, ShieldCheck, X } from "lucide-react";
import { useEffect, useState } from "react";
import { CaseForm, caseBody, invalidUnits, emptyCase } from "./case-parts";

const MAX_FILES = 5;
const MAX_BYTES = 8 * 1024 * 1024;

const readFile = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("read"));
    reader.readAsDataURL(file);
  });

/**
 * The page a clinic opens from its lab's QR code. The clinic proves who it is with the mobile number
 * the lab saved for it, fills in the work, and sends it. Nothing is paid here: the lab accepts the
 * order and bills the clinic after delivery, as usual.
 */
export function PublicOrderScreen({ orderKey }: { orderKey: string }) {
  const form = useQuery(publicOrderFormQuery(orderKey));
  const [order, setOrder] = useState<CaseInput>(emptyCase);
  // The clinic's mobile and name are kept on this phone, so the next order needs neither typed again.
  const remembered = `clinicturn.order.${orderKey}`;
  const [phone, setPhone] = useState("");
  const [orderedBy, setOrderedBy] = useState("");
  useEffect(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem(remembered) ?? "{}") as { phone?: string; orderedBy?: string };
      if (saved.phone) setPhone(saved.phone);
      if (saved.orderedBy) setOrderedBy(saved.orderedBy);
    } catch {
      // A broken saved value just means typing it again.
    }
  }, [remembered]);
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState("");
  const [sent, setSent] = useState<{ caseNo: number; orderId?: string; labName: string; workName: string; patientName: string; items?: Array<{ id: string; orderId: string; workName: string }>; filesFailed: number } | null>(null);

  const send = useMutation({
    mutationFn: async () => {
      const placed = await placePublicOrder(orderKey, { ...caseBody(order, data?.works ?? []), phone: phone.trim() || null, orderedBy: orderedBy.trim() || null });
      let filesFailed = 0;
      for (const file of files) {
        try {
          await uploadPublicOrderFile(orderKey, placed.caseId, { fileName: file.name, data: await readFile(file) });
        } catch {
          filesFailed += 1;
        }
      }
      return { ...placed, filesFailed };
    },
    onSuccess: (result) => {
      try {
        window.localStorage.setItem(remembered, JSON.stringify({ phone: phone.trim(), orderedBy: orderedBy.trim() }));
      } catch {
        // Private mode: nothing is kept, which is fine.
      }
      setSent(result);
      setError("");
      window.scrollTo({ top: 0 });
    },
    onError: (reason) => setError(reason instanceof ApiError ? reason.message : "The order did not go. Check your internet and try again."),
  });

  const shell = (children: React.ReactNode) => (
    <main className="min-h-dvh bg-muted/30 px-4 py-6 sm:py-10">
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-4">{children}</div>
      <p className="mt-8 text-center text-xs text-muted-foreground">Orders by ClinicTurn for dental labs</p>
    </main>
  );

  if (form.isPending) return shell(<Skeleton className="h-[480px] rounded-2xl" />);
  if (form.isError || !form.data) {
    return shell(
      <div className="rounded-2xl border border-border bg-card p-8 text-center">
        <FlaskConical className="mx-auto size-8 text-muted-foreground" />
        <h1 className="mt-3 text-lg font-semibold">This order link does not work</h1>
        <p className="mt-1 text-sm text-muted-foreground">The lab may have made a new QR code. Ask your lab for the latest one.</p>
      </div>,
    );
  }
  const data = form.data;

  if (sent) {
    return shell(
      <div className="rounded-2xl border border-border bg-card p-8 text-center">
        <CheckCircle2 className="mx-auto size-10 text-primary" />
        <h1 className="mt-3 text-xl font-semibold">Order {sent.orderId ?? `#${sent.caseNo}`} sent to {sent.labName}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Ref {sent.patientName}. Keep this order id to ask about it. The lab will check it and confirm when the work reaches them. No payment is taken now.
        </p>
        {sent.items && sent.items.length > 1 ? (
          <ul className="mx-auto mt-4 max-w-sm divide-y divide-border rounded-xl border border-border text-left text-sm">
            {sent.items.map((item) => (
              <li key={item.id} className="flex justify-between gap-3 px-3 py-2">
                <span className="font-semibold tabular-nums">{item.orderId}</span>
                <span className="truncate text-muted-foreground">{item.workName}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1 text-sm text-muted-foreground">{sent.workName}</p>
        )}
        {sent.filesFailed ? <p className="mt-2 text-sm text-destructive">{sent.filesFailed} file(s) did not upload. Send them to the lab on WhatsApp.</p> : null}
        <Button
          className="mt-5"
          onClick={() => {
            setSent(null);
            setOrder(emptyCase());
            setFiles([]);
          }}
        >
          Send another order
        </Button>
      </div>,
    );
  }

  const itemsFilled = (order.moreItems ?? []).every((item) => item.rateId || item.workName?.trim());
  const canSend = !invalidUnits(order) && order.patientName.trim().length >= 2 && (order.rateId || order.workName?.trim()) && itemsFilled && (!data.needsPhone || phone.replace(/\D/g, "").length >= 10);

  return shell(
    <>
      <header className="flex items-center gap-3 rounded-2xl border border-border bg-card p-4">
        {data.lab.logoUrl ? (
          <img src={data.lab.logoUrl} alt="" className="size-12 rounded-xl object-contain" />
        ) : (
          <span className="grid size-12 place-items-center rounded-xl bg-primary/10 text-primary">
            <FlaskConical className="size-6" />
          </span>
        )}
        <div className="min-w-0">
          <h1 className="truncate text-lg font-semibold">New order to {data.lab.name}</h1>
          <p className="truncate text-sm text-muted-foreground">
            From {data.clinic.name}
            {data.lab.phone ? ` · Lab ${data.lab.phone}` : ""}
          </p>
        </div>
      </header>

      <section className="rounded-2xl border border-border bg-card p-4 sm:p-5">
        <CaseForm value={order} onChange={setOrder} rates={data.works} allowMore />
        <div className="mt-4">
          <p className="text-sm font-medium">Photos, scans or prescription (optional)</p>
          <p className="text-xs text-muted-foreground">Up to {MAX_FILES} files: JPG, PNG, PDF or STL, 8 MB each.</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {files.map((file, index) => (
              <span key={`${file.name}-${index}`} className="inline-flex items-center gap-1 rounded-full bg-muted px-3 py-1 text-xs">
                {file.name}
                <button type="button" aria-label={`Remove ${file.name}`} onClick={() => setFiles(files.filter((_, at) => at !== index))}>
                  <X className="size-3" />
                </button>
              </span>
            ))}
            {files.length < MAX_FILES ? (
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-dashed border-border px-3 py-1 text-xs font-medium text-primary hover:bg-accent">
                <Paperclip className="size-3.5" /> Add file
                <input
                  type="file"
                  className="sr-only"
                  accept="image/jpeg,image/png,application/pdf,.stl,model/stl"
                  multiple
                  onChange={(event) => {
                    const picked = Array.from(event.target.files ?? []);
                    const tooBig = picked.filter((file) => file.size > MAX_BYTES);
                    setError(tooBig.length ? `${tooBig.map((file) => file.name).join(", ")} is over 8 MB.` : "");
                    setFiles([...files, ...picked.filter((file) => file.size <= MAX_BYTES)].slice(0, MAX_FILES));
                    event.target.value = "";
                  }}
                />
              </label>
            ) : null}
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-border bg-card p-4 sm:p-5">
        <div className="flex items-center gap-2">
          <ShieldCheck className="size-4 text-primary" />
          <p className="text-sm font-semibold">Confirm it is {data.clinic.name}</p>
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {data.needsPhone ? (
            <label className="flex flex-col gap-1 text-sm font-medium">
              Clinic mobile number{data.clinic.phoneHint ? ` (ends in ${data.clinic.phoneHint})` : ""}
              <Input inputMode="tel" autoComplete="tel" value={phone} maxLength={16} placeholder="10-digit mobile" onChange={(event) => setPhone(event.target.value)} />
            </label>
          ) : null}
          <label className="flex flex-col gap-1 text-sm font-medium">
            Your name (optional)
            <Input value={orderedBy} maxLength={80} placeholder={data.clinic.doctorName ?? "Dr. name"} onChange={(event) => setOrderedBy(event.target.value)} />
          </label>
        </div>
        <p className="mt-3 text-xs text-muted-foreground">No payment now. The lab checks your order, confirms it, and bills your clinic after delivery as usual.</p>
        {error ? (
          <p className="mt-3 rounded-xl bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">
            {error}
          </p>
        ) : null}
        <Button className="mt-4 w-full" size="lg" disabled={!canSend || send.isPending} onClick={() => send.mutate()}>
          {send.isPending ? "Sending…" : "Send order to the lab"}
        </Button>
      </section>
    </>,
  );
}
