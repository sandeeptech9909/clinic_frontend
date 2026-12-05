import { expect, test } from "@playwright/test";
import { DEMO, freshPatient, issueWalkIn, signIn } from "./helpers";

test("a doctor sees only their own queue and calls patients in turn", async ({ page, browser }) => {
  // Reception adds a walk-in for Dr. Mehta (the default doctor on the queue screen).
  const patient = freshPatient("Doc");
  await signIn(page, "desk");
  await page.goto("/app/queue");
  await issueWalkIn(page, patient);

  // The doctor signs in on another device.
  const doctorContext = await browser.newContext();
  const doctor = await doctorContext.newPage();
  await doctor.goto("/login");
  await doctor.getByLabel("Work email").fill(DEMO.doctor.email);
  await doctor.getByLabel("Password", { exact: true }).fill(DEMO.doctor.password);
  await doctor.getByRole("button", { name: /Sign in to your workspace/ }).click();
  await expect(doctor).toHaveURL(/\/app/);
  await doctor.goto("/app/doctor");

  // A doctor login cannot switch to another doctor's queue.
  await expect(doctor.getByLabel("Select doctor")).toHaveCount(0);
  // The main button names who comes in next: "Call in #4 Asha", "Finish & call #5 Ravi" or "Finish visit".
  const call = doctor.getByRole("button", { name: /Call next patient|Call in #|Finish & call|Finish visit/i });
  await expect(call).toBeVisible();
  await call.click();
  await expect(doctor.getByRole("button", { name: /Finish & call|Finish visit/ })).toBeVisible();

  // Pages that are not for doctors send them back.
  await doctor.goto("/app/settings");
  await expect(doctor).toHaveURL(/\/app$/);
  await expect(doctor.getByRole("heading", { name: "Settings" })).toHaveCount(0);
  await doctorContext.close();

  // Leave the room free for other tests: one patient per doctor can be with the doctor.
  await page.goto("/app/queue");
  await page.locator("article").filter({ hasText: "In Room" }).first().click();
  await page.getByRole("button", { name: "Mark done" }).click();
  await expect(page.locator("article").filter({ hasText: "In Room" })).toHaveCount(0);
});
