import { expect, test } from "@playwright/test";
import { freshPatient, issueWalkIn, signIn } from "./helpers";

test("reception can run the queue but cannot write a prescription", async ({ page }) => {
  const patient = freshPatient("Desk");
  await signIn(page, "desk");
  await page.goto("/app/queue");
  const card = await issueWalkIn(page, patient, "40");
  await card.click();
  await expect(page.getByRole("button", { name: "Send to room" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Digital Rx/ })).toHaveCount(0);
});
