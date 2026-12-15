import { expect, test, type Page } from "@playwright/test";

const base = "/backend/dental-lab/";
async function login(p: Page, email = "lab@citylab.test", password = "lab12345") {
  await p.goto("/login");
  await p.getByLabel("Work email").fill(email);
  await p.getByLabel("Password", { exact: true }).fill(password);
  await p.getByRole("button", { name: /Sign in to your workspace/ }).click();
  await expect(p).toHaveURL(/dental-lab/);
}
async function post(p: Page, path: string, data: object) {
  const r = await p.request.post(base + path, { data });
  expect(r.ok(), path + " " + (await r.text())).toBeTruthy();
  return r.json();
}
test("dental lab production, QC, handover and settlement @mobile", async ({ page, isMobile }) => {
  test.setTimeout(135000);
  page.setDefaultTimeout(11000);
  await login(page);
  const tag = isMobile ? "Mobile" : "Desktop";
  const c = await post(page, "clients", { name: tag + " Dental Practice", doctorName: "Demo" });
  const rate = await post(page, "rates", {
    name: tag + " crown",
    material: "Zirconia",
    rate: 1000,
    unit: "tooth",
    warrantyMonths: 12,
  });
  const item = await post(page, "cases", {
    clientId: c.id,
    patientName: tag + " Order",
    teeth: [11],
    rateId: rate.id,
    shade: "A2",
    urgent: true,
  });
  await page.goto("/dental-lab/work?item=" + item.id);
  await expect(page.getByRole("heading", { name: "Production board" })).toBeVisible();
  const submit = async (name: string) => {
    const result = page.waitForResponse((r) => r.url().includes("/dental-lab/") && r.request().method() === "POST");
    await page.getByRole("button", { name, exact: true }).click();
    const r = await result;
    expect(r.ok(), await r.text()).toBeTruthy();
    await expect(page.getByText("Saved ×", { exact: true })).toBeVisible();
  };
  await page.getByLabel("Received materials / missing items").fill("Model and shade photo");
  const solo = await page.getByText("Handling this yourself").isVisible();
  if (!isMobile) expect(solo).toBe(true);
  if (solo) {
    await expect(page.getByRole("button", { name: "Roles", exact: true })).toHaveCount(0);
    await submit("Save intake");
    const board = await (await page.request.get(base + "work")).json();
    const job = board.jobs.find((j: { id: string }) => j.id === item.id);
    expect(job.workflow).toMatchObject({ technician: board.people[0].id, driver: board.people[0].id });
  } else {
    await submit("Save assignments");
  }
  if (process.env.LAB_DIR) await page.screenshot({ path: process.env.LAB_DIR + "/assignment-" + tag + ".png" });
  await submit("Verified");
  await submit("Design / CAD");
  await submit("Production");
  await page.getByLabel(/Feedback, exception/).fill("Waiting for shade");
  await submit("Pause");
  await submit("Resume");
  await submit("Ready for trial");
  await submit("Sent for trial");
  await page.getByLabel(/Feedback, exception/).fill("Doctor approved");
  await submit("Record trial feedback");
  await submit("Finishing");
  await submit("Quality check");
  const trip = { mode: "own", caseIds: [item.id], qualityChecked: true };
  expect((await page.request.post(base + "dispatches", { data: trip })).status()).toBe(409);
  await page.getByLabel(/Feedback, exception/).fill("Shade and fit verified");
  await submit("Approve QC");
  await post(page, "dispatches", trip);
  await page.reload();
  await page.getByLabel("Received by", { exact: true }).fill("Clinic desk");
  const canvas = page.getByLabel("Receiver signature");
  await canvas.scrollIntoViewIfNeeded();
  const box = await canvas.boundingBox();
  await page.mouse.move(box!.x + 20, box!.y + 20);
  await page.mouse.down();
  await page.mouse.move(box!.x + 100, box!.y + 32, { steps: 5 });
  await page.mouse.up();
  await submit("Confirm handover");
  const handed = await (await page.request.get(base + "cases/" + item.id)).json();
  expect(handed.files.some((r: { fileName: string }) => r.fileName.startsWith("signature-"))).toBeTruthy();
  const invoice = await post(page, "invoices", { clientId: c.id, caseIds: [item.id], gstRate: 0, send: true });
  expect(invoice.notified).toBe("none");
  await page.goto("/dental-lab/work");
  await page.getByRole("button", { name: "Accounts", exact: true }).click();
  await page.getByLabel("Clinic account").selectOption(c.id);
  await page.getByLabel("Amount ₹").fill("450");
  await page.getByLabel("Reason or transaction reference").fill("Demo advance");
  page.once("dialog", (d) => d.accept());
  await submit("Receive advance");
  await page.getByLabel("Account action").selectOption("apply");
  await page.getByLabel("Issued invoice", { exact: true }).selectOption(invoice.id);
  await page.getByLabel("Amount ₹").fill("400");
  await page.getByLabel("Reason or transaction reference").fill("Use advance");
  page.once("dialog", (d) => d.accept());
  await submit("Apply advance to invoice");
  if (process.env.LAB_DIR) await page.screenshot({ path: process.env.LAB_DIR + "/account-" + tag + ".png" });
  expect((await (await page.request.get(base + "invoices/" + invoice.id)).json()).balance).toBe(600);
  for (const path of [
    "dashboard",
    "clinics",
    "prices",
    "cases/new",
    "cases",
    "cases/" + item.id,
    "work",
    "deliveries",
    "invoices",
    "invoices/" + invoice.id,
    "revenue",
    "team",
    "settings",
  ]) {
    await page.goto("/dental-lab/" + path);
    const main = page.locator("main").first();
    await expect(main).toBeVisible();
    await expect(main.locator("[class*=animate-shimmer]:visible")).toHaveCount(0);
    for (const width of isMobile ? [320, 390] : [768, 1024, 1440]) {
      await page.setViewportSize({ width, height: width === 320 ? 640 : 900 });
      await page.waitForTimeout(230);
      const overflow = await main.evaluate((e) => e.scrollWidth - e.clientWidth);
      expect.soft(overflow, path + " at " + width).toBeLessThanOrEqual(2);
      if (process.env.LAB_DIR)
        await page.screenshot({ path: process.env.LAB_DIR + "/" + path.replaceAll("/", "-") + "-" + width + ".png" });
    }
  }
});
test("lab staff login follows assigned role and only sees assigned work", async ({ page, browser, baseURL }) => {
  test.setTimeout(60000);
  page.setDefaultTimeout(11000);
  await login(page);
  const email = "workflow@lab.test",
    password = "Workflow2026!";
  const res = await page.request.post("/backend/staff", {
    data: { name: "Demo Lab", email, password, role: "receptionist", profile: { mobile: "9912345678", joinedOn: "2026-01-01" } },
  });
  expect(res.ok(), await res.text()).toBeTruthy();
  const staff = await res.json();
  const other = await browser.newPage({ baseURL });
  try {
    await login(other, email, password);
    const c = await post(page, "clients", { name: "Assignment Practice" });
    const j = await post(page, "cases", { clientId: c.id, patientName: "Assigned Only", workName: "Bridge", teeth: [12] });
    const version = async () => (await (await page.request.get(base + "cases/" + j.id)).json()).updatedAt;
    await post(page, "work", { action: "configure", id: j.id, version: await version(), source: "Scan", materials: "STL" });
    for (const role of ["reception", "manager", "technician", "delivery", "accounts"]) {
      await post(page, "work", { action: "assign", id: staff.id, role });
      if (role === "technician" || role === "delivery") {
        await post(page, "work", {
          action: "configure",
          id: j.id,
          version: await version(),
          source: "Scan",
          materials: "STL",
          [role === "delivery" ? "driver" : "technician"]: staff.id,
        });
      }
      if (role === "delivery") await post(page, "dispatches", { caseIds: [j.id], mode: "own", qualityChecked: true });
      await other.goto("/dental-lab/work");
      await expect(
        other.getByRole("heading", {
          name:
            role === "accounts"
              ? "Clinic accounts"
              : role === "technician"
                ? "My bench"
                : role === "delivery"
                  ? "My trips"
                  : "Production board",
        }),
      ).toBeVisible();
      if (role === "technician" || role === "delivery") {
        expect((await (await other.request.get(base + "work")).json()).jobs.map((x: { id: string }) => x.id)).toEqual([j.id]);
        expect((await other.request.get(base + "cases/" + j.id)).status()).toBe(403);
      }
      if (process.env.LAB_DIR) await other.screenshot({ path: process.env.LAB_DIR + "/role-" + role + ".png" });
      const step = async (stage: string, actor: Page = other) =>
        post(actor, "work", { id: j.id, version: await version(), action: "stage", stage, note: "Demo review" });
      if (role === "reception") await step("verified");
      if (role === "technician") {
        for (const stage of ["production", "finish", "qc"]) await step(stage);
        expect(
          (
            await other.request.post(base + "work", {
              data: { id: j.id, version: await version(), action: "stage", stage: "ready", note: "Self approval" },
            })
          ).status(),
        ).toBe(403);
        await step("ready", page);
      }
      if (role === "delivery") {
        await post(other, "work", {
          action: "failed",
          id: j.id,
          version: await version(),
          note: "Clinic closed",
          date: "2099-01-01",
        });
        await post(other, "handover", { id: j.id, receivedBy: "Demo clinic" });
        expect((await (await page.request.get(base + "cases/" + j.id)).json()).status).toBe("delivered");
      }
      if (role === "accounts") {
        await other.goto("/dental-lab/invoices");
        await expect(other.getByRole("button", { name: "New invoice" })).toBeVisible();
        const receipt = await post(other, "invoices", {
          clientId: c.id,
          caseIds: [j.id],
          extraItems: [{ service: "Repair", units: 1, rate: 150 }],
          send: true,
        });
        await post(other, "invoices/" + receipt.id + "/payments", { amount: 150, mode: "cash" });
        expect((await (await other.request.get(base + "invoices/" + receipt.id)).json()).status).toBe("paid");
      }
      expect((await other.request.get(base + "invoices")).status()).toBe(role === "accounts" ? 200 : 403);
      expect(
        (await other.request.post(base + "work", { data: { action: "assign", id: staff.id, role: "manager" } })).status(),
      ).toBe(403);
    }
  } finally {
    await other.close();
  }
});

test("order quantities persist through editing and invoice calculation @mobile", async ({page,isMobile}) => {
  test.setTimeout(90000);
  await login(page);
  const tag = isMobile ? "Phone" : "Wide";
  const client = await post(page, "clients", {name: tag+" Units Clinic", doctorName:"Demo"});
  const rate = await post(page, "rates", {name:tag+" Units Crown",material:"Zirconia",unit:"tooth",rate:125});
  await page.goto("/dental-lab/cases/new");
  await page.locator("select").filter({has:page.locator('option[value="'+client.id+'"]')}).selectOption(client.id);
  await page.getByPlaceholder("e.g. R. Shah").fill(tag+" Unit Test");
  await page.locator("select").filter({has:page.locator('option[value="'+rate.id+'"]')}).selectOption(rate.id);
  const button = (name:string) => page.getByRole("button",{name,exact:true}).filter({visible:true}).first();
  const first = page.getByRole("textbox", {name:"Units for item 1",exact:true});
  await expect(button("Decrease units for item 1")).toBeDisabled();
  await button("11").click();
  await button("12").click();
  await expect(first).toHaveValue("2");
  await button("Increase units for item 1").click();
  await expect(first).toHaveValue("3");
  await button("Decrease units for item 1").click();
  await first.clear();
  await expect(first).toHaveValue("");
  await expect(button("Add order")).toBeDisabled();
  await first.fill("65");
  await expect(button("Add order")).toBeDisabled();
  await first.fill("64");
  await expect(button("Increase units for item 1")).toBeDisabled();
  await button("Use teeth (2)").click();
  await expect(first).toHaveValue("2");
  await first.fill("12");
  await button("13").click();
  await expect(first).toHaveValue("12");
  await page.getByRole("button",{name:/Add another item/}).click();
  await page.getByPlaceholder("e.g. PFM crown").fill("Custom tray");
  await button("Increase units for item 2").click();
  await expect(page.getByLabel("Units for item 2",{exact:true})).toHaveValue("2");
  await expect(first).toHaveValue("12");
  const saved = page.waitForResponse(r=>r.url().endsWith("/dental-lab/cases")&&r.request().method()==="POST");
  await button("Add order").click();
  const row=await (await saved).json();
  expect(row.units).toBe(12);
  const sibling = await page.request.get(base + "cases/" + row.items[1].id);
  expect((await sibling.json()).units).toBe(2);
  await button("Edit details").click();
  await expect(first).toHaveValue("12");
  await first.fill("5");
  const changed=page.waitForResponse(r=>r.url().endsWith("/cases/"+row.id)&&r.request().method()==="PUT");
  await button("Save").click();
  expect((await (await changed).json()).units).toBe(5);
  const bill=await post(page,"invoices",{clientId:client.id,caseIds:[row.id],gstRate:0});
  expect(bill.total).toBe(625);
});
