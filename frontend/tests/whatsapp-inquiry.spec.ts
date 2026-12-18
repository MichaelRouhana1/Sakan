import { test, expect, type Page } from "@playwright/test";

declare global {
  interface Window {
    inquiryTest: { opened: string[]; blocked: boolean; openerCleared: boolean };
  }
}

const listing = {
  id: "inquiry-test", posterId: "test-host", status: "active", availability: "available",
  listingType: "studio", title: "Bright studio in Hamra", area: "Hamra", monthlyRentUsd: 650,
  whatsappNumber: "+96171123456", contactPhone: "+96171123456", contactName: "Test host",
  listingPosterRole: "landlord", targetAudience: "students_professionals", photos: [],
  description: "A comfortable home near campus.", amenities: [], createdAt: "2026-10-01",
};

async function setup(page: Page, overrides: Record<string, unknown> = {}, analyticsFails = false) {
  let taps = 0;
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/contact-tap")) {
      taps++;
      await route.fulfill({ status: analyticsFails ? 500 : 200, json: { data: {} } });
    } else {
      await route.fulfill({ json: { data: path === "/api/listings/inquiry-test" ? { ...listing, ...overrides } : [] } });
    }
  });
  await page.addInitScript(() => {
    window.inquiryTest = { opened: [], blocked: false, openerCleared: false };
    window.open = (() => {
      if (window.inquiryTest.blocked) return null;
      const tab = {
        opener: window as Window | null,
        location: { replace: (url: string) => {
          window.inquiryTest.openerCleared = tab.opener === null;
          window.inquiryTest.opened.push(url);
        } },
        close: () => {},
      };
      return tab as unknown as Window;
    }) as typeof window.open;
  });
  await page.goto("/listing/inquiry-test");
  await expect(page.getByText("Bright studio in Hamra").first()).toBeVisible();
  return () => taps;
}

const dialog = (page: Page) => page.getByTestId("whatsapp-inquiry-dialog");
const contact = (page: Page) => page.getByRole("button", { name: /^(WhatsApp|Contact on WhatsApp)$/ });
const opened = (page: Page) => page.evaluate(() => window.inquiryTest.opened);
const openButton = (page: Page) => page.getByRole("button", { name: "Open WhatsApp", exact: true });
const next = (page: Page) => dialog(page).getByRole("button", { name: "Next", exact: true }).click();
const listingUrl = "https://studently.app/listing/inquiry-test";

async function advanceToPreview(page: Page) {
  await next(page);
  await next(page);
  await next(page);
}

for (const viewport of [{ width: 1440, height: 1100 }, { width: 390, height: 844 }]) {
  test.describe(`${viewport.width}px layout`, () => {
    test.use({ viewport });

    test("one question at a time, listing preview and exact WhatsApp text", async ({ page }) => {
      const photo = "https://images.example.com/main.jpg";
      await page.route(photo, route => route.fulfill({ path: "assets/images/listing-bed-placeholder.png", contentType: "image/png" }));
      const taps = await setup(page, { photos: [{ url: photo }], coverUrl: "https://images.example.com/other.jpg" }, true);
      await contact(page).click();
      await expect(dialog(page)).toBeVisible();
      expect(await opened(page)).toEqual([]);
      expect(taps()).toBe(0);
      await expect(dialog(page).getByRole("textbox")).toHaveCount(0);
      await expect(page.getByTestId("whatsapp-message-preview")).toHaveCount(0);
      const date = page.getByTestId("whatsapp-inquiry-moveInDate");
      await date.click();
      await page.getByRole("button", { name: "Next month" }).click();
      await page.getByTestId(/whatsapp-inquiry-moveInDate-day-.*-15$/).click();
      await expect(date).toContainText(/15 [A-Z][a-z]{2} \d{4}/);
      const selected = (await date.innerText()).match(/15 [A-Z][a-z]{2} \d{4}/)![0];
      await next(page);
      await expect(dialog(page).getByRole("textbox")).toHaveCount(1);
      await page.getByTestId("whatsapp-inquiry-household").fill("2 students — ليلى & Zoë");
      await next(page);
      await expect(dialog(page).getByRole("textbox")).toHaveCount(1);
      await page.getByTestId("whatsapp-inquiry-rentAcceptance").fill("Yes + utilities?");
      await next(page);
      await expect(dialog(page).getByRole("textbox")).toHaveCount(0);
      await expect(dialog(page)).toHaveCSS("height", `${viewport.height}px`);
      const skip = await dialog(page).getByRole("button", { name: /Skip/ }).boundingBox();
      const open = await openButton(page).boundingBox();
      expect(skip!.y).toBe(open!.y);
      expect(skip!.x).toBeLessThan(open!.x);
      const card = page.getByTestId("whatsapp-preview-listing");
      await expect(card).toContainText(listing.title);
      await expect(card).toContainText("$650/mo · Hamra");
      await expect(card.locator("img")).toHaveAttribute("src", photo);
      await page.getByRole("button", { name: "Previous question" }).click();
      await expect(page.getByTestId("whatsapp-inquiry-rentAcceptance")).toHaveValue("Yes + utilities?");
      await next(page);
      const preview = await page.getByTestId("whatsapp-preview-text").innerText();
      expect(preview.endsWith(listingUrl)).toBe(true);
      expect(preview).toContain(`Hi! I'm interested in the ${listing.title}. I'd like to move in on ${selected}.`);
      expect(preview).toContain("It would be 2 students - ليلى & Zoë. Yes + utilities?");
      await page.screenshot({ path: test.info().outputPath("inquiry-filled.png"), fullPage: true });
      await openButton(page).click();
      await expect(dialog(page)).toBeHidden();
      const urls = await opened(page);
      expect(urls).toHaveLength(1);
      expect(new URL(urls[0]).searchParams.get("text")).toBe(preview);
      expect(await page.evaluate(() => window.inquiryTest.openerCleared)).toBe(true);
      await expect.poll(taps).toBe(1);
    });

    test("empty Open works, Skip discards typed answers, each new sheet resets", async ({ page }) => {
      const taps = await setup(page);
      await contact(page).click();
      await advanceToPreview(page);
      const empty = await page.getByTestId("whatsapp-preview-text").innerText();
      expect(empty).toBe(`Hi! I'm interested in the ${listing.title}.\n\nIs it still available?\n${listingUrl}`);
      await openButton(page).click();
      await expect(dialog(page)).toBeHidden();
      await contact(page).click();
      await next(page);
      await page.getByTestId("whatsapp-inquiry-household").fill("Do not send me");
      await page.getByRole("button", { name: "Skip — message anyway", exact: true }).click();
      await expect(dialog(page)).toBeHidden();
      const urls = await opened(page);
      expect(urls).toHaveLength(2);
      for (const url of urls) expect(new URL(url).searchParams.get("text")).toBe(empty);
      await expect.poll(taps).toBe(2);
      await contact(page).click();
      await next(page);
      await expect(page.getByTestId("whatsapp-inquiry-household")).toHaveValue("");
    });

    test("Close, Escape and backdrop cancel; focus stays in modal and returns to CTA", async ({ page }) => {
      const taps = await setup(page);
      for (const method of ["close", "escape", "backdrop"]) {
        await contact(page).focus();
        await contact(page).press("Enter");
        await expect(dialog(page)).toBeVisible();
        await next(page);
        await page.getByTestId("whatsapp-inquiry-household").fill("discard");
        for (let i = 0; i < 18; i++) {
          await page.keyboard.press(i < 9 ? "Tab" : "Shift+Tab");
          expect(await dialog(page).evaluate((node) => node.contains(document.activeElement))).toBe(true);
        }
        if (method === "close") await page.getByRole("button", { name: "Close inquiry" }).click();
        if (method === "escape") await page.keyboard.press("Escape");
        if (method === "backdrop") await page.getByTestId("whatsapp-inquiry-backdrop").click({ position: { x: 2, y: 2 } });
        await expect(dialog(page)).toBeHidden();
        await expect(contact(page)).toBeFocused();
      }
      expect(await opened(page)).toEqual([]);
      expect(taps()).toBe(0);
    });

    test("blocked handoff preserves answers and retry records just one lead", async ({ page }) => {
      const taps = await setup(page);
      await page.evaluate(() => { window.inquiryTest.blocked = true; });
      await contact(page).click();
      await next(page);
      await page.getByTestId("whatsapp-inquiry-household").fill("2 workers");
      await next(page);
      await next(page);
      await openButton(page).click();
      await expect(page.getByRole("alert")).toContainText("Couldn’t open WhatsApp");
      await expect(page.getByTestId("whatsapp-preview-text")).toContainText("2 workers");
      expect(taps()).toBe(0);
      await page.evaluate(() => { window.inquiryTest.blocked = false; });
      // Dispatch both clicks in one event-loop turn to exercise the synchronous lock.
      await openButton(page).evaluate((node) => { (node as HTMLElement).click(); (node as HTMLElement).click(); });
      await expect(dialog(page)).toBeHidden();
      expect(await opened(page)).toHaveLength(1);
      await expect.poll(taps).toBe(1);
    });

    test("room-card contact shows the pending notice separately from the message", async ({ page }) => {
      const taps = await setup(page, { availability: "pending", isPbsa: true, pbsaRoomTypes: [{ id: "room-1", name: "Ensuite room", category: "ensuite", monthlyRentUsd: 450, photos: [], features: [] }] });
      await page.getByText("Ensuite room", { exact: true }).locator("..").getByRole("button", { name: "WhatsApp", exact: true }).click();
      await expect(dialog(page)).toBeVisible();
      await expect(page.getByText("This listing is under offer. You can still contact the host.")).toBeVisible();
      await advanceToPreview(page);
      await expect(page.getByTestId("whatsapp-preview-text")).not.toContainText("under offer");
      await expect(page.getByTestId("whatsapp-preview-listing")).toContainText("$650/mo");
      expect(await opened(page)).toEqual([]);
      expect(taps()).toBe(0);
    });

    test("rented hides active WhatsApp CTAs and leaves Call available", async ({ page }) => {
      await setup(page, { availability: "rented", isPbsa: true });
      await expect(contact(page)).toHaveCount(0);
      await expect(page.getByRole("button", { name: "WhatsApp", exact: true })).toHaveCount(0);
      await expect(page.getByRole("button", { name: /^(Call listing|Call the poster)$/ })).toBeVisible();
      await expect(dialog(page)).toBeHidden();
      expect(await opened(page)).toEqual([]);
    });

    test("an unusable WhatsApp phone cannot open the sheet", async ({ page }) => {
      const taps = await setup(page, { whatsappNumber: "123" });
      await expect(contact(page)).toHaveCount(0);
      await expect(page.getByRole("button", { name: /^(Call listing|Call the poster)$/ })).toBeVisible();
      await expect(dialog(page)).toBeHidden();
      expect(taps()).toBe(0);
    });

    test("a listing that becomes rented closes the sheet without opening or tracking", async ({ page }) => {
      const state = { availability: "available" };
      const taps = await setup(page, state);
      await contact(page).click();
      await next(page);
      await page.getByTestId("whatsapp-inquiry-household").fill("2 students");
      state.availability = "rented";
      // Make the cached listing stale and exercise the normal return-to-app refetch.
      await page.clock.setFixedTime(Date.now() + 60_000);
      await page.evaluate(() => window.dispatchEvent(new Event("visibilitychange")));
      await expect(contact(page)).toHaveCount(0);
      await expect(dialog(page)).toBeHidden();
      expect(await opened(page)).toEqual([]);
      expect(taps()).toBe(0);
    });

    test("long answers wrap without horizontal overflow; controls remain reachable", async ({ page }) => {
      await setup(page);
      await contact(page).click();
      await next(page);
      await page.getByTestId("whatsapp-inquiry-household").fill("2 students " + "A".repeat(300));
      await next(page);
      await next(page);
      const preview = page.getByTestId("whatsapp-preview-text");
      await expect(preview).toContainText("A".repeat(300));
      expect(await preview.evaluate((node) => node.scrollWidth <= node.clientWidth + 1)).toBe(true);
      await expect(openButton(page)).toBeInViewport();
      await expect(page.getByRole("button", { name: "Skip — message anyway", exact: true })).toBeInViewport();
      await page.getByRole("button", { name: "Close inquiry" }).click();
      await expect(dialog(page)).toBeHidden();
    });
  });
}
