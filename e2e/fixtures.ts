import AxeBuilder from "@axe-core/playwright";
import { test as base, expect } from "@playwright/test";
import { API_URL, WEB_URL } from "../playwright.config";

export type DataSet = "sample" | "empty" | "large";

/** The local session, as "Sign in as local user" stores it (frontend/src/lib/session.ts). */
export const LOCAL_SESSION = { name: "accountable-session", value: "local" };
export const LOCAL_TOKEN = "local";

type StoredItem = { name: string; value: string };

type ConsoleGuard = {
  /** Lets one kind of expected console error through, such as a 404 the test causes on purpose. */
  allow: (pattern: string | RegExp) => void;
  allowed: (string | RegExp)[];
};

type Fixtures = {
  /** The data loaded before the test: sample unless the test says otherwise. */
  data: DataSet;
  /** Starts signed in as the local user, unless the test says false. */
  signedIn: boolean;
  /** "unnamed" starts the local user without a name, as at a first sign-in (USER-1). */
  localUser: "named" | "unnamed";
  /**
   * What the app's localStorage holds before the first page opens, such as the theme. Use
   * this, not storageState, which the fixture builds from it and from `signedIn`.
   */
  appStorage: StoredItem[];
  consoleGuard: ConsoleGuard;
  /** Runs axe (WCAG 2.1 A and AA) on the page as it is now. */
  checkPage: (label?: string) => Promise<void>;
};

// Axe rules switched off, each with its reason. None are switched off.
const DISABLED_AXE_RULES: string[] = [];

export const test = base.extend<Fixtures>({
  data: ["sample", { option: true }],
  signedIn: [true, { option: true }],
  localUser: ["named", { option: true }],
  appStorage: [[], { option: true }],

  // Stored before the first page opens, so only sign-in.spec.ts goes through the screen.
  storageState: async ({ signedIn, appStorage }, use) => {
    const items = signedIn ? [...appStorage, LOCAL_SESSION] : appStorage;
    await use({ cookies: [], origins: [{ origin: WEB_URL, localStorage: items }] });
  },

  // The tests' own calls to the API sign in with the local token. The browser doesn't get
  // this header, so a page that forgets to send its own token fails.
  request: async ({ playwright }, use) => {
    const context = await playwright.request.newContext({
      extraHTTPHeaders: { Authorization: `Bearer ${LOCAL_TOKEN}` },
    });
    await use(context);
    await context.dispose();
  },

  consoleGuard: async ({}, use) => {
    const allowed: (string | RegExp)[] = [];
    await use({ allowed, allow: (pattern) => allowed.push(pattern) });
  },

  page: async ({ page, data, localUser, request, consoleGuard }, use, testInfo) => {
    const reset = await request.post(`${API_URL}/api/test/reset`, {
      data: { data, local_user: localUser },
      timeout: 60_000,
    });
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
