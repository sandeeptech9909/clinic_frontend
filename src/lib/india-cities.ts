"use client";

import { INDIAN_STATES } from "@/lib/india";
import { useEffect, useState } from "react";

type CityList = Record<string, readonly string[]>;

let loaded: CityList | null = null;

/** The full town list is large, so it downloads only when an address form opens, never with the page. */
async function loadCities() {
  loaded ??= (await import("./india-cities.generated")).CITIES_BY_STATE as CityList;
  return loaded;
}

function pick(list: CityList, state: string): readonly string[] {
  const key = INDIAN_STATES.find((name) => name.toLowerCase() === state.trim().toLowerCase());
  return key ? (list[key] ?? []) : [];
}

const NONE: readonly string[] = [];

/** Towns of a state, waiting for the list. Empty when it cannot be downloaded: a town can still be typed. */
export async function citiesForState(state: string): Promise<readonly string[]> {
  return loadCities().then((list) => pick(list, state), () => NONE);
}

/** Towns of the chosen state for an address form: `ready` is false while the list is still coming. */
export function useCities(state: string) {
  const [list, setList] = useState<CityList | null>(loaded);
  useEffect(() => {
    if (list) return;
    let open = true;
    loadCities().then(
      (next) => open && setList(next),
      () => open && setList({}),
    );
    return () => {
      open = false;
    };
  }, [list]);
  return { ready: list !== null, cities: list && state ? pick(list, state) : NONE };
}
