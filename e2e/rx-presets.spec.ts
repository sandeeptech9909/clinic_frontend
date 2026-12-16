import { writeFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { signIn, freshPatient, issueWalkIn } from "./helpers";

test("owner shares a preset and a doctor edits a personal copy @mobile", async ({ page }) => {
  const name = "Review " + Date.now();
  await signIn(page);
  await page.goto("/app/rx-library");
  await page.getByRole("button", { name: "Add prescription", exact: true }).click();
  const editor = page.getByRole("region", {name:"Prescription editor"});
  await expect(page.getByRole("heading",{name:"Add prescription", exact:true})).toBeVisible();
  if (process.env.RX_PREVIEW_DIR && !test.info().project.name.includes("mobile")) {
    await page.setViewportSize({width:1440,height:1000});
    await page.screenshot({path:process.env.RX_PREVIEW_DIR+"/add.png"});
  }
  await editor.getByLabel("Name", { exact: true }).fill(name);
  await editor.getByLabel("Diagnosis", { exact: true }).fill("Test entry");
  await editor.getByLabel("Prescription HEX code").fill("#2457A6");
  await editor.getByLabel("Who uses it").selectOption("");
  await editor.getByRole("button", { name: "Save prescription" }).click();
  await expect(editor).toHaveCount(0);
  await expect(page.getByRole("button", {name: new RegExp(name)}).first()).toBeVisible();
  await page.context().clearCookies();
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  await signIn(page, "doctor");
  await page.goto("/app/rx-library");
  const shared = page.getByRole("row").filter({ hasText: name }).first();
  await shared.getByRole("button", { name: "Edit a copy" }).click();
  await expect(editor.getByLabel("Prescription HEX code")).toHaveValue("#2457A6");
  await editor.getByLabel("Name", { exact: true }).fill("Personal " + name);
  await editor.getByRole("button", { name: "Save my copy" }).click();
  await expect(editor).toHaveCount(0);
  await expect(page.getByText("Personal " + name, { exact:true }).first()).toBeVisible();
  await page.getByRole("button", {name: "Edit Personal " + name, exact:true}).click();
  await editor.getByLabel("Name", {exact:true}).fill("Updated " + name);
  await editor.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Updated " + name, {exact:true}).first()).toBeVisible();
  await expect(page.getByText(name, {exact:true}).first()).toBeVisible();
});

test("doctor reviews changes and keeps or replaces the draft", async ({page}) => {
  await signIn(page, "desk");
  await page.goto("/app/queue");
  const patient = freshPatient("Preview");
  const card = await issueWalkIn(page, patient, "34", "12 Example Road, Demo City");
  await card.click();
  await page.getByRole("button", { name: "Send to room" }).click();
  await expect(card).toContainText("In room");
  await card.click();
  await page.getByRole("button", { name: "Open Doctor Desk", exact:true }).click();
  await expect(page.getByText(patient.full, {exact:true}).first()).toBeVisible();
  await expect(page.getByRole("button", { name: /Write the prescription|Full history/ })).toHaveCount(0);
  await page.context().clearCookies();
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  await signIn(page, "doctor");
  await page.setViewportSize({width: 1480, height: 1120});
  const demo = await page.context().request.post("/backend/rx-templates", { data: {
    accentColor: "#5F418F", name: "Consultation example", diagnosis: "Sample assessment", advice: "Example care instructions for the patient.", followUpDays: 7,
    medicines: ["Example A", "Example B"].map(medicineName => ({
      medicineName, dosage: "Demo dose", duration: "Demo course", instruction: "Sample usage", pattern: "Demo"
    })),
  }});
  expect(demo.ok()).toBeTruthy();
  await page.goto("/app/doctor");
  await expect(page.getByText(patient.full, {exact:true}).first()).toBeVisible();
  await page.getByRole("button", {name:/Write the prescription/}).click();
  const diagnosis = page.getByLabel("Diagnosis or clinical impression");
  await diagnosis.fill("Existing draft");
  await page.getByRole("button", { name:"New preset" }).click();
  const editor = page.getByRole("dialog").last();
  await editor.getByLabel("Name", {exact:true}).fill("Desk preset");
  await editor.getByLabel("Diagnosis", {exact:true}).fill("Replacement");
  await editor.getByRole("button", {name:"Save prescription", exact:true}).click();
  const apply = page.getByRole("button", {name:"Use this prescription"});
  await apply.click();
  await expect(page.getByText("Existing draft",{exact:true}).last()).toBeVisible();
  await page.getByRole("button", {name:"Keep current draft"}).click();
  await expect(diagnosis).toHaveValue("Existing draft");
  await apply.click();
  await page.getByRole("button", {name:"Replace draft"}).click();
  await expect(diagnosis).toHaveValue("Replacement");
  await page.getByLabel("Chief complaints").fill("Example visit symptoms");
  await page.getByRole("button", {name:/Your prescriptions/}).click();
  await page.getByRole("button", {name:/Consultation example/}).first().click();
  await apply.click();
  await page.getByRole("button", {name:"Replace draft"}).click();
  const sheet = page.getByRole("complementary", {name:"Prescription preview"});
  await expect(sheet.getByText("Example visit symptoms")).toBeVisible();
  await expect(sheet.getByText("Example A", {exact:true}).filter({visible:true})).toBeVisible();
  await expect(sheet.getByText("Sample only")).toHaveCount(0);
  await expect(sheet.getByText("℞")).toBeVisible();
  const color = sheet.getByLabel("Prescription HEX code");
  await expect(color).toHaveValue("#5F418F");
  await color.fill("#FFFFCC");
  await expect(sheet.locator("thead:visible")).toHaveCSS("color", "rgb(0, 0, 0)");
  await color.fill("#2457A6");
  await color.blur();
  await expect(sheet.locator("thead:visible")).toHaveCSS("background-color", "rgb(36, 87, 166)");
  const caseId = await sheet.getByText(/^C-\d+/).innerText();
  expect(caseId).toMatch(/^C-\d{6}$/);
  await expect(sheet.getByText("12 Example Road, Demo City")).toBeVisible();
  await expect(sheet.getByText("Mobile", {exact:true})).toBeVisible();
  if (process.env.RX_PREVIEW_DIR) await page.screenshot({path:process.env.RX_PREVIEW_DIR + "/doctor-desk.png"});
  await sheet.getByRole("button", {name:"View full prescription"}).click();
  const enlarged = page.getByRole("dialog", {name:"Full prescription", exact:true});
  await expect(enlarged.getByText(caseId)).toBeVisible();
  await expect(enlarged.getByText("Treatment plan")).toBeVisible();
  if (process.env.RX_PREVIEW_DIR) await enlarged.locator("article").screenshot({path:process.env.RX_PREVIEW_DIR + "/full-prescription.png"});
  await enlarged.getByRole("button", {name:"Close dialog"}).click();
  await expect(color).toHaveValue("#2457A6");
  const saved = page.waitForResponse(r => r.url().endsWith("/prescription") && r.request().method() === "POST");
  await page.getByRole("button", {name:"Save & send"}).click();
  const result = await (await saved).json();
  expect(result.rx.accentColor).toBe("#2457A6");
  expect(result.rx.complaints).toBe("Example visit symptoms");
  const pdf = await page.context().request.get("/backend/appointments/" + result.appointmentId + "/prescription.pdf");
  expect(pdf.headers()["content-type"]).toContain("application/pdf");
  if (process.env.RX_PREVIEW_DIR) await writeFile(process.env.RX_PREVIEW_DIR + "/doctor-desk.pdf", await pdf.body());
  const finished = await page.request.patch("/backend/appointments/" + result.appointmentId + "/status", {data:{status:"done"}});
  expect(finished.ok()).toBeTruthy();
  await page.goto("/app/history");
  await page.getByPlaceholder("Name, mobile, Case ID or queue no.").fill(caseId);
  await expect(page.getByText("Case ID · All dates")).toBeVisible();
  await expect(page.getByRole("button", { name: "Copy " + caseId })).toBeVisible();
});

test("solo owner shortcut defaults to the linked doctor @mobile", async ({page}) => {
  await signIn(page);
  const api = page.context().request;
  const me = await (await api.get("/backend/auth/me")).json();
  let id = me.doctorId;
  if (!id) {
    const created = await api.post("/backend/doctors", { data: { name: "Dr. Solo", self: true, specialty: null, avgConsultMinutes: 8 } });
    expect(created.ok(), await created.text()).toBeTruthy();
    id = (await created.json()).id;
  }
  const doctors = await (await api.get("/backend/doctors")).json();
  const solo = doctors.find((row: { id: string }) => row.id === id);
  expect(solo).toBeTruthy();
  // Display only the linked doctor to simulate a single-doctor clinic.
  await page.route("**/backend/doctors", route => route.fulfill({ json: [solo] }));
  // The page arrives with the server's own doctors list: a changed sync number makes the desk ask again.
  let polls = 0;
  await page.route(/\/backend\/sync(\?|$)/, async route => {
    // Asked without "since", the API answers at once instead of waiting for a change.
    const response = await route.fetch({ url: route.request().url().split("?")[0] });
    const body = await response.json();
    polls += 1;
    await route.fulfill({ response, json: { ...body, epoch: body.epoch + Math.min(polls, 4) } });
  });
  await page.goto("/app");
  await expect(page.getByRole("link", {name:"My prescriptions", exact:true})).toBeVisible();
  await expect(page.getByRole("button", {name:"Next patient", exact:true})).toHaveCount(1);
  if (process.env.DASH_PREVIEW_DIR) {
    const device = (page.viewportSize()?.width ?? 0) < 768 ? "mobile" : "desktop";
    await page.screenshot({path:process.env.DASH_PREVIEW_DIR + "/solo-" + device + ".png", animations:"disabled"});
  }
  await page.getByRole("link", {name:"See now", exact:true}).click();
  await expect(page.getByRole("heading", {name:"Start a consultation"})).toBeVisible();
  expect(new URL(page.url()).searchParams.get("doctorId")).toBe(solo.id);
  polls = 0;
  await page.goto("/app");
  await page.getByRole("link", {name:"My prescriptions", exact:true}).click();
  await page.getByRole("button", {name:"Add prescription", exact:true}).click();
  const editor = page.getByRole("region", {name:"Prescription editor"});
  await expect(editor.getByLabel("Who uses it")).toHaveValue(solo.id);
  const name = "Solo " + Date.now();
  await editor.getByLabel("Name", {exact:true}).fill(name);
  await editor.getByLabel("Diagnosis", {exact:true}).fill("Test entry");
  await editor.getByRole("button", {name:"Save prescription", exact:true}).click();
  await expect(editor).toHaveCount(0);
  await expect(page.getByText(name, {exact:true}).first()).toBeVisible();
});

test("prescription sheet displays all saved fields and switches presets @mobile", async ({page}, info) => {
  await signIn(page);
  if (process.env.RX_PREVIEW_DIR) await page.setViewportSize({ width: info.project.name === "mobile" ? 393 : 1440, height: 1100 });
  const templates = ["Routine follow-up", "First consultation", "Review visit"].map((name, i) => ({
    id: String(i), name, doctorId: null, updatedAt: new Date().toISOString(), useCount: 0,
    diagnosis: ["Follow-up visit", "Initial assessment", "Report review"][i],
    advice: "Sample instructions for the patient.", followUpDays: 7,
    medicines: ["Sample A", "Sample B"].map((medicineName) => ({ medicineName, dosage: "Demo dose", duration: "—", instruction: "Demo timing" })),
  }));
  await page.route("**/backend/rx-templates", route => route.fulfill({json:{templates}}));
  await page.goto("/app/rx-library");
  const table = page.getByRole("table", {name:"Saved prescriptions"});
  await expect(table.getByRole("row")).toHaveCount(4);
  await page.evaluate(() => document.fonts.ready);
  if (process.env.RX_PREVIEW_DIR) await page.screenshot({ path: process.env.RX_PREVIEW_DIR + "/" + info.project.name + ".png", fullPage:true });
  await table.getByRole("button", {name:"Preview Routine follow-up"}).click();
  const preview = page.getByRole("region", {name:"Prescription preview"});
  await expect(preview.getByText("Sample B", {exact:false}).filter({visible:true})).toBeVisible();
  await expect(preview.getByText("Sample instructions for the patient.")).toBeVisible();
  await expect(preview.getByText("In 7 days")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button",{name:/^First consultation/}).click();
  await expect(preview.getByText("Initial assessment")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", {name:"Edit First consultation", exact:true}).click();
  const form = page.getByRole("region",{name:"Prescription editor"});
  await expect(form.getByLabel("Name", { exact:true })).toHaveValue("First consultation");
  await form.getByLabel("Name", { exact:true }).fill("Consultation template");
  await form.getByLabel("Name", { exact:true }).blur();
  const capture = async (name: string) => {
    if (process.env.RX_PREVIEW_DIR) await page.screenshot({path: process.env.RX_PREVIEW_DIR + "/" + info.project.name + "-" + name + ".png", fullPage:true});
  };
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();
  await capture("editor");
  const toggle = form.getByRole("button", {name:"Preview", exact:true});
  if (await toggle.isVisible()) await toggle.click();
  await expect(form.getByText("Consultation template", {exact:true})).toBeVisible();
  await capture("sheet");
  const download = page.waitForEvent("download");
  await form.getByRole("button",{name:"PDF",exact:true}).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("prescription-preview.pdf");
  if (process.env.RX_PREVIEW_DIR) await file.saveAs(process.env.RX_PREVIEW_DIR + "/preview.pdf");
  for (const width of [320, 375, 768, 1024, 1366]) {
    await page.setViewportSize({ width, height: 850 });
    if (width < 1024) await form.getByRole("button", { name: "Form", exact:true }).click();
    await expect(form.getByLabel("Name", {exact:true})).toBeVisible();
    await expect.poll(() => form.evaluate(el => el.scrollWidth <= el.clientWidth + 1), { message: "Form at " + width, timeout: 2000 }).toBeTruthy();
    if (width < 1024) await toggle.click();
    await expect(form.getByText("Consultation template", {exact:true})).toBeVisible();
    await expect.poll(() => form.evaluate(el => el.scrollWidth <= el.clientWidth + 1), { message: "Sheet at " + width, timeout: 2000 }).toBeTruthy();
  }
});
