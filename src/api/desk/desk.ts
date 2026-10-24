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

export function useSelectedDoctor(lockedId: string | null, fallbackId: string) {
  const { desk, ready, setDesk } = useDesk();

  useEffect(() => {
    if (!ready) return;
    const next = lockedId || desk.doctorId || fallbackId;
    if (next && next !== desk.doctorId) setDesk({ doctorId: next });
  }, [ready, lockedId, fallbackId, desk.doctorId, setDesk]);

  return {
    doctorId: lockedId || desk.doctorId || fallbackId,
    date: desk.date,
    setDoctorId: (doctorId: string) => setDesk({ doctorId }),
    setDate: (date: string) => setDesk({ date }),
  };
}
