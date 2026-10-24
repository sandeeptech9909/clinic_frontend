"use client";
import { sessionQuery } from "@/api/auth/auth.api";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays, LayoutDashboard, LayoutList, Menu, Stethoscope } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
const itemClass = "flex min-h-[47px] flex-col items-center justify-center gap-1 rounded-xl border-0 bg-transparent px-1 py-1.5 text-[10px] font-medium text-muted-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-[current=page]:bg-primary/10 aria-[current=page]:font-semibold aria-[current=page]:text-primary";
export function ClinicMobileNav({ onMenu }: { onMenu: () => void }) {
  const pathname = usePathname();
  const session = useQuery(sessionQuery);
  const doctor = session.data?.role === "doctor";
  const links = [
    { href: "/app", label: "Overview", icon: LayoutDashboard },
    { href: "/app/queue", label: "Queue", icon: LayoutList },
    doctor ? { href: "/app/doctor", label: "Doctor desk", icon: Stethoscope } : { href: "/app/appointments", label: "Bookings", icon: CalendarDays },
  ];
  if (!session.data) return null;
  return <nav className="relative z-30 grid shrink-0 grid-cols-4 border-t border-border bg-card px-2.5 pt-2 pb-[max(7px,env(safe-area-inset-bottom))] md:hidden print:hidden" aria-label="Quick clinic navigation">{links.map(link=>{const selected=link.href==="/app"?pathname==="/app":pathname.startsWith(link.href);return <Link className={itemClass} href={link.href} key={link.href} aria-current={selected?"page":undefined}><link.icon size={18}/><span>{link.label}</span></Link>})}<button className={itemClass} type="button" onClick={onMenu} aria-label="Open all clinic pages"><Menu size={18}/><span>More</span></button></nav>;
}
