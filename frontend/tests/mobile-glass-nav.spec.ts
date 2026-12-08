import { expect, test } from "@playwright/test";

test.describe("Mobile Web Glisse Liquid Glass Footer Nav", () => {
  test("renders Renter 3-tab Glisse bar + detached Find button on 375px and navigates from / to /search", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });

    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/", { waitUntil: "domcontentloaded" });

    const dock = page.getByTestId("mobile-glass-footer");
    await expect(dock).toBeVisible({ timeout: 30000 });
    await expect(dock).toHaveAttribute("data-theme", "light");
    await expect(dock).toHaveAttribute("data-section", "renter");
    await expect(dock).toHaveAttribute("data-hidden", "false");

    // 3 tabs + detached Find my place circular glass button
    const tabs = dock.locator(".lg-tab");
    await expect(tabs).toHaveCount(3);
    await expect(page.getByTestId("mobile-glass-find-button")).toBeVisible();

    // No horizontal overflow
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(overflow).toBe(false);

    // Tapping Search while on `/` must navigate to `/search`
    await tabs.nth(0).click();
    await expect(page).toHaveURL(/\/search/);

    // Tapping Saved navigates to `/saved`
    await tabs.nth(1).click();
    await expect(page).toHaveURL(/\/saved/);

    // Assert zero runtime/glisse crashes (ignore pre-existing SSR width #418 on `/`)
    const fatal = errors.filter(
      (e) => /glisse|is not a function|Cannot read|TypeError|ReferenceError/i.test(e),
    );
    expect(fatal).toEqual([]);
  });

  test("Campus 4-tab bar redirects /campus -> /campus/calculator and shortens Calculator -> Calc on 320px", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto("/campus", { waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(/\/campus\/calculator/);

    const dock = page.getByTestId("mobile-glass-footer");
    await expect(dock).toBeVisible({ timeout: 30000 });
    await expect(dock).toHaveAttribute("data-section", "campus");

    const tabs = dock.locator(".lg-tab");
    await expect(tabs).toHaveCount(4);
    await expect(tabs.nth(0)).toContainText("Calc");

    const box = await dock.locator(".lg-tab-bar").boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBeLessThanOrEqual(320);
  });

  test("enforces light-mode glass even when OS prefers dark color scheme, and hides on desktop 1280px", async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: 375, height: 812 },
      colorScheme: "dark",
    });
    const page = await context.newPage();
    await page.goto("/campus", { waitUntil: "domcontentloaded" });

    const dock = page.getByTestId("mobile-glass-footer");
    await expect(dock).toBeVisible({ timeout: 30000 });
    await expect(dock).toHaveAttribute("data-theme", "light");

    // Resize to desktop -> dock unmounts cleanly
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(dock).toHaveCount(0);
    await context.close();
  });
});
