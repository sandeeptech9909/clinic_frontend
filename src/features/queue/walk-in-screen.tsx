"use client";

import { canUse } from "@/lib/permissions";
import { sessionQuery } from "@/api/auth/auth.api";
import { doctorsQuery } from "@/api/doctors/doctors.api";
import { useDesk } from "@/api/desk/desk";
import { Page } from "@/components/shell/page";
import { WalkInForm } from "@/features/queue/walk-in-form";
import { ThermalReceiptModal } from "@/components/queue/thermal-receipt-modal";
import { useQuery } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import type { QueueCard } from "@/api/queue/queue.api";

export function WalkInScreen() {
  const router = useRouter();
  const search = useSearchParams();
  const { desk } = useDesk();
  const session = useQuery(sessionQuery);
  const doctors = useQuery(doctorsQuery);
  const [receipt, setReceipt] = useState<{ card: QueueCard; doctorName: string } | null>(null);

  const own = session.data?.role === "doctor";
  const ownId = session.data?.doctorId;
  const doctorId = own ? ownId ?? undefined : search.get("doctorId") || desk.doctorId || undefined;
  const initialPhone = search.get("phone") || undefined;
  const preferPatientId = search.get("patientId");
  // Solo doctor: "See now" takes the patient straight into the room, then opens the consultation.
  const seeNow = search.get("seeNow") === "1" && (own || session.data?.role === "owner") && canUse(session.data, "doctorDesk");
  const clinic = session.data?.clinic;

  const roster = useMemo(() => (doctors.data ?? []).filter(d => !own || d.id === ownId), [doctors.data, own, ownId]);

  return (
    <Page className="flex h-full min-h-0 w-full max-w-none flex-1 flex-col gap-0 overflow-hidden p-2">
      <h1 className="sr-only">{seeNow ? "See a walk-in now" : "Register walk-in"}</h1>
      <WalkInForm
        active
        layout="page"
        doctors={roster}
        defaultDoctorId={doctorId}
        initialPhone={initialPhone}
        preferPatientId={preferPatientId}
        seeNow={seeNow}
        onCreated={(card, doctorName) => {
          if (seeNow) {
            router.push("/app/doctor");
            return;
          }
          setReceipt({ card, doctorName });
        }}
      />

      {receipt ? (
        <ThermalReceiptModal
          card={receipt.card}
          doctorName={receipt.doctorName}
          doctorId={receipt.card.doctorId || doctorId}
          clinicName={clinic?.name}
          clinicSlug={clinic?.slug}
          clinicAddress={clinic?.address}
          clinicPhone={clinic?.phone}
          timezone={clinic?.timezone}
          onClose={() => {
            setReceipt(null);
            router.push("/app/queue");
          }}
        />
      ) : null}
    </Page>
  );
}
