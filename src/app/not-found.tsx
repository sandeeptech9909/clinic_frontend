import Link from "next/link";
import { ArrowLeft, Stethoscope } from "lucide-react";

export const instant = false;

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center bg-gradient-to-b from-background via-background to-primary/[0.04]">
      <div className="grid size-14 place-items-center rounded-2xl bg-primary/10 text-primary shadow-xs ring-1 ring-primary/20">
        <Stethoscope className="size-7" />
      </div>
      <h1 className="font-sans text-2xl font-bold tracking-tight text-foreground sm:text-3xl">Page Not Found</h1>
      <p className="max-w-md text-sm text-muted-foreground leading-relaxed">
        This desk route or consultation page does not exist or has been moved.
      </p>
      <div className="mt-2 flex items-center gap-3">
        <Link
          href="/app"
          className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow-brand transition-all hover:bg-primary/90"
        >
          <ArrowLeft className="size-3.5" />
          <span>Return to Clinic Desk</span>
        </Link>
      </div>
    </div>
  );
}
