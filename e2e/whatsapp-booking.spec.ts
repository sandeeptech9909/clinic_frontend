import { expect, test } from "@playwright/test";
import { freshPatient, signIn, text, whatsapp } from "./helpers";

test.describe("WhatsApp booking", () => {
  test("a patient books on WhatsApp, the bot answers, and the desk sees the visit and the replies @mobile", async ({ page, request, isMobile }) => {
    test.setTimeout(100000);
    const capture = async (view: string) => {
      for (const width of isMobile ? [320,390] : [768,1024,1440]) {
        await page.setViewportSize({width,height:width===320?640:900});
        if (view==="thread") await pBottom();
        await page.waitForTimeout(200);
        const main=page.locator("main").last();
        expect.soft(await main.evaluate(el=>el.scrollWidth-el.clientWidth),view+" "+width).toBeLessThanOrEqual(2);
        if(process.env.CRM_DIR) await page.screenshot({path:process.env.CRM_DIR+"/"+view+"-"+width+".png",animations:"disabled",scale:"css"});
      }
    };
    const patient = { ...freshPatient("Wa"), full: isMobile ? "Maya Kapoor" : "Kavya Mehta" };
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
    await page.goto("/app");
    await expect(page.getByRole("region",{name:"Expected"}).getByText(patient.full)).toBeVisible();
    await page.getByRole("article").filter({hasText:patient.full}).getByRole("button",{name:"Check in"}).click();
    await expect(page.getByRole("region",{name:"Waiting room"}).getByText(patient.full)).toBeVisible();
    await page.locator("[data-app-scroll]").evaluate(el=>el.scrollTop=0);
    await capture("dashboard");
    await page.getByRole("button",{name:"List view"}).click();
    await expect(page.locator("#todays-patients table")).toBeVisible();
    await page.getByRole("button",{name:"Board view"}).click();
    await page.goto("/app/messages");
    await expect(page.getByRole("button",{name:new RegExp(patient.full)})).toBeVisible();
    await capture("inbox");
    await page.getByRole("button",{name:/Can reply/}).click();
    await page.getByRole("button", { name: new RegExp(patient.full) }).click();
    await expect(page.getByText("kya doctor aaj aayenge?")).toBeVisible();
    await expect(page.getByText("[voice note]")).toBeVisible();
    await expect(page.getByText("Booking assistant").first()).toBeVisible();
    await expect(page.getByText("Booking confirmed").first()).toBeVisible();
    await page.getByRole("button",{name:"Acknowledge",exact:true}).click();
    await expect(page.getByLabel(`Reply to ${patient.full}`)).toHaveValue(/Thanks for your message/);
    await pBottom();
    await capture("thread");
    async function pBottom() {
      await page.locator(".chat-wallpaper").evaluate(el => el.scrollTop = el.scrollHeight);
    }
    await page.getByLabel(`Reply to ${patient.full}`).fill("Yes, the doctor is in from 10 am.");
    await page.getByRole("button", { name: "Send reply" }).click();
    await expect(page.locator(".chat-wallpaper").getByText("Yes, the doctor is in from 10 am.")).toBeVisible();
    await expect(page.getByText("Clinic desk").first()).toBeVisible();
  });
});
