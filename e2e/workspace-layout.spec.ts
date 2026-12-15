import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";

test("clinic pages fit narrow phones, tablets with sidebar and desktops", async ({page}) => {
  test.setTimeout(240_000);
  await signIn(page, "owner");
  const [doctor] = await (await page.request.get("/backend/doctors")).json();
  const routes = ["", "patients", "appointments", "queue", "walk-in", "doctor", "settings", "doctors", "doctors/new", "doctors/"+doctor.id+"/edit", "doctors/"+doctor.id+"/setup",
    "team", "activity", "history", "reports", "billing", "inbox", "messages", "support", "rx-library", "rx-library/editor",
    "feedback", "referrals", "plans", "packages", "recall", "attendance", "lost-revenue"];
  for (const route of routes) {
    const path = route ? "/app/"+route : "/app";
    await page.goto(path);
    const workspace = page.locator("[data-clinic-screen]");
    await expect(workspace).toBeVisible();
    const expected = ["feedback","referrals","packages"].includes(route) ? "/app/settings" : path;
    await expect.poll(() => new URL(page.url()).pathname).toBe(expected);
    await expect(workspace.locator("main").first()).toBeVisible();
    await expect(workspace.locator('[class*="animate-shimmer"]:visible')).toHaveCount(0);
    await page.evaluate(() => document.fonts.ready.then(() => true));
    for (const [width,height] of [[320,640],[667,375],[768,1024],[1024,768],[1440,900]] as const) {
      await page.setViewportSize({width,height});
      // Let the viewport change reach React before measuring mobile controls.
      if (route === "queue") {
        await expect(page.getByRole("group", {name:"Queue stage"})).toBeVisible({visible: width < 1024});
      }
      await page.evaluate(async () => {
        await document.fonts.ready;
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))));
      });
      const metrics = await workspace.evaluate(root => {
        const pageBody = root.querySelector("main") ?? root;
        const clipped = [...root.querySelectorAll("div,form,section,header,main")].filter(el =>
          el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 4 && !["scroll","auto"].includes(getComputedStyle(el).overflowX)
          && el.getBoundingClientRect().width > 175 && !el.closest("table")
        ).map(el => el.className.toString().slice(0,52)+"+"+(el.scrollWidth-el.clientWidth));
        return {overflow: Math.max(root.scrollWidth-root.clientWidth,pageBody.scrollWidth-pageBody.clientWidth),
          height:pageBody.clientHeight, clipped:clipped.slice(0,3), actual:location.pathname};
      });
      expect.soft(metrics.actual).toBe(expected);
      if (metrics.clipped.length || metrics.actual !== expected) console.log(path,width, JSON.stringify(metrics));
      expect.soft(metrics.overflow, path+" at "+width).toBeLessThanOrEqual(2);
      expect.soft(metrics.height, path+" at "+width).toBeGreaterThan(0);
      if (process.env.WORKSPACE_PREVIEWS && ([320,768,1440].includes(width))) await page.screenshot({path:process.env.WORKSPACE_PREVIEWS+"/"+(route.replaceAll("/","-")||"dashboard")+"-"+width+".png"});
    }
  }
});
