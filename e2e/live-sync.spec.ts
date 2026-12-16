import { expect, test } from "@playwright/test";
import { freshPatient, issueWalkIn, signIn } from "./helpers";

test("an idle desk stays quiet, and still shows a new patient at once", async ({ page, browser }) => {
  test.setTimeout(120_000);
  await signIn(page, "owner");
  const answer = await page.request.get("/backend/sync");
  test.skip(!("stamp" in (await answer.json())), "This API answers at once (an older version).");
  await page.goto("/app/queue");
  await expect(page.getByRole("heading", { name: "Queue", exact: true })).toBeVisible();
  await page.waitForTimeout(3_000);

  const calls: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/backend/")) calls.push(new URL(request.url()).pathname);
  });
  await page.waitForTimeout(20_000);
  // It used to ask every five seconds. Now one question is open, and it may be renewed once.
  expect(calls.length, calls.join(" ")).toBeLessThanOrEqual(1);

  // Reception adds a patient from another computer.
  const other = await (await browser.newContext({ baseURL: new URL(page.url()).origin })).newPage();
  await signIn(other, "desk");
  await other.goto("/app/queue");
  const patient = freshPatient("Live");
  await issueWalkIn(other, patient);
  await expect(page.getByRole("button", { name: new RegExp(`details for ${patient.full}$`) })).toBeVisible({ timeout: 4_000 });
  await other.context().close();
});
