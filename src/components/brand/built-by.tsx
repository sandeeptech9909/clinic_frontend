import { cn } from "@/lib/utils";
import { ArrowUpRight, Phone } from "lucide-react";

export const CONTACT_EMAIL = "info@buildbysandeep.dev";
export const CONTACT_PHONE_DISPLAY = "+91 70969 86001";
export const CONTACT_PHONE_TEL = "tel:+917096986001";
export const BUILDER_URL = "https://buildbysandeep.dev";

export function BuiltByMark({ className, detailsClassName }: { className?: string; detailsClassName?: string }) {
  return (
    <a
      className={cn(
        "inline-flex items-center gap-2 rounded-full border border-[#d7e6df] bg-[#f7faf6] py-1 pr-3 pl-1 no-underline transition-colors hover:border-[#0d9488]",
        className,
      )}
      href={BUILDER_URL}
      target="_blank"
      rel="noreferrer"
      title="Built by Sandeep Prajapati"
      aria-label="Built by Sandeep Prajapati"
    >
      <span className="grid size-7 shrink-0 place-items-center rounded-full bg-[#0d9488] text-[10px] font-bold tracking-wide text-white" aria-hidden="true">SP</span>
      <span className={cn("text-left leading-tight", detailsClassName)}>
        <span className="block text-[9px] font-bold tracking-[0.14em] text-[#7f9470]">BUILT BY</span>
        <span className="block text-xs font-semibold text-[#153745]">Sandeep Prajapati</span>
      </span>
      <ArrowUpRight className={cn("size-3.5 shrink-0 text-[#0d9488]", detailsClassName)} aria-hidden="true" />
    </a>
  );
}

export function ContactPhone({ className }: { className?: string }) {
  return (
    <a className={cn("inline-flex items-center gap-1.5 font-semibold text-[#153745] no-underline hover:text-[#0d9488]", className)} href={CONTACT_PHONE_TEL}>
      <Phone className="size-3.5 text-[#0d9488]" aria-hidden="true" />
      {CONTACT_PHONE_DISPLAY}
    </a>
  );
}
