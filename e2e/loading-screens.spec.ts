import { expect, test } from "@playwright/test";
import { readdirSync } from "node:fs";
import { signIn } from "./helpers";

// A loading screen sent in pieces ($RS calls) can lose its place when the real page arrives first, and the
// browser then throws "Cannot read properties of null (reading 'parentNode')". Each one must be sent whole.
const routes = (group: string) =>
  readdirSync(`src/app/${group}`, { recursive: true, encoding: "utf8" })
    .filter((file) => /(^|\/)page\.tsx$/.test(file) && !file.includes("["))
    .map((file) => `/${file.replace(/\/?page\.tsx$/, "")}`);

test("every loading screen is sent in one piece", async ({ page }) => {
  test.skip(process.env.E2E_PRODUCTION !== "1", "only the production build sends pages this way");
  test.setTimeout(300_000);
  const pages = [...routes("(auth)"), ...routes("(clinic)"), ...routes("(dental-lab)")];
  expect(pages.length).toBeGreaterThan(20);
  await signIn(page, "owner");
  const broken: string[] = [];
  for (const path of pages) {
    const html = await (await page.request.get(path)).text();
    // $RC puts a finished page in place of its loading screen. Pieces joined before the first one are safe.
    const firstSwap = html.indexOf('$RC("');
    if (firstSwap >= 0 && html.lastIndexOf('$RS("') > firstSwap) broken.push(path);
  }
  expect(broken).toEqual([]);
});
