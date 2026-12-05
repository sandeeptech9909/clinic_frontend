import { expect, test } from "@playwright/test";
import { freshPatient, issueWalkIn, signIn } from "./helpers";

test.describe("desk queue", () => {
  test("a walk-in goes from waiting to the doctor's room to done @mobile", async ({ page }) => {
    const patient = freshPatient("Walk");
    await signIn(page);
    await page.goto("/app/queue");
    const card = await issueWalkIn(page, patient);
    await expect(card).toBeVisible();
    await expect(card).toContainText("Arrived");

    await card.click();
    await page.getByRole("button", { name: "Send to room" }).click();
    await expect(card).toContainText("In room");

    await card.click();
    await page.getByRole("button", { name: "Mark done" }).click();
    // The Done lane is folded by default: open it to see the finished visit.
    const showDone = page.getByRole("button", { name: /Done today/ });
    if ((await showDone.getAttribute("aria-expanded")) === "false") await showDone.click();
    await expect(card).toContainText("Done");
  });
});
