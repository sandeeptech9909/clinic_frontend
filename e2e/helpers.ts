import { expect, type APIRequestContext, type BrowserContext, type Page } from "@playwright/test";

export const API_URL = `http://localhost:${process.env.E2E_API_PORT || 3110}`;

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

// Each worker signs in through the UI once per demo role. Reuse only that role's
// cookies in fresh contexts so the suite stays within the real sign-in limit.
const sessions = new Map<keyof typeof DEMO, Awaited<ReturnType<BrowserContext["cookies"]>>>();

export async function signIn(page: Page, who: keyof typeof DEMO = "owner") {
  const saved = sessions.get(who);
  if (saved) {
    await page.context().clearCookies();
    await page.context().addCookies(saved);
    await page.goto("/app");
    await expect(page).toHaveURL(/\/app(\/|$)/);
    return;
  }
  await page.goto("/login");
  await page.getByLabel("Work email").fill(DEMO[who].email);
  await page.getByLabel("Password", { exact: true }).fill(DEMO[who].password);
  await page.getByRole("button", { name: /Sign in to your workspace/ }).click();
  await expect(page).toHaveURL(/\/app(\/|$)/);
  sessions.set(who, await page.context().cookies());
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
export async function issueWalkIn(page: Page, patient: ReturnType<typeof freshPatient>, age = "34", address?: string) {
  await expect(page.getByRole("heading", {name:"Queue", exact:true})).toBeVisible();
  // Walk-ins have their own page: the number first, then who, then payment, then Issue.
  await page.getByRole("link", { name: /walk-in patient/i }).first().click();
  await expect(page).toHaveURL(/\/app\/walk-in/);
  await page.getByPlaceholder("98765 43210").fill(patient.phone);
  await page.getByPlaceholder("Rahul").fill(patient.first);
  await page.getByPlaceholder("Sharma").fill(patient.last);
  await page.getByPlaceholder("28").fill(age);
  if (address) await page.getByLabel("Patient address (optional)").fill(address);
  await page.getByRole("radio", { name: /Pay later/ }).click();
  const slip = page.getByRole("dialog", { name: "OPD Token Receipt Slip" });
  await page.getByRole("button", { name: /Add to queue · #/ }).click();
  await expect(slip).toBeVisible();
  await expect(slip.getByRole("img", { name: "Track Queue Live QR" })).toHaveAttribute("src", /^data:image\/png;base64,/);
  await slip.getByRole("button", { name: "Close", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  // Wait for the receipt's return navigation before the caller opens another page.
  await expect(page).toHaveURL(/\/app\/queue/);
  await expect(page.getByRole("heading", {name:"Queue", exact:true})).toBeVisible();
  return page.getByRole("button", { name: new RegExp(`details for ${patient.full}$`) });
}
