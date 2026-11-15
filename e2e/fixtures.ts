import AxeBuilder from "@axe-core/playwright";
import { test as base, expect } from "@playwright/test";
import { API_URL } from "../playwright.config";

export type DataSet = "sample" | "empty" | "large";

type ConsoleGuard = {
  /** Lets one kind of expected console error through, such as a 404 the test causes on purpose. */
  allow: (pattern: string | RegExp) => void;
  allowed: (string | RegExp)[];
};

type Fixtures = {
  /** The data loaded before the test: sample unless the test says otherwise. */
  data: DataSet;
  consoleGuard: ConsoleGuard;
  /** Runs axe (WCAG 2.1 A and AA) on the page as it is now. */
  checkPage: (label?: string) => Promise<void>;
};

// Axe rules switched off, each with its reason. None are switched off.
const DISABLED_AXE_RULES: string[] = [];

export const test = base.extend<Fixtures>({
  data: ["sample", { option: true }],

  consoleGuard: async ({}, use) => {
    const allowed: (string | RegExp)[] = [];
    await use({ allowed, allow: (pattern) => allowed.push(pattern) });
  },

  page: async ({ page, data, request, consoleGuard }, use, testInfo) => {
    const reset = await request.post(`${API_URL}/api/test/reset`, { data: { data }, timeout: 60_000 });
    expect(reset.status(), "resetting the test data").toBe(204);

    const errors: string[] = [];
    const offsite: string[] = [];
    page.on("console", (message) => {
      if (message.type() !== "error") return;
      const text = message.text();
      const expected = consoleGuard.allowed.some((p) => (typeof p === "string" ? text.includes(p) : p.test(text)));
      if (!expected) errors.push(text);
    });
    page.on("pageerror", (error) => errors.push(`Uncaught: ${error.message}`));
    page.on("request", (req) => {
      const url = new URL(req.url());
      if (url.protocol === "data:" || url.protocol === "blob:") return;
      if (url.hostname !== "127.0.0.1") offsite.push(req.url());
    });

    await use(page);

    expect(errors, `console errors in "${testInfo.title}"`).toEqual([]);
    expect(offsite, "requests that left 127.0.0.1").toEqual([]);
  },

  checkPage: async ({ page }, use) => {
    await use(async (label?: string) => {
      // Let any opening animation finish, so contrast is measured on the final colors.
      await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => null))));
      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .disableRules(DISABLED_AXE_RULES)
        .analyze();
      const problems = results.violations.map(
        (v) => `${v.id}: ${v.help} (${v.nodes.map((n) => n.target.join(" ")).join(", ")})`,
      );
      expect(problems, `axe on ${label ?? page.url()}`).toEqual([]);
    });
  },
});

export { expect };
