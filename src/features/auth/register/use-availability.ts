"use client";

import { registerAvailability } from "@/api/auth/auth.api";
import { useEffect, useState } from "react";

export type FieldCheck = { state: "idle" | "checking" | "free" | "taken" | "error"; suggestion?: string | null };

/** Checks a booking code or mobile while the person types, half a second after they stop. */
export function useAvailability(kind: "slug" | "phone", value: string, ready: boolean): FieldCheck {
  const [check, setCheck] = useState<FieldCheck>({ state: "idle" });

  useEffect(() => {
    if (!ready) {
      setCheck({ state: "idle" });
      return;
    }
    let cancelled = false;
    setCheck({ state: "checking" });
    const timer = window.setTimeout(() => {
      registerAvailability(kind === "slug" ? { slug: value } : { phone: value })
        .then((result) => {
          if (cancelled) return;
          if (kind === "slug") {
            if (!result.slug) return setCheck({ state: "error" });
            setCheck({ state: result.slug.available ? "free" : "taken", suggestion: result.slug.suggestion });
            return;
          }
          if (!result.phone) return setCheck({ state: "error" });
          setCheck({ state: result.phone.available ? "free" : "taken" });
        })
        .catch(() => {
          // The final submit checks again, so a failed lookup only hides the hint.
          if (!cancelled) setCheck({ state: "error" });
        });
    }, 500);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [kind, value, ready]);

  return check;
}
