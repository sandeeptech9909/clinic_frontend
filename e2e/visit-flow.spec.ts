import {expect, test} from "@playwright/test";
import {freshPatient, signIn} from "./helpers";

for (const who of ["doctor", "desk", "owner"] as const) {
  test(`${who} visit screens @mobile`, async ({page,isMobile}) => {
    await signIn(page,who);
    for (const path of ["queue","walk-in","appointments","doctor"]) {
      await page.goto("/app/"+path);
      const main = page.locator("main").last();
      await expect(main).toBeVisible();
      if (path==="queue") await expect(page.locator('[data-lane="waiting"]')).toBeVisible();
      if (path==="walk-in") await expect(page.getByPlaceholder("98765 43210")).toBeVisible();
      if (path==="appointments") await expect(page.getByRole("button",{name:"Book appointment",exact:true}).first()).toBeVisible();
      if (path==="doctor") await expect(page.getByText("Waiting", {exact:true}).first()).toBeVisible();
      if (who === "doctor") {
        await expect(page.getByLabel("Filter by doctor")).toHaveCount(0);
        await expect(page.getByLabel("Select doctor", {exact:true})).toHaveCount(0);
      }
      if (who === "desk" && path === "doctor") {
        await expect(page.getByRole("button",{name:/Write the prescription|Go on duty|Full history/})).toHaveCount(0);
      }
      await page.evaluate(()=>document.fonts.ready);
      expect(await main.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBeTruthy();
      if (process.env.FLOW_DIR) await page.screenshot({path:process.env.FLOW_DIR+"/"+who+"-"+path+"-"+(isMobile?"mobile":"desktop")+".png",animations:"disabled"});
    }
  });
}

test("doctor books a daily token and sees the appointment despite old filters @mobile", async ({page}) => {
  await signIn(page, "doctor");
  await page.goto("/app/appointments");
  const patient = freshPatient("Booking");
  const search = page.getByPlaceholder("Name, Case ID, mobile or token");
  await search.fill("unmatched query");
  await page.getByRole("button", {name:"Book appointment",exact:true}).click();
  const modal = page.getByRole("dialog", {name:"Book appointment"});
  await modal.getByPlaceholder("9876543210").fill(patient.phone);
  await modal.getByPlaceholder("e.g. Ramesh").fill(patient.first);
  await modal.getByPlaceholder("e.g. Patel").fill(patient.last);
  await modal.getByPlaceholder("e.g. 35").fill("35");
  await modal.getByRole("checkbox").check();
  await modal.getByRole("button", {name:"Today",exact:true}).click();
  await expect(modal.getByText("Daily token · No fixed time")).toBeVisible();
  await expect(modal.getByRole("region",{name:"Choose a time"})).toHaveCount(0);
  const booked = page.waitForResponse(r=>r.url().endsWith("/appointments") && r.request().method()==="POST");
  await modal.getByRole("button", {name:"Book appointment",exact:true}).click();
  const response = await booked;
  expect(response.request().postDataJSON().timeSlot ?? null).toBeNull();
  expect(response.ok(), await response.text()).toBeTruthy();
  await expect(search).toHaveValue("");
  await expect(page.getByText(patient.full,{exact:true}).filter({visible:true})).toBeInViewport();

  await page.goto("/app/walk-in");
  await page.getByPlaceholder("98765 43210").fill(patient.phone);
  const checkIn = page.getByRole("button",{name:/Check in existing token/});
  await expect(checkIn.or(page.getByText(patient.full,{exact:true}).first()).first()).toBeVisible();
  if (!(await checkIn.isVisible())) await page.getByText(patient.full,{exact:true}).first().click();
  await checkIn.click();
  const slip = page.getByRole("dialog", {name:"OPD Token Receipt Slip"});
  await expect(slip).toBeVisible();
  await slip.getByRole("button",{name:"Close",exact:true}).click();
  await expect(page).toHaveURL(/app\/queue/);
  await expect(page.getByRole("button",{name:new RegExp("details for "+patient.full+"$")})).toHaveCount(1);
});
