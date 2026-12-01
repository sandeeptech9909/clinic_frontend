import { expect, test } from "@playwright/test";
import { freshPatient, issueWalkIn, signIn } from "./helpers";

test("the owner can download a patient's data and see who opened the record", async ({ page }) => {
  const patient = freshPatient("Dpdp");
  await signIn(page);
  await page.goto("/app/queue");
  await issueWalkIn(page, patient);

  await page.goto("/app/patients");
  await page.getByPlaceholder("Search by name or phone").fill(patient.full);
  await page.getByRole("button", { name: `View details for ${patient.full}` }).click();
  const profile = page.getByRole("dialog");
  await expect(profile.getByText("Privacy & consent")).toBeVisible();

  const download = page.waitForEvent("download");
  await profile.getByRole("button", { name: "Download data" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/-data-\d{4}-\d{2}-\d{2}\.json$/);
  const saved = await file.path();
  const data = JSON.parse(await (await import("node:fs/promises")).readFile(saved, "utf8")) as {
    patient: { name: string };
    visits: unknown[];
    consent: Array<{ event: string; channel: string }>;
  };
  expect(data.patient.name).toBe(patient.full);
  expect(data.visits).toHaveLength(1);
  expect(data.consent[0]).toMatchObject({ event: "given", channel: "walkin" });

  await profile.getByRole("button", { name: "Access log" }).click();
  await expect(profile.getByText("Downloaded the patient's data")).toBeVisible();
  await expect(profile.getByText("Opened the record")).toBeVisible();
  await expect(profile.getByText("Consent given")).toBeVisible();
});

test("reception does not see the owner's privacy tools", async ({ page }) => {
  await signIn(page, "desk");
  await page.goto("/app/patients");
  await page.getByRole("button", { name: /^View details for / }).first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByText("Privacy & consent")).toHaveCount(0);
});
