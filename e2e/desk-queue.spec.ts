import { expect, test } from "@playwright/test";
import { freshPatient, issueWalkIn, signIn } from "./helpers";

test.describe("desk queue", () => {
  test("a walk-in goes from waiting to the doctor's room to done @mobile", async ({ page, isMobile }) => {
    const patient = freshPatient("Walk");
    await signIn(page);
    await page.goto("/app/queue");
    const card = await issueWalkIn(page, patient);
    await expect(card).toBeVisible();
    await expect(card).toContainText("Arrived");

    await card.click();
    await page.getByRole("button", { name: "Send to room" }).click();
    await expect(card).toContainText("In room");

    if (isMobile) {
      const stages = page.getByRole("group", {name:"Queue stage"});
      await stages.getByRole("button", {name:/In room/}).click();
      await expect(page.locator('[data-lane="waiting"]')).toBeHidden();
      await expect(card).toBeVisible();
    }
    await card.click();
    await page.getByRole("button", {name:"Open Doctor Desk", exact:true}).click();
    await expect(page).toHaveURL(/\/app\/doctor/);
    await expect(page.getByText(patient.full, {exact:true}).first()).toBeVisible();
    await page.goto("/app/queue");
    await card.click();
    await page.getByRole("button", { name: "Mark done" }).click();
    await expect(card).toContainText("Done");
    const id = (await card.innerText()).match(/C-\d+/)?.[0];
    expect(id).toBeTruthy();
    await page.getByPlaceholder("Name, Case ID, token or mobile").fill(id!);
    await expect(card).toBeVisible();
    await page.goto("/app/appointments");
    await page.getByPlaceholder("Name, Case ID, mobile or token").fill(id!);
    await expect(page.getByText(patient.full, {exact:true}).filter({visible:true})).toBeVisible();
  });
});
