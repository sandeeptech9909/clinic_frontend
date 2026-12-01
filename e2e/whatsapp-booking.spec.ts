import { expect, test } from "@playwright/test";
import { freshPatient, signIn, text, whatsapp } from "./helpers";

test.describe("WhatsApp booking", () => {
  test("a patient books on WhatsApp, the bot answers, and the desk sees the visit and the replies", async ({ page, request }) => {
    const patient = freshPatient("Wa");
    const from = `91${patient.phone}`;

    // A new number chooses its language once, with buttons; then the booking starts.
    expect(await whatsapp(request, from, text("BOOK city-clinic"))).toMatch(/Choose your language/);
    expect(
      await whatsapp(request, from, { type: "interactive", interactive: { type: "button_reply", button_reply: { id: "kw:english", title: "English" } } }),
    ).toMatch(/Which doctor/);
    expect(await whatsapp(request, from, text("1"))).toMatch(/available on these days/);
    expect(await whatsapp(request, from, text("1"))).toMatch(/patient's full name/);
    expect(await whatsapp(request, from, text(patient.full))).toMatch(/gender/);
    // A tapped button arrives as an interactive reply, not text.
    expect(
      await whatsapp(request, from, { type: "interactive", interactive: { type: "button_reply", button_reply: { id: "opt_2", title: "2. Female" } } }),
    ).toMatch(/age/);
    expect(await whatsapp(request, from, text("29"))).toMatch(/Do you agree/);
    expect(await whatsapp(request, from, text("YES"))).toMatch(/Booking confirmed/);
    expect(await whatsapp(request, from, text("status"))).toMatch(/Queue no\.: \d+/);
    // A voice note is answered, not dropped.
    expect(await whatsapp(request, from, { type: "audio", audio: { id: "media" } })).toMatch(/text only/);
    await whatsapp(request, from, text("kya doctor aaj aayenge?"));

    await signIn(page);
    await page.goto("/app/queue");
    await expect(page.locator("article").filter({ hasText: patient.full })).toBeVisible();

    // The desk reads the whole chat like WhatsApp, and answers it within the 24-hour window.
    await page.goto("/app/messages");
    await page.getByRole("button", { name: new RegExp(patient.full) }).click();
    await expect(page.getByText("kya doctor aaj aayenge?")).toBeVisible();
    await expect(page.getByText("[voice note]")).toBeVisible();
    await expect(page.getByText("Booking assistant").first()).toBeVisible();
    await expect(page.getByText("Booking confirmed").first()).toBeVisible();
    await page.getByLabel(`Reply to ${patient.full}`).fill("Yes, the doctor is in from 10 am.");
    await page.getByRole("button", { name: "Send reply" }).click();
    await expect(page.getByText("Yes, the doctor is in from 10 am.")).toBeVisible();
    await expect(page.getByText("Clinic desk").first()).toBeVisible();
  });
});
