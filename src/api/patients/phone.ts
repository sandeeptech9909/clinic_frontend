"use client";

import { revealPatient } from "@/api/patients/patients.api";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

export function revealedPhoneKey(patientId: string) {
  return ["patients", "phone", patientId] as const;
}

export function useRevealedPhone(patientId: string) {
  const queryClient = useQueryClient();
  const phone = useQuery({
    queryKey: revealedPhoneKey(patientId),
    queryFn: () => revealPatient(patientId),
    enabled: false,
    staleTime: Infinity,
  });
  const reveal = useMutation({
    mutationFn: () => revealPatient(patientId),
    onSuccess: (result) => {
      queryClient.setQueryData(revealedPhoneKey(patientId), result);
    },
  });
  return { phone: phone.data?.phone, reveal };
}
