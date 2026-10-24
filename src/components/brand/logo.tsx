import { cn } from "@/lib/utils";

/** A rounded C pairs with a compact T: a custom ClinicTurn monogram. */
export function ClinicTurnLogo({
  className = "size-10",
  iconClassName = "size-8",
}: {
  className?: string;
  iconClassName?: string;
}) {
  return (
    <span
      className={cn("grid shrink-0 select-none place-items-center text-white", className)}
      style={{ background: "#0d9488", borderRadius: "28%", boxShadow: "none" }}
    >
      <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className={iconClassName}>
        <path d="M36 17H29a15 15 0 0 0 0 30h5M34 27h19M44 27v19" stroke="currentColor" strokeWidth="7.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}
