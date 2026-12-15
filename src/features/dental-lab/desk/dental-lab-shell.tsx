"use client";

import { compactPanels, fixedWorkspace, scrollingWorkspace, workspaceFrame } from "@/components/shell/workspace-layout";
import {apiRequest} from "@/api/client";
import {z} from "zod";
import { sessionQuery } from "@/api/auth/auth.api";
import { SIGN_OUT_FAILED, signOutOnServer } from "@/api/client";
import { toast } from "@/components/ui/toaster";
import { ClinicTurnLogo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { useShell } from "@/components/shell/use-shell";
import { homeFor, mayOpenPage } from "@/lib/account-pages";
import { useClinicClockLabel } from "@/lib/clinic-clock";
import { cn } from "@/lib/utils";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BarChart3,
  Building2,
  ChevronDown,
  ClipboardList,
  Clock3,
  IndianRupee,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  ReceiptIndianRupee,
  Settings,
  Users,
  Truck,
  X,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { LabOrdersBell } from "./lab-orders-bell";
import { WaitingAdminApproval } from "./waiting-admin-approval";

type LabLink = { href: string; label: string; icon: LucideIcon; owner: boolean };

// The same groups and look as a clinic's sidebar: work first, then money, then the lab itself.
const SECTIONS: Array<{ label: string; links: LabLink[] }> = [
  {
    label: "Orders",
    links: [
      { href: "/dental-lab/dashboard", label: "Dashboard", icon: LayoutDashboard, owner: false },
      { href: "/dental-lab/work", label: "Work board", icon: ClipboardList, owner:false },
      { href: "/dental-lab/cases", label: "Orders", icon: ClipboardList, owner: false },
      { href: "/dental-lab/deliveries", label: "Deliveries", icon: Truck, owner: false },
      { href: "/dental-lab/clinics", label: "Clinics", icon: Building2, owner: false },
      { href: "/dental-lab/prices", label: "Price list", icon: IndianRupee, owner: false },
    ],
  },
  {
    label: "Money",
    links: [
      { href: "/dental-lab/invoices", label: "Invoices", icon: ReceiptIndianRupee, owner: true },
      { href: "/dental-lab/revenue", label: "Revenue", icon: BarChart3, owner: true },
    ],
  },
  { label: "Lab", links: [{ href: "/dental-lab/team", label: "Team", icon: Users, owner: true }] },
];
const SETTINGS: LabLink = { href: "/dental-lab/settings", label: "Settings", icon: Settings, owner: true };
const ALL = [...SECTIONS.flatMap((section) => section.links), SETTINGS];

const isActive = (href: string, pathname: string) => pathname === href || pathname.startsWith(`${href}/`);

/** The dental lab's own desk, built like a clinic's (sidebar, header, page area) but with nothing of a clinic's. */
export function DentalLabShell({ children }: { children: ReactNode }) {
  const session = useQuery(sessionQuery);
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const { collapsed, toggle } = useShell();
  const clinic = session.data?.clinic;
  const kind = clinic?.kind;
  const owner = session.data?.role === "owner";
  const timezone = clinic?.timezone || "Asia/Kolkata";
  const [clockReady,setClockReady]=useState(false);
  useEffect(()=>setClockReady(true),[]);
  const clock = useClinicClockLabel(timezone, clinic?.dateFormat || "DD/MM/YYYY");
  // Only a dental lab opens these pages: a clinic or a diagnostic lab goes back to its own desk.
  const notHere = Boolean(kind) && !mayOpenPage(kind, pathname);
  const labName = clinic?.name ?? "Dental lab";
  const staffName = session.data?.name ?? "";
  const roleQuery=useQuery({queryKey:["dental-lab","my-role",session.data?.email],enabled:kind==="dental_lab"&&!owner,queryFn:()=>apiRequest({url:"/dental-lab/my-role"},z.object({role:z.string()})),refetchInterval:30000});
  const role=owner?"owner":roleQuery.data?.role??session.data?.dentalRole;
  const visible=(href:string)=>owner || href==="/dental-lab/work" || (role==="accounts"
    ? /^\/dental-lab\/(invoices|revenue)(\/|$)/.test(href)
    : (role==="manager"||role==="reception"&&!href.startsWith("/dental-lab/deliveries"))&&!/^\/dental-lab\/(invoices|revenue|settings|team)(\/|$)/.test(href));
  const denied=role && !visible(pathname);
  useEffect(()=>{if(denied&&!notHere)router.replace("/dental-lab/work")},[denied,notHere,router]);
  const pageTitle = [...ALL].sort((x, y) => y.href.length - x.href.length).find((link) => isActive(link.href, pathname))?.label ?? "Dental lab";
  const plan = clinic?.subscriptionStatus === "trialing" ? "Free trial" : clinic?.subscriptionStatus === "active" ? "Dental Lab plan" : "Plan ended";
  const waitingApproval = clinic?.requiresAdminApproval === true;

  useEffect(() => {
    if (notHere) router.replace(homeFor(kind));
  }, [notHere, kind, router]);
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (notHere || !labName) return;
    const next = `${labName} — ${pageTitle}`;
    const apply = () => {
      if (document.title !== next) document.title = next;
    };
    apply();
    const interval = window.setInterval(apply, 200);
    const stop = window.setTimeout(() => window.clearInterval(interval), 1200);
    return () => {
      window.clearInterval(interval);
      window.clearTimeout(stop);
    };
  }, [notHere, labName, pageTitle]);

  if (notHere) return null;

  if (waitingApproval) {
    return (
      <WaitingAdminApproval
        labName={labName}
        ownerName={staffName}
        ownerEmail={session.data?.email}
        contact={clinic?.approvalContact}
        canEditProfile={owner}
      />
    );
  }

  async function signOut() {
    try {
      await signOutOnServer();
    } catch {
      toast.error(SIGN_OUT_FAILED);
      return;
    }
    queryClient.clear();
    router.replace("/login");
  }

  return (
    <div className="clinic-app flex h-dvh max-h-dvh min-h-0 w-full flex-1 overflow-hidden bg-background font-sans [&_button:focus-visible]:outline-2 [&_button:focus-visible]:outline-offset-2 [&_button:focus-visible]:outline-ring [&_input]:min-w-0 [&_input]:max-w-full [&_select]:min-w-0 [&_select]:max-w-full [&_textarea]:min-w-0 [&_textarea]:max-w-full print:h-auto print:overflow-visible">
      <aside
        aria-label="Dental lab navigation"
        className={cn(
          "clinic-sidebar fixed inset-y-0 left-0 z-50 flex h-dvh w-[min(272px,calc(100vw-44px))] flex-col overflow-hidden border-r border-sidebar-border bg-sidebar pb-[env(safe-area-inset-bottom)] text-sidebar-foreground transition-[transform,width] duration-200 ease-out md:visible md:static md:z-auto md:translate-x-0 md:pb-0 print:hidden",
          open ? "visible translate-x-0" : "invisible -translate-x-full",
          collapsed ? "md:w-[68px]" : "md:w-[232px]",
        )}
      >
        <div className={cn("flex h-16 shrink-0 items-center gap-2 border-b border-sidebar-border px-3", collapsed && "md:flex-col md:justify-center md:gap-1.5 md:px-2")}>
          <Link
            href="/dental-lab/dashboard"
            aria-label={labName}
            title={labName}
            className={cn("flex min-w-0 flex-1 items-center gap-2.5 overflow-hidden", collapsed && "md:flex-none md:justify-center")}
          >
            {clinic?.logoUrl ? (
              <img src={clinic.logoUrl} alt={labName} className="size-9 shrink-0 rounded-xl border border-border bg-card object-contain p-0.5" />
            ) : (
              <ClinicTurnLogo className="grid size-9 shrink-0 place-items-center rounded-xl bg-linear-to-br from-emerald-600 via-teal-600 to-cyan-700 text-white shadow-brand" iconClassName="size-7" />
            )}
            <span className={cn("min-w-0", collapsed && "md:hidden")}>
              <span className="block truncate text-[14px] leading-tight font-semibold tracking-[-0.02em]">{labName}</span>
              <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">Dental Lab · {plan}</span>
            </span>
          </Link>
          <button
            type="button"
            onClick={toggle}
            aria-label={collapsed ? "Open sidebar" : "Collapse sidebar"}
            title={collapsed ? "Open sidebar" : "Collapse sidebar"}
            className="hidden size-8 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground md:grid"
          >
            {collapsed ? <PanelLeftOpen className="size-[17px]" /> : <PanelLeftClose className="size-[17px]" />}
          </button>
          <button type="button" className="grid size-9 place-items-center rounded-lg text-muted-foreground hover:bg-muted md:hidden" aria-label="Close menu" onClick={() => setOpen(false)}>
            <X className="size-4" />
          </button>
        </div>

        <nav aria-label="Dental lab pages" className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto px-2.5 py-2.5 [scrollbar-width:thin]">
          {SECTIONS.map((section) => {
            const links = section.links.filter((link) => visible(link.href));
            if (!links.length) return null;
            return (
              <div key={section.label} className="flex flex-col gap-px">
                <p className={cn("px-2.5 pb-1 text-[10.5px] font-semibold tracking-[0.08em] text-muted-foreground/75 uppercase", collapsed && "md:hidden")}>
                  {section.label}
                </p>
                {collapsed ? <span className="mx-auto my-1 hidden h-px w-6 bg-border md:block" aria-hidden /> : null}
                {links.map((link) => (
                  <NavItem key={link.href} link={link} active={isActive(link.href, pathname)} collapsed={collapsed} />
                ))}
              </div>
            );
          })}
        </nav>

        <div className="shrink-0 border-t border-sidebar-border px-2.5 py-2">
          {owner ? <NavItem link={SETTINGS} active={isActive(SETTINGS.href, pathname)} collapsed={collapsed} /> : null}
          <div className={cn("mt-1.5 flex items-center gap-2.5 rounded-xl px-1.5 py-1", collapsed && "md:justify-center md:px-0")}>
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-linear-to-br from-primary to-[oklch(0.42_0.08_195)] text-[12px] font-bold text-primary-foreground" aria-hidden title={staffName}>
              {staffName.slice(0, 1).toUpperCase()}
            </span>
            <span className={cn("min-w-0 flex-1", collapsed && "md:hidden")}>
              <span className="block truncate text-[12.5px] leading-tight font-semibold">{staffName}</span>
              <span className="block truncate text-[11px] text-muted-foreground">{owner ? "Owner" : role}</span>
            </span>
          </div>
        </div>
      </aside>
      {open ? <button type="button" aria-label="Close menu" className="fixed inset-0 z-40 bg-foreground/40 md:hidden" onClick={() => setOpen(false)} /> : null}

      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <header className="sticky top-0 z-30 flex h-16 w-full shrink-0 items-center border-b border-border/70 bg-card/90 backdrop-blur-xl supports-[backdrop-filter]:bg-card/80 print:hidden">
          <div className="flex h-full w-full min-w-0 items-center justify-between gap-2 px-3 sm:gap-3 sm:px-5">
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <button className="grid size-9 shrink-0 place-items-center rounded-xl border border-border text-foreground hover:bg-muted md:hidden" type="button" aria-label="Open navigation menu" onClick={() => setOpen(true)}>
                <Menu className="size-4" />
              </button>
              <div className="min-w-0">
                <p className="truncate text-[17px] leading-tight font-semibold tracking-[-0.02em] text-foreground sm:text-lg">{pageTitle}</p>
                <p className="hidden truncate text-[11.5px] text-muted-foreground sm:block">
                  {labName}
                  {clinic?.city ? ` · ${clinic.city}` : ""}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
              <div className="hidden items-center gap-2 rounded-xl border border-border/70 bg-background px-3 py-2 lg:flex" title={`Lab time (${timezone})`}>
                <Clock3 className="size-3.5 text-primary" />
                <p className="text-xs tabular-nums text-foreground">
                  <span className="font-semibold">{clockReady?clock.time:"—"}</span>
                  <span className="text-muted-foreground">
                    {" · "}
                    {clockReady?clock.date:"—"}
                  </span>
                </p>
              </div>
              {(owner||role==="manager"||role==="reception")&&<LabOrdersBell />}
              <LabProfileMenu staffName={staffName} owner={owner} labName={labName} onSignOut={signOut} />
            </div>
          </div>
        </header>
        <div
          data-app-scroll
          className={cn(
            workspaceFrame,
            compactPanels,
            pathname === "/dental-lab/cases" ||
            pathname === "/dental-lab/deliveries" ||
            pathname === "/dental-lab/search" ||
            pathname === "/dental-lab/clinics" ||
            pathname === "/dental-lab/prices" ||
            pathname === "/dental-lab/invoices" ||
            pathname === "/dental-lab/team" ||
            pathname.startsWith("/dental-lab/settings")
              ? fixedWorkspace
              : scrollingWorkspace,
          )}
        >
          {roleQuery.isError&&!owner?<Button onClick={()=>void roleQuery.refetch()}>Retry opening desk</Button>:role&&!denied?children:null}
        </div>
      </div>
    </div>
  );
}

function NavItem({ link, active, collapsed }: { link: LabLink; active: boolean; collapsed: boolean }) {
  const Icon = link.icon;
  return (
    <Link
      href={link.href}
      aria-current={active ? "page" : undefined}
      title={link.label}
      className={cn(
        "group/nav relative flex min-h-10 items-center gap-2.5 rounded-lg px-2.5 text-[13.5px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring md:min-h-8 md:text-[13px]",
        collapsed && "md:justify-center md:px-0",
        active ? "bg-primary/10 font-semibold text-primary" : "text-foreground/70 hover:bg-muted hover:text-foreground",
      )}
    >
      {active ? <span aria-hidden className="absolute inset-y-1.5 -left-2.5 w-[3px] rounded-r-full bg-primary" /> : null}
      <Icon className={cn("size-4 shrink-0", active ? "text-primary" : "text-muted-foreground group-hover/nav:text-foreground")} />
      <span className={cn("truncate", collapsed && "md:hidden")}>{link.label}</span>
    </Link>
  );
}

function LabProfileMenu({ staffName, owner, labName, onSignOut }: { staffName: string; owner: boolean; labName: string; onSignOut: () => void }) {
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onMouse = (event: MouseEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onMouse);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onMouse);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Profile menu"
        className="flex items-center gap-2 rounded-xl p-1 transition-colors hover:bg-muted md:pr-2"
      >
        <span className="grid size-8 place-items-center rounded-full bg-linear-to-br from-primary to-[oklch(0.42_0.08_195)] text-[12px] font-bold text-primary-foreground">
          {staffName.slice(0, 1).toUpperCase()}
        </span>
        <span className="hidden max-w-32 min-w-0 text-left xl:block">
          <span className="block truncate text-[12.5px] leading-tight font-semibold">{staffName}</span>
          <span className="block truncate text-[11px] text-muted-foreground">{owner ? "Owner" : "Lab staff"}</span>
        </span>
        <ChevronDown className={cn("hidden size-3.5 text-muted-foreground transition-transform md:block", open && "rotate-180")} />
      </button>
      {open ? (
        <div role="menu" className="absolute top-full right-0 z-50 mt-2 w-60 overflow-hidden rounded-2xl border border-border/70 bg-popover p-1.5 shadow-pop">
          <div className="px-2.5 py-2">
            <p className="truncate text-sm font-semibold">{staffName}</p>
            <p className="truncate text-xs text-muted-foreground">
              {owner ? "Owner" : "Lab staff"} · {labName}
            </p>
          </div>
          {owner ? (
            <>
              <div className="my-1 h-px bg-border/70" />
              <Link role="menuitem" href="/dental-lab/settings" onClick={() => setOpen(false)} className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium text-foreground/80 hover:bg-muted hover:text-foreground">
                <Settings className="size-4 text-muted-foreground" />
                Settings
              </Link>
            </>
          ) : null}
          <div className="my-1 h-px bg-border/70" />
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              setConfirming(true);
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium text-destructive hover:bg-destructive/8"
          >
            <LogOut className="size-4" />
            Sign out
          </button>
        </div>
      ) : null}
      <Modal open={confirming} title="Sign out of desk?" description={`Leave ${labName}? You can sign back in anytime.`} onClose={() => setConfirming(false)}>
        <div className="mt-2 flex flex-col gap-2.5 sm:flex-row sm:justify-end">
          <Button variant="outline" type="button" onClick={() => setConfirming(false)}>
            Stay signed in
          </Button>
          <Button
            variant="destructive"
            type="button"
            onClick={() => {
              setConfirming(false);
              onSignOut();
            }}
          >
            Sign out
          </Button>
        </div>
      </Modal>
    </div>
  );
}
