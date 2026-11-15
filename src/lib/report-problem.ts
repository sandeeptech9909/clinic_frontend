"use client";

import { api } from "@/api/client";

type Problem = { kind: "crash" | "response" | "hidden-message"; message: string; detail?: string };

const sent = new Map<string, number>();
const REPEAT_MS = 5 * 60_000;
const MAX_PER_PAGE_LOAD = 15;
let total = 0;

/**
 * Sends a technical problem to ClinicTurn's developers (the admin inbox), never to the screen.
 * Quiet and best effort: the same problem once in five minutes, a few per page load at most.
 */
export function reportProblem(problem: Problem) {
  if (typeof window === "undefined") return;
  const message = problem.message.slice(0, 500).trim();
  if (!message) return;
  const key = `${problem.kind}|${message}`;
  const now = Date.now();
  if ((sent.get(key) ?? 0) > now - REPEAT_MS || total >= MAX_PER_PAGE_LOAD) return;
  sent.set(key, now);
  total += 1;
  void api
    .post("/client-errors", {
      kind: problem.kind,
      where: window.location.pathname.slice(0, 200),
      message,
      detail: problem.detail?.slice(0, 1500),
    })
    .catch(() => undefined);
}
