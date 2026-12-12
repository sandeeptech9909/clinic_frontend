"use client";

import { labCasesQuery } from "@/api/dental-lab/dental-lab.api";
import { cn } from "@/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { Bell } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

/** Header bell: new clinic orders waiting to be checked and accepted. */
export function LabOrdersBell() {
  const cases = useQuery(labCasesQuery());
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const newOrders = (cases.data?.cases ?? []).filter((row) => row.status === "placed");
  const count = newOrders.length;
  const preview = newOrders.slice(0, 6);

  useEffect(() => {
    function onDoc(event: MouseEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  return (
    <div className="relative" ref={root}>
      <button
        type="button"
        aria-label={count > 0 ? `${count} new orders from clinics` : "Notifications"}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="relative grid size-9 place-items-center rounded-xl border border-border text-foreground hover:bg-muted"
      >
        <Bell className="size-4" />
        {count > 0 ? (
          <span className="absolute -top-1 -right-1 grid min-w-4 place-items-center rounded-full bg-primary px-1 text-[10px] leading-4 font-bold text-primary-foreground">
            {count > 9 ? "9+" : count}
          </span>
        ) : null}
      </button>
      {open ? (
        <div className="absolute right-0 z-50 mt-2 w-[min(320px,calc(100vw-24px))] overflow-hidden rounded-xl border border-border bg-card shadow-lg">
          <div className="flex items-center justify-between border-b border-border px-3 py-2">
            <p className="text-xs font-semibold">Orders to accept</p>
            <Link href="/dental-lab/cases?view=new" onClick={() => setOpen(false)} className="text-[11px] font-medium text-primary hover:underline">
              Review all
            </Link>
          </div>
          {preview.length === 0 ? (
            <p className="px-3 py-8 text-center text-xs text-muted-foreground">Nothing to accept from clinics.</p>
          ) : (
            <ul className="max-h-80 overflow-auto">
              {preview.map((row) => (
                <li key={row.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      router.push(`/dental-lab/cases/${row.id}`);
                    }}
                    className={cn("flex w-full flex-col gap-0.5 px-3 py-2.5 text-left hover:bg-muted/60")}
                  >
                    <span className="truncate text-xs font-semibold">
                      {row.orderId ?? `#${row.caseNo}`} · {row.clientName}
                    </span>
                    <span className="truncate text-[11px] text-muted-foreground">
                      {[row.workName, `ref ${row.patientName}`].filter(Boolean).join(" · ")}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {count > 0 ? (
            <div className="border-t border-border px-3 py-2">
              <Link
                href="/dental-lab/cases?view=new"
                onClick={() => setOpen(false)}
                className="flex h-8 items-center justify-center rounded-lg bg-primary text-xs font-semibold text-primary-foreground hover:bg-primary/92"
              >
                Check and accept · {count}
              </Link>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
