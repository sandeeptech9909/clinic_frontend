import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";

// Presses every shortcut and menu link, then opens the next screen: any error in the browser fails the release.
for (const who of ["owner", "doctor", "desk"] as const) {
  test(`${who}: every dashboard shortcut and menu page opens without an error`, async ({ page }) => {
    test.setTimeout(240_000);
    const problems: string[] = [];
    page.on("pageerror", (error) => problems.push(`${page.url()}: ${error.message}`));
    const opened = async (from: string) => {
      await page.waitForTimeout(800);
      if (await page.getByText("Something went wrong", { exact: true }).count()) problems.push(`${from}: the screen crashed`);
    };
    await signIn(page, who);
    const shortcuts = page.getByRole("region", { name: "Quick actions" });
    await expect(shortcuts).toBeVisible();
    const names = await shortcuts.locator("a:visible, button:visible").allInnerTexts();
    expect(names.length).toBeGreaterThan(2);
    for (const name of names) {
      await shortcuts.locator("a:visible, button:visible").filter({ hasText: name }).first().click();
      await opened(`${name} shortcut`);
      // What the shortcut chose is kept, so the doctor desk is opened after each one.
      await page.keyboard.press("Escape");
      const desk = page.locator('a[href="/app/doctor"]:visible').first();
      if (await desk.count()) {
        await desk.click();
        await opened(`Doctor desk after ${name}`);
      }
      await page.goto("/app");
      await expect(shortcuts).toBeVisible();
    }
    const side = page.getByRole("complementary", { name: "Clinic navigation" });
    const pages = new Set(await side.locator('a[href^="/app"]:visible').evaluateAll((links) => links.map((link) => link.getAttribute("href")!)));
    for (const href of pages) {
      await side.locator(`a[href="${href}"]:visible`).first().click();
      await opened(href);
    }
    expect(problems).toEqual([]);
  });
}
