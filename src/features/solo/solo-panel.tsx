"use client";

import { ApiError } from "@/api/client";
import { invalidateDeskQueries } from "@/api/desk/invalidate";
import { callNext } from "@/api/doctor/doctor.api";
import { LocalQr } from "@/components/local-qr";
import { Panel } from "@/components/shell/page";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { toast } from "@/components/ui/toaster";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, DoorOpen, Printer, Stethoscope, UserPlus } from "lucide-react";
import Link from "next/link";

/** True when the owner is also the clinic's only doctor: one login runs the whole clinic. */
export function isSoloOwner(
  session: { role?: string; doctorId?: string | null } | undefined,
  doctors: Array<{ isActive: boolean }> | undefined,
): boolean {
  if (session?.role !== "owner" || !session.doctorId) return false;
  return (doctors ?? []).filter((doctor) => doctor.isActive).length === 1;
}

const escape = (text: string) => text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** Prints the waiting-room card: patients scan it on arrival and are marked as here. */
async function printCheckIn(link: string, clinicName: string) {
  const QRCode = (await import("qrcode")).default;
  const qr = await QRCode.toDataURL(link, { width: 640, margin: 1, errorCorrectionLevel: "M", color: { dark: "#0f3d3a", light: "#ffffff" } });
  const win = window.open("", "_blank", "width=480,height=720");
  if (!win) {
    toast.error("Allow pop-ups to print the check-in card.");
    return;
  }
  win.document.write(`<!doctype html><html><head><title>Check-in QR</title>
    <style>
      @page { margin: 16mm; }
      body { margin: 0; font-family: system-ui, sans-serif; display: grid; place-items: center; min-height: 100vh; color: #111; }
      .card { width: 320px; border: 1px solid #e5e5e5; border-radius: 16px; text-align: center; padding: 24px 20px; }
      h1 { font-size: 20px; margin: 0; }
      .name { font-size: 13px; color: #555; margin: 6px 0 16px; }
      img { width: 220px; height: 220px; }
      .hint { font-size: 12px; color: #555; margin-top: 14px; line-height: 1.5; }
    </style></head><body>
    <div class="card">
      <h1>Reached the clinic?</h1>
      <p class="name">${escape(clinicName)}</p>
      <img src="${qr}" alt="Check-in QR" />
      <p class="hint">Scan and send the WhatsApp message.<br/>You are marked as here and called in turn.<br/>No booking? It books you for today.</p>
    </div>
    <script>window.onload=function(){window.focus();window.print();}</script>
    </body></html>`);
  win.document.close();
}

/**
 * The solo doctor's control strip: no reception, so the line runs on WhatsApp and the doctor only
 * calls the next patient. Patients scan the check-in QR on arrival; a walk-in is either queued or,
 * when the room is empty, seen at once.
 */
export function SoloPanel({ doctorId, clinicName, checkInLink }: { doctorId: string; clinicName: string; checkInLink?: string | null }) {
  const queryClient = useQueryClient();
  const next = useMutation({
    mutationFn: () => callNext(doctorId),
    onSuccess: async (result) => {
      if (result.called) toast.success(`#${result.called.tokenNo} ${result.called.patientName} is called in.`);
      else if (result.nextAt) toast.success(`Nobody is due yet. Next appointment at ${result.nextAt.split("-")[0]!.trim()}.`);
      else toast.success("Nobody is waiting.");
      await invalidateDeskQueries(queryClient);
    },
    onError: (reason) => toast.error(reason instanceof ApiError ? reason.message : "Could not call the next patient"),
  });
  const walkIn = `/app/walk-in?doctorId=${encodeURIComponent(doctorId)}`;

  return (
    <Panel className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
      <div className="flex min-w-0 flex-col gap-3">
        <div>
          <p className="text-sm font-semibold text-foreground">Your clinic, one login</p>
          <p className="text-xs text-muted-foreground">
            Patients check in on WhatsApp. Whoever is already here is called first; anyone not here keeps their place.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" className="h-10 gap-1.5 font-semibold" onClick={() => next.mutate()} disabled={next.isPending}>
            <ArrowRight className="size-4" />
            {next.isPending ? "Calling…" : "Next patient"}
          </Button>
          <Link href={`${walkIn}&seeNow=1`} className={cn(buttonVariants({ variant: "outline" }), "h-10 gap-1.5")}>
            <DoorOpen className="size-4" />
            See now
          </Link>
          <Link href={walkIn} className={cn(buttonVariants({ variant: "outline" }), "h-10 gap-1.5")}>
            <UserPlus className="size-4" />
            Add walk-in to line
          </Link>
          <Link href="/app/doctor" className={cn(buttonVariants({ variant: "ghost" }), "h-10 gap-1.5")}>
            <Stethoscope className="size-4" />
            Open consultation
          </Link>
        </div>
      </div>
      {checkInLink ? (
        <div className="flex items-center gap-3 rounded-xl border border-border/70 p-3">
          <LocalQr value={checkInLink} alt="Waiting-room check-in QR" size={88} className="rounded-md" />
          <div className="flex flex-col gap-1.5">
            <p className="text-xs font-semibold text-foreground">Waiting-room check-in</p>
            <p className="max-w-[180px] text-[11px] text-muted-foreground">Put this at the door. Patients scan it when they arrive.</p>
            <Button type="button" size="sm" variant="outline" className="h-8 w-fit gap-1.5 text-xs" onClick={() => void printCheckIn(checkInLink, clinicName)}>
              <Printer className="size-3.5" />
              Print
            </Button>
          </div>
        </div>
      ) : null}
    </Panel>
  );
}
