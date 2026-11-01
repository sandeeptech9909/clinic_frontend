"use client";

import { useDeskStore, type DeskSelection } from "@/stores/desk-store";
import { useCallback, useEffect, useRef } from "react";

import { getClinicToday, kolkataToday } from "@/lib/dates";

export type { DeskSelection };
export { getClinicToday, kolkataToday };

export function useDesk(timeZone = "Asia/Kolkata") {
  const doctorId = useDeskStore((s) => s.doctorId);
  const date = useDeskStore((s) => s.date);
  const setDeskStore = useDeskStore((s) => s.setDesk);

  const desk: DeskSelection = {
    doctorId,
    date: date || getClinicToday(timeZone),
  };

  const setDesk = useCallback(
    (patch: Partial<DeskSelection>) => {
      setDeskStore(patch);
    },
    [setDeskStore],
  );

  return { desk, ready: true as const, setDesk };
}

export function useSelectedDoctor(lockedId: string | null, fallbackId: string, timeZone = "Asia/Kolkata") {
  const { desk, setDesk } = useDesk(timeZone);
  const clinicToday = getClinicToday(timeZone);
  const previousTodayRef = useRef(clinicToday);

  useEffect(() => {
    const next = lockedId || desk.doctorId || fallbackId;
    const patch: Partial<DeskSelection> = {};
    if (next && next !== desk.doctorId) patch.doctorId = next;
    if (!desk.date) patch.date = clinicToday;
    if (Object.keys(patch).length > 0) setDesk(patch);
  }, [lockedId, fallbackId, desk.doctorId, desk.date, clinicToday, setDesk]);

  // Overnight only: if desk was left on the previous "today", roll forward once.
  // Past dates stay selectable for queue history.
  useEffect(() => {
    if (previousTodayRef.current === clinicToday) return;
    const previousToday = previousTodayRef.current;
    previousTodayRef.current = clinicToday;
    if (desk.date === previousToday) setDesk({ date: clinicToday });
  }, [clinicToday, desk.date, setDesk]);

  return {
    doctorId: lockedId || desk.doctorId || fallbackId,
    date: desk.date || clinicToday,
    setDoctorId: (doctorId: string) => setDesk({ doctorId }),
    setDate: (date: string) => setDesk({ date }),
  };
}
