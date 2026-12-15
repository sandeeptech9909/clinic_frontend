"use client";

import { sessionQuery, type Session } from "@/api/auth/auth.api";
import { isSoloOwner } from "@/lib/roles";
import { doctorsQuery } from "@/api/doctors/doctors.api";
import { canUse, type Permission } from "@/lib/permissions";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays, LayoutDashboard, LayoutList, Menu, Stethoscope, Users, UserPlus, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const itemClass =
  "flex min-h-[47px] flex-col items-center justify-center gap-1 rounded-xl border-0 bg-transparent px-1 py-1.5 text-[10px] font-medium text-muted-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-[current=page]:bg-primary/10 aria-[current=page]:font-semibold aria-[current=page]:text-primary";

type Item = { href: string; label: string; icon: LucideIcon; permission?: Permission };

const queue: Item = { href: "/app/queue", label: "Queue", icon: LayoutList, permission: "queue" };
const patients: Item = { href: "/app/patients", label: "Patients", icon: Users, permission: "patients" };
const bookings: Item = { href: "/app/appointments", label: "Bookings", icon: CalendarDays, permission: "queue" };
const desk: Item = { href: "/app/doctor", label: "Doctor desk", icon: Stethoscope, permission: "doctorDesk" };
const walkIn: Item = { href: "/app/walk-in", label: "Walk-in", icon: UserPlus, permission: "queue" };

export function mobileLinks(session: Session, soloOwner: boolean) {
  const isLab = session.clinic?.kind === "lab";
  const { role, soloDesk } = session;
  const solo = role === "doctor" ? soloDesk : soloOwner;
  const myDesk = { ...desk, label: "My desk" };
  const candidates = isLab ? [queue, bookings, patients]
    : solo ? [myDesk, walkIn, queue, patients]
    : role === "doctor" ? [myDesk, queue, patients, bookings]
    : role === "receptionist" ? [queue, walkIn, bookings, patients, desk]
    : [queue, bookings, patients, desk];
  const allowed = candidates.filter((item) => !item.permission || canUse(session, item.permission));
  const links: Item[] = [{ href: "/app", label: "Dashboard", icon: LayoutDashboard }, ...allowed.slice(0, 3)];
  return links;
}

/**
 * The phone's bottom bar: home, the three most used pages this login may open (the owner's
 * Access switches decide), and More for the rest. Never a page the login cannot open.
 */
export function ClinicMobileNav({ onMenu }: { onMenu: () => void }) {
  const pathname = usePathname();
  const session = useQuery(sessionQuery);
  const doctors = useQuery(doctorsQuery);
  if (!session.data) return null;
  const links = mobileLinks(session.data, isSoloOwner(session.data, doctors.data));
  return (
    <nav
      className="relative z-30 grid shrink-0 border-t border-border bg-card px-2.5 pt-2 pb-[max(7px,env(safe-area-inset-bottom))] md:hidden print:hidden"
      style={{ gridTemplateColumns: `repeat(${links.length + 1}, minmax(0, 1fr))` }}
      aria-label="Quick clinic navigation"
    >
      {links.map((link) => {
        const selected = link.href === "/app" ? pathname === "/app" : pathname === link.href || pathname.startsWith(link.href + "/");
        return (
          <Link className={itemClass} href={link.href} key={link.href} aria-label={pathname === "/app/queue" && link.href === "/app/walk-in" ? "Add walk-in patient" : undefined} aria-current={selected ? "page" : undefined}>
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
