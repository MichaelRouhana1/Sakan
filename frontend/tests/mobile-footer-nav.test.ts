import assert from "node:assert/strict";
import { test } from "node:test";

import {
  CAMPUS_MOBILE_TABS,
  HOST_MOBILE_TABS,
  MOBILE_FOOTER_BAR_HEIGHT,
  RENTER_MOBILE_TABS,
  androidAboveGlassDockBottom,
  androidGlassDockBottom,
  computeMobileTabWidth,
  resolveMobileNavTarget,
  resolveTabLabel,
  shouldNavigateOnTabPress,
} from "../constants/mobileNavConfig.ts";
import {
  __resetMobileFooterStoreForTests,
  acquireMobileFooterSuppression,
  getMobileFooterSuppressed,
  getMobileFooterVisible,
  setMobileFooterVisible,
} from "../features/navigation/mobileFooterStore.ts";
import {
  requestOpenMatcher,
  subscribeOpenMatcher,
} from "../features/navigation/matcherBridge.ts";

test("resolveMobileNavTarget maps Renter, Host, and Campus routes accurately", () => {
  assert.deepEqual(resolveMobileNavTarget("/"), {
    section: "renter",
    activeTab: "search",
    isHomeAlias: true,
  });
  assert.deepEqual(resolveMobileNavTarget("/search"), {
    section: "renter",
    activeTab: "search",
    isHomeAlias: false,
  });
  assert.deepEqual(resolveMobileNavTarget("/search/?city=beirut"), {
    section: "renter",
    activeTab: "search",
    isHomeAlias: false,
  });
  assert.deepEqual(resolveMobileNavTarget("/saved"), {
    section: "renter",
    activeTab: "saved",
    isHomeAlias: false,
  });
  assert.deepEqual(resolveMobileNavTarget("/profile"), {
    section: "renter",
    activeTab: "profile",
    isHomeAlias: false,
  });

  // Host routes
  assert.deepEqual(resolveMobileNavTarget("/hosting/listing"), {
    section: "host",
    activeTab: "listings",
    isHomeAlias: false,
  });
  assert.deepEqual(resolveMobileNavTarget("/hosting/analytics"), {
    section: "host",
    activeTab: "analytics",
    isHomeAlias: false,
  });
  assert.deepEqual(resolveMobileNavTarget("/hosting/listing/abc123/analytics"), {
    section: "host",
    activeTab: "analytics",
    isHomeAlias: false,
  });
  assert.deepEqual(resolveMobileNavTarget("/hosting/credits"), {
    section: "host",
    activeTab: "credits",
    isHomeAlias: false,
  });
  assert.deepEqual(resolveMobileNavTarget("/host-profile"), {
    section: "host",
    activeTab: "host-profile",
    isHomeAlias: false,
  });

  // Campus routes (`/campus` aliases to the default Calculator tab on mobile)
  assert.deepEqual(resolveMobileNavTarget("/campus"), {
    section: "campus",
    activeTab: "calculator",
    isHomeAlias: true,
  });
  assert.deepEqual(resolveMobileNavTarget("/campus/calculator"), {
    section: "campus",
    activeTab: "calculator",
    isHomeAlias: false,
  });
  assert.deepEqual(resolveMobileNavTarget("/campus/calendar"), {
    section: "campus",
    activeTab: "calendar",
    isHomeAlias: false,
  });
  assert.deepEqual(resolveMobileNavTarget("/campus/schedule"), {
    section: "campus",
    activeTab: "schedule",
    isHomeAlias: false,
  });
  assert.deepEqual(resolveMobileNavTarget("/campus/benefits"), {
    section: "campus",
    activeTab: "benefits",
    isHomeAlias: false,
  });
});

test("resolveMobileNavTarget suppresses detail, wizard, and admin routes", () => {
  const hiddenPaths = [
    "/listing/abc",
    "/create",
    "/edit/123",
    "/hosting/listing/abc/edit",
    "/hosting/listing/abc/promote",
    "/hosting/listing/abc/renew",
    "/hosting/listing/abc/outcome",
    "/campus/benefits/offer-42",
    "/admin",
    "/admin/users",
    "/oauth-native-callback",
  ];
  for (const path of hiddenPaths) {
    assert.equal(
      resolveMobileNavTarget(path),
      null,
      `Expected mobile footer to be suppressed on ${path}`,
    );
  }
});

test("CAMPUS_MOBILE_TABS exposes the 4 tools directly without a Home tab", () => {
  assert.deepEqual(
    CAMPUS_MOBILE_TABS.map((t) => t.value),
    ["calculator", "calendar", "schedule", "benefits"],
  );
  for (const tab of CAMPUS_MOBILE_TABS) {
    // NativeTabs triggers point at direct children, including the Benefits stack.
    assert.equal(tab.href, "/campus/" + tab.nativeRouteName);
    assert.equal(resolveMobileNavTarget(tab.href)?.activeTab, tab.value);
  }
});

test("shouldNavigateOnTabPress navigates from home aliases, but scrolls on concrete tabs", () => {
  const onHome = resolveMobileNavTarget("/")!;
  assert.equal(shouldNavigateOnTabPress(onHome, "search"), true);
  assert.equal(shouldNavigateOnTabPress(onHome, "saved"), true);

  const onSearch = resolveMobileNavTarget("/search")!;
  assert.equal(shouldNavigateOnTabPress(onSearch, "search"), false);
  assert.equal(shouldNavigateOnTabPress(onSearch, "saved"), true);

  const onCampusHome = resolveMobileNavTarget("/campus")!;
  assert.equal(shouldNavigateOnTabPress(onCampusHome, "calculator"), true);
  assert.equal(shouldNavigateOnTabPress(onCampusHome, "schedule"), true);

  const onCalc = resolveMobileNavTarget("/campus/calculator")!;
  assert.equal(shouldNavigateOnTabPress(onCalc, "calculator"), false);
  assert.equal(shouldNavigateOnTabPress(onCalc, "schedule"), true);
});

test("resolveTabLabel shortens Calculator to Calc below 390px only", () => {
  const calcTab = CAMPUS_MOBILE_TABS.find((t) => t.value === "calculator")!;
  assert.equal(resolveTabLabel(calcTab, 320), "Calc");
  assert.equal(resolveTabLabel(calcTab, 375), "Calc");
  assert.equal(resolveTabLabel(calcTab, 389), "Calc");
  assert.equal(resolveTabLabel(calcTab, 390), "Calculator");
  assert.equal(resolveTabLabel(calcTab, 430), "Calculator");
});

test("computeMobileTabWidth never overflows viewports from 320px to 767px", () => {
  const widths = [320, 360, 375, 390, 430, 767];
  const configs = [
    { count: RENTER_MOBILE_TABS.length, detached: true },
    { count: HOST_MOBILE_TABS.length, detached: false },
    { count: CAMPUS_MOBILE_TABS.length, detached: false },
  ];

  for (const width of widths) {
    for (const cfg of configs) {
      const tabWidth = computeMobileTabWidth(width, cfg.count, cfg.detached);
      assert.ok(tabWidth >= 52, `tabWidth too small (${tabWidth}) at ${width}px`);
      const totalDock =
        tabWidth * cfg.count + 8 + (cfg.detached ? MOBILE_FOOTER_BAR_HEIGHT + 10 : 0);
      assert.ok(
        totalDock <= width - 20,
        `Dock width ${totalDock}px exceeds viewport ${width}px for ${cfg.count} tabs (detached=${cfg.detached})`,
      );
    }
  }
});

test("mobileFooterStore ref-counts overlapping suppressions cleanly", () => {
  __resetMobileFooterStoreForTests();
  assert.equal(getMobileFooterSuppressed(), false);
  assert.equal(getMobileFooterVisible(), false);

  const releaseModal = acquireMobileFooterSuppression();
  const releaseDrawer = acquireMobileFooterSuppression();
  assert.equal(getMobileFooterSuppressed(), true);

  releaseModal();
  assert.equal(getMobileFooterSuppressed(), true);

  // Double-release is a safe no-op
  releaseModal();
  assert.equal(getMobileFooterSuppressed(), true);

  releaseDrawer();
  assert.equal(getMobileFooterSuppressed(), false);

  setMobileFooterVisible(true);
  assert.equal(getMobileFooterVisible(), true);
  __resetMobileFooterStoreForTests();
  assert.equal(getMobileFooterVisible(), false);
});

test("androidAboveGlassDockBottom clears the floating Android dock across all nav bar insets", () => {
  for (const inset of [0, 16, 24, 48]) {
    const dockBottom = androidGlassDockBottom(inset);
    const dockTop = dockBottom + MOBILE_FOOTER_BAR_HEIGHT;
    const pillBottom = androidAboveGlassDockBottom(inset);
    assert.equal(pillBottom, dockTop + 14);
    assert.ok(pillBottom > dockTop, "Floating pill must sit strictly above dock top edge");
  }
});

test("matcherBridge notifies active subscribers and unsubscribes cleanly", () => {
  assert.equal(requestOpenMatcher(), false);
  let calls = 0;
  const unsub = subscribeOpenMatcher(() => {
    calls += 1;
  });
  assert.equal(requestOpenMatcher(), true);
  assert.equal(calls, 1);
  unsub();
  assert.equal(requestOpenMatcher(), false);
  assert.equal(calls, 1);
});
