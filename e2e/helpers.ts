import { expect, type APIRequestContext, type Page } from "@playwright/test";

export const API_URL = "http://localhost:3110";

/** Seeded demo logins (clinic_backend/src/db/database.ts, local development only). */
export const DEMO = {
  owner: { email: "owner@cityclinic.test", password: "owner12345" },
  desk: { email: "desk@cityclinic.test", password: "desk12345" },
  doctor: { email: "doctor@cityclinic.test", password: "doctor12345" },
} as const;

/** A name and a 10-digit Indian mobile that no earlier run used. */
export function freshPatient(label: string) {
  const stamp = Date.now().toString().slice(-7);
  return {
    first: `E2E${label}`,
    last: `T${stamp}`,
    full: `E2E${label} T${stamp}`,
    phone: `98${stamp}${Math.floor(Math.random() * 10)}`,
  };
}

export async function signIn(page: Page, who: keyof typeof DEMO = "owner") {
  await page.goto("/login");
  await page.getByLabel("Work email").fill(DEMO[who].email);
  await page.getByLabel("Password", { exact: true }).fill(DEMO[who].password);
  await page.getByRole("button", { name: /Sign in to your workspace/ }).click();
  await expect(page).toHaveURL(/\/app(\/|$)/);
}

/** Sends one patient message the way Meta's webhook does. */
export async function whatsapp(request: APIRequestContext, from: string, message: Record<string, unknown>) {
  const response = await request.post(`${API_URL}/whatsapp/webhook`, {
    data: {
      object: "whatsapp_business_account",
      entry: [
        {
          changes: [
            {
              field: "messages",
              value: {
                messaging_product: "whatsapp",
                metadata: { display_phone_number: "15550000000", phone_number_id: "e2e" },
                messages: [{ from, id: `wamid.e2e.${Date.now()}.${Math.random()}`, ...message }],
              },
            },
          ],
        },
      ],
    },
  });
  expect(response.ok()).toBeTruthy();
  const body = (await response.json()) as { replies: string[] };
  return body.replies[0] ?? "";
}

export const text = (body: string) => ({ type: "text", text: { body } });

/** Issues a walk-in token from the queue screen and closes the receipt slip that opens after it. */
export async function issueWalkIn(page: Page, patient: ReturnType<typeof freshPatient>, age = "34") {
  await page.getByRole("button", { name: /walk-in patient/i }).first().click();
  const form = page.getByRole("dialog");
  await form.getByPlaceholder("e.g. Rahul").fill(patient.first);
  await form.getByPlaceholder("e.g. Sharma").fill(patient.last);
  await form.getByPlaceholder("e.g. 28").fill(age);
  await form.getByPlaceholder("9876543210").fill(patient.phone);
  // Step 1 is the patient. With a consult fee there is a payment step before the token; without
  // one, Continue issues the token straight away.
  await form.getByRole("button", { name: /^Continue( to payment)?$/ }).click();
  const slip = page.getByRole("dialog", { name: "OPD Token Receipt Slip" });
  const issue = page.getByRole("button", { name: /Issue Token #/ });
  await expect(slip.or(issue)).toBeVisible();
  if (await issue.isVisible()) await issue.click();
  await expect(slip).toBeVisible();
  await slip.getByRole("button", { name: "Close", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  return page.getByRole("button", { name: new RegExp(`details for ${patient.full}$`) });
}
