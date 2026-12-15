import { expect, test } from "@playwright/test";
import { signIn, freshPatient, issueWalkIn } from "./helpers";

test("emergency walk-in keeps the new token but goes ahead of a normal walk-in @mobile", async ({ page }) => {
  const normal = freshPatient("Regular");
  await signIn(page, "desk");
  await page.goto("/app/queue");
  await issueWalkIn(page, normal);
  const emergency = freshPatient("Urgent");
  await page.goto("/app/walk-in");
  await expect(page.getByRole("radio", {name:"Normal", exact:true})).toBeChecked();
  await page.getByText("High", {exact:true}).first().click();
  await expect(page.getByRole("radio", {name:"High", exact:true})).toBeChecked();
  await page.getByText("Emergency", {exact:true}).first().click();
  await expect(page.getByRole("radio", {name:"Emergency", exact:true})).toBeChecked();
  await page.getByPlaceholder("98765 43210").fill(emergency.phone);
  await page.getByPlaceholder("Rahul").fill(emergency.first);
  await page.getByPlaceholder("Sharma").fill(emergency.last);
  await page.getByPlaceholder("28").fill("42");
  await page.getByRole("radio", {name:/Pay later/}).click();
  const result = page.waitForResponse(r => r.url().endsWith("/walk-ins") && r.request().method() === "POST");
  await page.getByRole("button", {name:/Emergency · Add to queue/}).click();
  const created = await (await result).json();
  expect(created.caseId).toMatch(/^C-\d{6,}$/);
  await expect(page.getByText(/EMERGENCY CASE/).first()).toBeVisible();
  await page.context().clearCookies();
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  await signIn(page, "doctor");
  const response = page.waitForResponse(r => r.url().includes("/backend/queue?") && r.ok());
  await page.goto("/app/doctor");
  const queue = await (await page.request.get((await response).url())).json();
  expect(queue.waiting.findIndex((row: {id:string}) => row.id === created.id)).toBeLessThan(
    queue.waiting.findIndex((row: {patientName:string}) => row.patientName === normal.full)
  );
  expect(queue.waiting.some((row: {id:string}) => row.id === created.id)).toBeTruthy();
  await expect(page.getByRole("alert").filter({hasText:"Emergency waiting"})).toContainText(emergency.full);
  expect(queue.waiting[0].id).toBe(created.id);
  expect(queue.waiting[0].priority).toBe("emergency");
  const regular = queue.waiting.find((row: {patientName:string}) => row.patientName === normal.full);
  expect(created.tokenNo).toBeGreaterThan(regular.tokenNo);
  // Verify the existing Next button calls the emergency, then free the room for the next test.
  await page.getByRole("button", {name:/Call next patient|Call in #/i}).first().click();
  await expect.poll(async () => (await (await page.request.get((await response).url())).json()).nowServing?.id).toBe(created.id);
  const done = await page.request.patch("/backend/appointments/" + created.id + "/status", {data: {status:"done"}});
  expect(done.ok()).toBeTruthy();
});

test("registration saves an address and the patient profile can change or clear it", async ({page}) => {
  await signIn(page, "desk");
  const patient = freshPatient("Address");
  const result = await page.request.post("/backend/patients", { data: {
    firstName: patient.first, lastName: patient.last, phone: patient.phone, age: 31, address: "14 Demo Road",
  }});
  expect(result.ok()).toBeTruthy();
  const record = await result.json();
  await page.goto("/app/patients?patient=" + record.id);
  await expect(page.getByText("14 Demo Road", { exact:true })).toBeVisible();
  await page.getByRole("button", {name:"Edit address"}).click();
  await page.getByLabel("Patient address",{exact:true}).fill("28 Demo Street");
  await page.getByRole("button",{name:"Save address"}).click();
  await expect(page.getByText("28 Demo Street", { exact:true })).toBeVisible();
  await page.getByRole("button", {name:"Edit address"}).click();
  await page.getByLabel("Patient address",{exact:true}).fill("");
  await page.getByRole("button",{name:"Save address"}).click();
  await expect(page.getByRole("button", {name:"Add address"})).toBeVisible();
});
