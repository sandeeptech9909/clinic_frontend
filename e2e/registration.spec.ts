import { expect, test, type Page } from "@playwright/test";

import { API_URL } from "./helpers";

function freshClinic() {
  const n = Date.now().toString().slice(-6);
  return {
    name: `Sunrise Care ${n}`,
    slug: `sunrise-care-${n}`,
    phone: `9${n}${Math.floor(Math.random() * 900 + 100)}`,
    owner: "Dr. Asha Mehta",
    email: `asha.${n}@example.com`,
  };
}

async function fillClinicStep(page: Page, clinic: ReturnType<typeof freshClinic>) {
  await page.getByLabel("Clinic name").fill(clinic.name);
  // The booking code is made for them; there is no field to fill.
  await expect(page.getByLabel("WhatsApp booking code")).toHaveCount(0);
  await expect(page.getByText(`BOOK ${clinic.slug}`, { exact: true })).toBeVisible();
  await page.getByLabel("Clinic mobile number, India +91").fill(clinic.phone);
  await expect(page.getByText("Available").first()).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();
}

async function fillOwnerStep(page: Page, name: string, email: string) {
  const [first, ...rest] = name.split(" ");
  await page.getByLabel("First name").fill(first ?? name);
  await page.getByLabel("Last name").fill(rest.join(" ") || "Shah");
  await page.getByLabel("Work email").fill(email);
  await page.getByRole("button", { name: "Create clinic & email my code" }).click();
}

/** Local development shows the emailed code on screen, because there is no mail provider. */
async function readDevCode(page: Page) {
  const hint = page.getByText(/the code is \d{6}/);
  await expect(hint).toBeVisible();
  return ((await hint.textContent()) ?? "").match(/\d{6}/)?.[0] ?? "";
}

test.describe("clinic registration", () => {
  test("clinic, owner, emailed code, password, admin approval and desk access @mobile", async ({ page, request }) => {
    const clinic = freshClinic();
    await page.goto("/register");
    // The plan is not asked or shown up front: it is the last step, after the account exists.
    await expect(page.getByText(/Choose your plan|Pro plan/)).toHaveCount(0);

    await fillClinicStep(page, clinic);
    await fillOwnerStep(page, clinic.owner, clinic.email);

    await expect(page.getByRole("heading", { name: "Check your email." })).toBeVisible();
    await expect(page.getByText(clinic.email)).toBeVisible();
    // No modal: the code is typed on the page itself.
    await expect(page.getByRole("dialog")).toHaveCount(0);
    const code = await readDevCode(page);
    await page.getByLabel("Code from the email").fill(code);

    await expect(page.getByRole("heading", { name: "Choose your password." })).toBeVisible();
    await expect(page.getByText(`You will sign in with ${clinic.email}`)).toBeVisible();
    // The button waits until every rule is met and the password is typed twice the same.
    await page.getByLabel("Password", { exact: true }).fill("sunrise");
    await expect(page.getByRole("button", { name: "Continue to choose a plan" })).toBeDisabled();
    await page.getByLabel("Password", { exact: true }).fill("Sunrise@2026");
    await expect(page.getByText("Strong", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Continue to choose a plan" })).toBeDisabled();
    await page.getByLabel("Re-enter password").fill("Sunrise@2025");
    await expect(page.getByText("The two passwords do not match.")).toBeVisible();
    await page.getByLabel("Re-enter password").fill("Sunrise@2026");
    await expect(page.getByText("Passwords match")).toBeVisible();
    await page.getByRole("button", { name: "Continue to choose a plan" }).click();

    // The plan step is its own page: no desk sidebar or header yet.
    await expect(page).toHaveURL(/\/onboarding\/plan$/);
    await expect(page.getByRole("heading", { name: "Choose your plan" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Dashboard" })).toHaveCount(0);
    await page.getByRole("radio", { name: "Monthly" }).click();
    await expect(page.getByText("Billed monthly").first()).toBeVisible();
    // Solo, Starter and Pro all start with the free trial.
    await expect(page.getByRole("button", { name: "Start 2-month free trial" })).toHaveCount(3);
    await page.getByRole("article", { name: "Pro" }).getByRole("button", { name: "Start 2-month free trial" }).click();

    // Before the desk: the clinic's address and hours, then the first doctor and their hours.
    await expect(page).toHaveURL(/\/onboarding\/setup$/);
    await expect(page.getByRole("heading", { name: "Where is the clinic?" })).toBeVisible();
    await page.getByRole("textbox", { name: "Address", exact: true }).fill("3rd floor, Sapphire Complex, CG Road");
    // State first: the city box then suggests that state's towns.
    await page.getByLabel("State").selectOption("Gujarat");
    await page.getByRole("button", { name: /Search .* towns/ }).click();
    await page.getByPlaceholder("Type to search…").fill("Ahmedabad");
    await page.getByPlaceholder("Type to search…").press("Enter");
    await page.getByLabel("PIN code").fill("38000");
    await page.getByRole("button", { name: "Save and continue" }).click();
    await expect(page.getByText("Enter the 6-digit PIN code, like 380009.")).toBeVisible();
    await page.getByLabel("PIN code").fill("380006");
    await page.getByRole("button", { name: "Save and continue" }).click();

    await expect(page.getByRole("heading", { name: "When is the clinic open?" })).toBeVisible();
    await page.getByRole("button", { name: "Save hours" }).click();

    await expect(page.getByRole("heading", { name: "Add your first doctor" })).toBeVisible();
    await expect(page.getByRole("radio", { name: /^I do/ })).toBeChecked();
    await expect(page.getByLabel("Doctor's email *")).toHaveCount(0);
    await page.getByRole("radio", { name: /^Another doctor/ }).click();
    await page.getByLabel("First name *").fill("Asha");
    await page.getByLabel("Doctor's email *").fill(`doc-${clinic.email}`);
    await page.getByLabel("Consultation fee (₹)").fill("400");
    await page.getByRole("button", { name: "Add doctor" }).click();
    await expect(page.getByText("Doctor added. Their login:")).toBeVisible();
    await page.getByRole("button", { name: "Save hours" }).click();

    await expect(page).toHaveURL(/\/app$/);
    await expect(page.getByRole("heading", {name:"Waiting for ClinicTurn admin approval"})).toBeVisible();
    // Only the throwaway E2E server has this seeded admin. Approve just the clinic registered above.
    const session = await (await page.request.get("/backend/auth/me")).json();
    expect(session.clinic.name).toBe(clinic.name);
    const login = await request.post(API_URL + "/auth/login", {
      data: { email: "admin@clinicqueue.test", password: "admin12345" },
    });
    expect(login.ok()).toBeTruthy();
    const approval = await request.post(API_URL + "/admin/clinics/" + session.clinic.id + "/approve", {
      headers: { Authorization: "Bearer " + (await login.json()).token },
    });
    expect(approval.ok()).toBeTruthy();
    await page.reload();
    await expect(page.getByText("Patients today")).toBeVisible();
    await expect(page.getByText("Add your clinic's address")).toHaveCount(0);
    // Once chosen, the desk no longer sends the owner back to the plan step.
    await page.goto("/app/queue");
    await expect(page).toHaveURL(/\/app\/queue$/);
  });

  test("a taken booking code is replaced by a free one, and a taken mobile is flagged before anything is created", async ({ page }) => {
    const clinic = freshClinic();
    await page.goto("/register");
    // "city-clinic" belongs to the seeded demo clinic.
    await page.getByLabel("Clinic name").fill("City Clinic");
    await expect(page.getByText(/^BOOK city-clinic-\d+$/)).toBeVisible();

    // The seeded demo clinic's mobile.
    await page.getByLabel("Clinic mobile number, India +91").fill("7900000000");
    await expect(page.getByText("This number already has a ClinicTurn clinic.")).toBeVisible();
    await page.getByRole("button", { name: "Continue" }).click();
    // Said once, under the field (with a Sign in link); Continue puts the cursor back on it.
    await expect(page.getByText("This number already has a ClinicTurn clinic.")).toHaveCount(1);
    await expect(page.getByLabel("Clinic mobile number, India +91")).toBeFocused();
    await expect(page.getByRole("heading", { name: "Set up your clinic." })).toBeVisible();

    await page.getByLabel("Clinic mobile number, India +91").fill(clinic.phone);
    await expect(page.getByText("Available").last()).toBeVisible();
  });

  test("an email that already has a clinic is sent to sign in", async ({ page }) => {
    const clinic = freshClinic();
    await page.goto("/register");
    await fillClinicStep(page, clinic);
    await fillOwnerStep(page, "Someone", "owner@cityclinic.test");
    await expect(page.locator("form").getByRole("alert")).toContainText("already has a ClinicTurn clinic");
    await expect(page.getByRole("link", { name: "Go to sign in" })).toBeVisible();
  });

  test("a wrong email can be changed on the code step, keeping the same mobile and booking code", async ({ page }) => {
    const clinic = freshClinic();
    await page.goto("/register");
    await fillClinicStep(page, clinic);
    await fillOwnerStep(page, clinic.owner, `typo.${clinic.email}`);
    await expect(page.getByRole("heading", { name: "Check your email." })).toBeVisible();

    await page.getByRole("button", { name: "Wrong email? Change it" }).click();
    await expect(page.getByLabel("Work email")).toHaveValue(`typo.${clinic.email}`);
    await fillOwnerStep(page, clinic.owner, clinic.email);
    await expect(page.getByText(clinic.email)).toBeVisible();
    await readDevCode(page);
  });

  test("a wrong code is refused with a clear message", async ({ page }) => {
    const clinic = freshClinic();
    await page.goto("/register");
    await fillClinicStep(page, clinic);
    await fillOwnerStep(page, clinic.owner, clinic.email);
    const code = await readDevCode(page);
    await page.getByLabel("Code from the email").fill(code === "000000" ? "111111" : "000000");
    await expect(page.locator("form").getByRole("alert")).toContainText("not correct");
    await expect(page.getByLabel("Code from the email")).toHaveValue("");
  });
});
