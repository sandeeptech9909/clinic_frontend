import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";

for (const who of ["owner", "doctor", "desk"] as const) {
  test(`${who} dashboard and navigation @mobile`, async ({page, isMobile}) => {
    await signIn(page, who);
    const side = page.getByRole("complementary", { name:"Clinic navigation" });
    const bar = page.getByRole("navigation", { name:"Quick clinic navigation" });
    const shortcuts = page.getByRole("region", { name:"Quick actions" });
    await expect(shortcuts).toBeVisible();
    await expect(page.getByText("Today's Patients", { exact:true })).toBeVisible();
    await expect(shortcuts.getByRole("link", {name:"Prescriptions", exact:true})).toHaveCount(who === "doctor" ? 1 : 0);
    const capture = async (name: string) => {
      if (process.env.DASH_PREVIEW_DIR) await page.screenshot({path:process.env.DASH_PREVIEW_DIR + "/" + who + "-" + name + ".png", animations:"disabled"});
    };
    await expect(page.getByText("Patients today").first().locator("..")).not.toContainText("—");
    const table = page.locator("#todays-patients table");
    if (await table.count()) {
      expect(await table.evaluate(el => el.getBoundingClientRect().width <= el.parentElement!.clientWidth + 1)).toBeTruthy();
    }
    if (who === "owner" && !isMobile) {
      // The fresh clinic starts with three booked patients, none checked in.
      await expect(page.getByText("Arrived", {exact:true}).locator("..").getByText("0", {exact:true})).toBeVisible();
    }
    await page.evaluate(() => document.fonts.ready);
    await capture(isMobile ? "mobile" : "desktop");
    if (isMobile) {
      await expect(bar.getByRole("link", {name:who === "doctor" ? "My desk" : who === "desk" ? "Walk-in" : "Patients"})).toBeVisible();
      const targets = await bar.locator("a").evaluateAll(nodes => nodes.map(n => n.getAttribute("href")));
      for (const link of await shortcuts.getByRole("link").all()) {
        expect(targets).not.toContain((await link.getAttribute("href"))?.split("?")[0]);
      }
      await bar.getByRole("button", {name:"Open all clinic pages"}).click();
      await expect(side).toBeVisible();
      await capture("menu");
    }
    await expect(side.getByRole("link", {name:"Medicines & diagnoses"})).toHaveCount(who === "desk" ? 0 : 1);
    await expect(side.getByRole("link", {name:"Settings", exact:true})).toHaveCount(who === "owner" ? 1 : 0);
    if (!isMobile && who === "owner") {
      await side.getByRole("button", {name:"Collapse sidebar"}).click();
      await side.getByRole("button", {name:"Staff", exact:true}).click();
      await expect(side.getByRole("link", {name:"Reception", exact:true})).toBeVisible();
      await side.getByRole("button", {name:"Open sidebar"}).click();
    }
    await side.getByRole("link", {name:"Dashboard", exact:true}).click();
    if (isMobile) await expect(side).toBeHidden();
    expect(await page.locator("main").last().evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBeTruthy();
  });
}

test("walk-in opens from the dashboard and reloads without browser errors @mobile", async ({page, isMobile}) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  if (isMobile) await page.setViewportSize({width:360, height:780});
  await signIn(page, "owner");
  await page.getByRole("region", { name:"Quick actions" }).getByRole("link", {name:"Walk-in", exact:true}).click();
  await expect(page.getByPlaceholder("98765 43210")).toBeVisible();
  await page.reload();
  await expect(page.getByPlaceholder("98765 43210")).toBeVisible();
  await page.getByPlaceholder("98765 43210").fill("98765");
  expect(errors).toEqual([]);
});

// The button once handed its click to the desk as "the doctor", and both screens crashed on it.
test("the dashboard's Queue button opens the queue, and the doctor desk after it", async ({ page }) => {
  await signIn(page, "owner");
  await page.getByRole("region", { name: "Quick actions" }).getByRole("button", { name: "Queue", exact: true }).click();
  await expect(page).toHaveURL(/\/app\/queue$/);
  await expect(page.getByText("In consultation").first()).toBeVisible();
  await page.locator('a[href="/app/doctor"]:visible').first().click();
  await expect(page).toHaveURL(/\/app\/doctor$/);
  await expect(page.getByText("Seen today").first()).toBeVisible();
  await expect(page.getByText("Something went wrong")).toHaveCount(0);
});

// Presses every shortcut and menu link, then opens the next screen: any error in the browser fails the release.
for (const who of ["owner", "doctor", "desk"] as const) {
  test(`${who}: every dashboard shortcut and menu page opens without an error`, async ({ page }) => {
    test.setTimeout(240_000);
    const problems: string[] = [];
    page.on("pageerror", (error) => problems.push(`${page.url()}: ${error.message}`));
    const opened = async (from: string) => {
      await page.waitForTimeout(1_500);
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
