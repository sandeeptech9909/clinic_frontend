"use client";

import { sessionQuery } from "@/api/auth/auth.api";
import { useQuery } from "@tanstack/react-query";

/** Specialty tools; which ones a clinic sees comes from its specialties, and the owner can change it. */
export const CARE_TOOLS = [
  { key: "child", label: "Vaccines & growth", detail: "Child immunisation schedule from date of birth, reminders, and a growth chart.", for: "Paediatrics" },
  { key: "pregnancy", label: "Pregnancy tracker", detail: "Due date, week of pregnancy and scan windows, with reminders.", for: "Gynaecology & obstetrics" },
  { key: "plans", label: "Treatment plans", detail: "Sittings, money paid and balance, and a reminder before the next sitting.", for: "Dental, physio, skin, homeopathy, therapy" },
  { key: "readings", label: "Home readings", detail: "Patients send BP or sugar on WhatsApp; it joins their chart as a graph.", for: "Diabetes, BP, general physicians" },
  { key: "teleconsult", label: "Video consult", detail: "A video room for a visit in one tap; send the link to the patient on WhatsApp.", for: "Follow-ups: skin, mental health, diabetes, general" },
  { key: "insurance", label: "Insurance & claims", detail: "The patient's policy, TPA and cashless details, and each claim's status.", for: "Surgery, ortho, eye, gynae, cardio, ENT" },
  { key: "packages", label: "Packages & memberships", detail: "Sell a family health card or a course; the desk ticks off visits.", for: "Most clinics" },
  { key: "pharmacy", label: "Pharmacy stock", detail: "Medicines at your own counter: stock, sales, low stock and expiry.", for: "GP, children, homeopathy, ayurveda" },
  { key: "attendance", label: "Staff attendance", detail: "Staff tap in and out; the owner sees the month and marks leave.", for: "Every clinic with staff" },
] as const;

export type CareToolKey = (typeof CARE_TOOLS)[number]["key"];

/** The tools on for this clinic, as a set, and whether the session has loaded. */
export function useCareTools() {
  const session = useQuery(sessionQuery);
  const tools = new Set((session.data?.clinic?.careTools ?? []) as CareToolKey[]);
  return { has: (tool: CareToolKey) => tools.has(tool), tools, ready: Boolean(session.data) };
}
