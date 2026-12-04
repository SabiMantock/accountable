// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { readSession } from "../lib/session";
import { renderUi } from "../test/render";
import { LOCAL_CONFIG, SUPABASE_CONFIG } from "../test/server";
import { ServerDown } from "./ServerDown";

describe("ServerDown (UI-6)", () => {
  it("tells local mode to check npm run dev", async () => {
    await readSession(LOCAL_CONFIG);
    renderUi(<ServerDown onRetry={() => {}} />);
    const alert = screen.getByRole("alert", { name: "Accountable's server isn't responding." });
    expect(alert.textContent).toContain("Check that npm run dev is still running, then try again.");
    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
  });

  it("tells the built app's users to check their connection", async () => {
    await readSession(SUPABASE_CONFIG);
    renderUi(<ServerDown />);
    const alert = screen.getByRole("alert", { name: "Accountable's server isn't responding." });
    expect(alert.textContent).toContain("Check your internet connection, then try again.");
    expect(alert.textContent).not.toContain("npm");
  });
});
