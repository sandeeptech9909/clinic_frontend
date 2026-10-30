"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect } from "react";

import { getClinicToday, kolkataToday } from "@/lib/dates";

export type DeskSelection = {
  doctorId: string;
  date: string;
};

export const deskKey = ["desk"] as const;

export { getClinicToday, kolkataToday };

function emptyDesk(timeZone = "Asia/Kolkata"): DeskSelection {
  return { doctorId: "", date: getClinicToday(timeZone) };
}

export function useDesk() {
  const queryClient = useQueryClient();
  const desk = useQuery({
    queryKey: deskKey,
    queryFn: () => queryClient.getQueryData<DeskSelection>(deskKey) ?? emptyDesk(),
    staleTime: Infinity,
    gcTime: Infinity,
  });

  const setDesk = useCallback(
    (patch: Partial<DeskSelection>) => {
      queryClient.setQueryData<DeskSelection>(deskKey, (current) => ({
        ...(current ?? queryClient.getQueryData<DeskSelection>(deskKey) ?? emptyDesk()),
        ...patch,
      }));
    },
    [queryClient],
  );

  return { desk: desk.data ?? emptyDesk(), ready: desk.isSuccess, setDesk };
}

export function useSelectedDoctor(lockedId: string | null, fallbackId: string, timeZone = "Asia/Kolkata") {
  const { desk, ready, setDesk } = useDesk();
  const clinicToday = getClinicToday(timeZone);

  useEffect(() => {
    if (!ready) return;
    const next = lockedId || desk.doctorId || fallbackId;
    const patch: Partial<DeskSelection> = {};
    if (next && next !== desk.doctorId) patch.doctorId = next;
    // Roll the shared desk date forward when the clinic day changes.
    if (!desk.date || desk.date < clinicToday) patch.date = clinicToday;
    if (Object.keys(patch).length > 0) setDesk(patch);
  }, [ready, lockedId, fallbackId, desk.doctorId, desk.date, clinicToday, setDesk]);

  return {
    doctorId: lockedId || desk.doctorId || fallbackId,
    date: desk.date && desk.date >= clinicToday ? desk.date : clinicToday,
    setDoctorId: (doctorId: string) => setDesk({ doctorId }),
    setDate: (date: string) => setDesk({ date }),
  };
}
