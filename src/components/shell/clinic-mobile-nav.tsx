"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { canUse, type Permission } from "@/lib/permissions";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays, LayoutDashboard, LayoutList, Menu, Stethoscope, Users, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const itemClass =
  "flex min-h-[47px] flex-col items-center justify-center gap-1 rounded-xl border-0 bg-transparent px-1 py-1.5 text-[10px] font-medium text-muted-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-[current=page]:bg-primary/10 aria-[current=page]:font-semibold aria-[current=page]:text-primary";

type Item = { href: string; label: string; icon: LucideIcon; permission?: Permission };

/** A doctor's day starts at their desk; the front desk's at the queue and bookings. */
const DOCTOR: Item[] = [
  { href: "/app/doctor", label: "My desk", icon: Stethoscope, permission: "doctorDesk" },
  { href: "/app/queue", label: "Queue", icon: LayoutList, permission: "queue" },
  { href: "/app/patients", label: "Patients", icon: Users, permission: "patients" },
  { href: "/app/appointments", label: "Bookings", icon: CalendarDays, permission: "queue" },
];

const DESK: Item[] = [
  { href: "/app/queue", label: "Queue", icon: LayoutList, permission: "queue" },
  { href: "/app/appointments", label: "Bookings", icon: CalendarDays, permission: "queue" },
  { href: "/app/patients", label: "Patients", icon: Users, permission: "patients" },
  { href: "/app/doctor", label: "Doctor desk", icon: Stethoscope, permission: "doctorDesk" },
];

/**
 * The phone's bottom bar: home, the three most used pages this login may open (the owner's
 * Access switches decide), and More for the rest. Never a page the login cannot open.
 */
export function ClinicMobileNav({ onMenu }: { onMenu: () => void }) {
  const pathname = usePathname();
  const session = useQuery(sessionQuery);
  if (!session.data) return null;
  const isLab = session.data.clinic?.kind === "lab";
  const candidates = (session.data.role === "doctor" ? DOCTOR : DESK).filter((item) => !(isLab && item.href === "/app/doctor"));
  const allowed = candidates.filter((item) => !item.permission || canUse(session.data, item.permission));
  const links: Item[] = [{ href: "/app", label: "Overview", icon: LayoutDashboard }, ...allowed.slice(0, 3)];
  return (
    <nav
      className="relative z-30 grid shrink-0 border-t border-border bg-card px-2.5 pt-2 pb-[max(7px,env(safe-area-inset-bottom))] md:hidden print:hidden"
      style={{ gridTemplateColumns: `repeat(${links.length + 1}, minmax(0, 1fr))` }}
      aria-label="Quick clinic navigation"
    >
      {links.map((link) => {
        const selected = link.href === "/app" ? pathname === "/app" : pathname.startsWith(link.href);
        return (
          <Link className={itemClass} href={link.href} key={link.href} aria-current={selected ? "page" : undefined}>
            <link.icon size={18} />
            <span className="truncate">{link.label}</span>
          </Link>
        );
      })}
      <button className={itemClass} type="button" onClick={onMenu} aria-label="Open all clinic pages">
        <Menu size={18} />
        <span>More</span>
      </button>
    </nav>
  );
}
