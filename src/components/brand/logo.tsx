import { cn } from "@/lib/utils";

/** Four care paths form a medical cross and a clockwise patient-flow mark. */
export function ClinicTurnLogo({ className = "size-10", iconClassName = "size-8" }: { className?: string; iconClassName?: string }) {
  return <span className={cn("grid shrink-0 select-none place-items-center text-white", className)} style={{ background: "#0f766e", borderRadius: "28%" }}>
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className={iconClassName}>
      <path d="M27 10h10v17h17v10H37v17H27V37H10V27h17V10Z" fill="currentColor"/>
      <path d="M43 10h11v11M54 10 42 22" stroke="#9af3d4" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M21 54H10V43M10 54l12-12" stroke="#9af3d4" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  </span>;
}
