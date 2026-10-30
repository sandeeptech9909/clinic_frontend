"use client";

import { useEffect, useState } from "react";

import { formatClinicLiveDate, formatClinicLiveTime, getClinicToday } from "@/lib/dates";

/** Live clinic clock — never reuse a module-level Date from an old tab session. */
export function useClinicNow(tickMs = 30_000): Date {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    setNow(new Date());
    const id = window.setInterval(() => setNow(new Date()), tickMs);
    function onVisible() {
      if (document.visibilityState === "visible") setNow(new Date());
    }
    function onFocus() {
      setNow(new Date());
    }
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onFocus);
    };
  }, [tickMs]);

  return now;
}

export function useClinicToday(timeZone = "Asia/Kolkata"): string {
  const now = useClinicNow();
  return getClinicToday(timeZone, now);
}

export function useClinicClockLabel(
  timeZone = "Asia/Kolkata",
  dateFormat: "DD/MM/YYYY" | "MM/DD/YYYY" = "DD/MM/YYYY",
) {
  const now = useClinicNow();
  return {
    now,
    time: formatClinicLiveTime(now, timeZone),
    date: formatClinicLiveDate(now, timeZone, dateFormat),
    today: getClinicToday(timeZone, now),
  };
}
