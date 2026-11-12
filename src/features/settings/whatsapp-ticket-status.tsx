"use client";

import { clinicWhatsAppTemplatesQuery } from "@/api/settings/settings.api";
import { cn } from "@/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { findBookingTemplateRow, templateStatusInfo } from "./whatsapp-template-status";

/**
 * Tells the desk whether the booking confirmation template is Registered with Meta,
 * so they know if the WhatsApp ticket will actually go out.
 */
export function WhatsAppTicketStatus({
  className,
  showRegistered = true,
}: {
  className?: string;
  /** Show the subtle "registered" line when all is well. */
  showRegistered?: boolean;
}) {
  const templates = useQuery({ ...clinicWhatsAppTemplatesQuery, staleTime: 60_000 });
  const list = templates.data;
  // Unknown state (loading, error, or Meta not connected): say nothing rather than guess.
  if (!list || !list.connected) return null;

  const row = findBookingTemplateRow(list.templates);
  if (!row) return null;
  const info = templateStatusInfo(row.status);

  if (!info.registered) {
    return (
      <p className={cn("flex items-start gap-1.5 text-[11px] leading-snug text-warning", className)} role="status">
        <AlertTriangle className="mt-0.5 size-3 shrink-0" />
        <span>
          WhatsApp ticket template not registered with Meta yet — tickets will not send until Registered.
        </span>
      </p>
    );
  }
  if (!showRegistered) return null;
  return (
    <p className={cn("flex items-center gap-1.5 text-[11px] text-success", className)}>
      <CheckCircle2 className="size-3 shrink-0" />
      Ticket template registered
    </p>
  );
}
