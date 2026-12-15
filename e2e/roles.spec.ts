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

test("reception opens a read-only profile and QR without owner or prescribing access @mobile", async ({page}) => {
  await signIn(page, "desk");
  await page.goto("/app");
  await page.getByRole("button", {name:"Profile menu"}).click();
  await page.getByRole("menuitem", {name:"My profile"}).click();
  await expect(page.getByRole("dialog").getByText("desk@cityclinic.test")).toBeVisible();
  await page.getByRole("button", {name:"Close dialog"}).click();
  await page.getByRole("button", {name:"Booking QR", exact:true}).click();
  await expect(page.getByRole("img", {name:"Clinic booking QR"})).toBeVisible();
  await page.getByRole("button", {name:"Close dialog"}).click();
  for (const path of ["settings", "rx-library", "rx-library/editor"]) {
    await page.goto("/app/" + path);
    await expect(page).toHaveURL(/\/app$/);
  }
});

test("owner saves WhatsApp independently of a profile draft", async ({page}) => {
  await signIn(page);
  await page.goto("/app/settings#profile");
  const emergency = page.getByLabel("Emergency phone");
  await expect(emergency).toBeVisible();
  await emergency.fill("9876543210");
  await page.locator('[data-tour="settings-whatsapp"]:visible').first().click();
  await expect(page.getByLabel("Official clinic WhatsApp number")).toHaveCount(0);
  const original = (await (await page.request.get("/backend/auth/me")).json()).clinic;
  await page.getByRole("button", {name:String(original.turnAlertAhead), exact:true}).click();
  const saving = page.waitForResponse(r => r.url().endsWith("/settings") && r.request().method() === "PATCH");
  await page.getByRole("button", {name:"Save changes"}).first().click();
  const response = await saving;
  expect(response.ok(), await response.text()).toBeTruthy();
  const body = response.request().postDataJSON();
  expect(body.turnAlertAhead).toBe(original.turnAlertAhead);
  for (const key of ["name", "phone", "emergencyPhone", "gstin", "deskUpiVpa"]) expect(body).not.toHaveProperty(key);
  await page.locator('[data-tour="settings-profile"]:visible').first().click();
  await expect(emergency).toHaveValue("9876543210");
});

test("doctor shortcuts follow the owner's saved page permissions", async ({page, browser, baseURL}) => {
  await signIn(page, "doctor");
  await page.goto("/app");
  const quick = page.getByRole("region", {name:"Quick actions"});
  await quick.getByRole("button", {name:"Queue", exact:true}).click();
  await expect(page).toHaveURL(/\/app\/queue/);
  const me = await (await page.request.get("/backend/auth/me")).json();
  // The first session is fetched server-side. Change actual permissions in the isolated clinic.
  const owner = await browser.newPage({baseURL});
  try {
    await signIn(owner);
    const endpoint = "/backend/staff/" + me.id + "/permissions";
    const access = await (await owner.request.get("/backend/staff/access")).json();
    const login = access.logins.find((row: {id:string}) => row.id === me.id);
    expect(login).toBeTruthy();
    const set = async (permissions: string[] | null) => {
      const response = await owner.request.put(endpoint, {data:{permissions}});
      expect(response.ok(), await response.text()).toBeTruthy();
    };
    try {
      await set(["patients"]);
      await page.goto("/app");
      await expect(quick.getByRole("link", {name:"Patients"})).toBeVisible();
      await expect(page.getByRole("button", {name:"Queue", exact:true})).toHaveCount(0);
      await expect(page.getByRole("link", {name:"Doctor desk", exact:true})).toHaveCount(0);
      await expect(page.getByRole("button", {name:"Booking QR", exact:true})).toHaveCount(0);
      await page.goto("/app/doctor");
      await expect(page).toHaveURL(/\/app$/);
    } finally {
      await set(login.custom ? login.permissions : null);
    }
    await page.goto("/app");
    await expect(quick.getByRole("button", {name:"Booking QR", exact:true})).toBeVisible();
    await expect(quick.getByRole("link", {name:"Walk-in", exact:true})).toBeVisible();
    await quick.getByRole("link", {name:"Doctor desk", exact:true}).click();
    await expect(page).toHaveURL(/\/app\/doctor/);
  } finally {
    await owner.close();
  }
});
