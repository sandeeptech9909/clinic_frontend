"use client";

import { useDeskStore, type DeskSelection } from "@/stores/desk-store";
import { useCallback, useEffect } from "react";

import { getClinicToday, kolkataToday } from "@/lib/dates";

export type { DeskSelection };
export { getClinicToday, kolkataToday };

function emptyDesk(timeZone = "Asia/Kolkata"): DeskSelection {
  return { doctorId: "", date: getClinicToday(timeZone) };
}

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

  useEffect(() => {
    const next = lockedId || desk.doctorId || fallbackId;
    const patch: Partial<DeskSelection> = {};
    if (next && next !== desk.doctorId) patch.doctorId = next;
    // Roll the shared desk date forward when the clinic day changes.
    if (!desk.date || desk.date < clinicToday) patch.date = clinicToday;
    if (Object.keys(patch).length > 0) setDesk(patch);
  }, [lockedId, fallbackId, desk.doctorId, desk.date, clinicToday, setDesk]);

  return {
    doctorId: lockedId || desk.doctorId || fallbackId,
    date: desk.date && desk.date >= clinicToday ? desk.date : clinicToday,
    setDoctorId: (doctorId: string) => setDesk({ doctorId }),
    setDate: (date: string) => setDesk({ date }),
  };
}
