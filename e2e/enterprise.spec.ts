import { expect, test, type APIRequestContext } from "@playwright/test";
import { API_URL, signIn } from "./helpers";

/** Puts the demo clinic on a plan through the platform admin API, as ClinicTurn staff would. */
async function setDemoPlan(request: APIRequestContext, plan: "pro" | "enterprise") {
  const login = await request.post(`${API_URL}/auth/login`, { data: { email: "admin@clinicqueue.test", password: "admin12345" } });
  expect(login.ok()).toBeTruthy();
  const { token } = (await login.json()) as { token: string };
  const headers = { Authorization: `Bearer ${token}` };
  const list = (await (await request.get(`${API_URL}/admin/clinics`, { headers })).json()) as { clinics: Array<{ id: string; slug: string; name: string; address: string | null; phone: string | null; turnAlertAhead?: number }> };
  const clinic = list.clinics.find((row) => row.slug === "city-clinic");
  expect(clinic).toBeTruthy();
  const update = await request.patch(`${API_URL}/admin/clinics/${clinic!.id}`, {
    headers,
    data: { name: clinic!.name, address: clinic!.address, phone: clinic!.phone, turnAlertAhead: clinic!.turnAlertAhead ?? 2, plan, billingMonths: 1 },
  });
  expect(update.ok(), await update.text()).toBeTruthy();
}

test.describe("Enterprise", () => {
  test.afterAll(async ({ request }) => setDemoPlan(request, "pro"));

  test("Pro gets the own WhatsApp number and insights but not CSV; Enterprise adds CSV and automations", async ({ page, request }) => {
    await setDemoPlan(request, "pro");
    await signIn(page);
    await page.goto("/app/reports");
    // Pro has insights; the CSV export stays Enterprise.
    await expect(page.getByText("Turn-up rate")).toBeVisible();
    await expect(page.getByRole("button", { name: "Visits CSV" })).toHaveCount(0);
    await page.goto("/app/settings");
    await page.getByRole("button", { name: "WhatsApp" }).click();
    // The clinic's own number is part of Pro now: the setup opens, nothing asks to upgrade.
    await expect(page.getByText("Your clinic's own number")).toBeVisible();
    await page.getByRole("button", { name: "Connect my number" }).click();
    await expect(page.getByText("Enter the details and check the connection")).toBeVisible();

    await setDemoPlan(request, "enterprise");
    await page.goto("/app/reports");
    await expect(page.getByText("Turn-up rate")).toBeVisible();
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Visits CSV" }).click();
    const file = await download;
    expect(file.suggestedFilename()).toMatch(/^city-clinic-visits-.*\.csv$/);

    await page.goto("/app/settings");
    await page.getByRole("button", { name: "WhatsApp" }).click();
    await page.getByRole("button", { name: "Connect my number" }).click();
    await page.getByLabel("Phone number ID").fill("1234567890");
    await page.getByRole("button", { name: "Check connection" }).click();
    // The E2E server has no Meta token, so the check explains that instead of failing silently.
    await expect(page.getByText(/not configured on this server/)).toBeVisible();

    await page.getByRole("button", { name: "Messages" }).click();
    const brief = page.getByRole("switch", { name: "Doctor's morning brief" });
    await expect(brief).toBeEnabled();
  });
});
