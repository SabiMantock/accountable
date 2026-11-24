// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderUi } from "../test/render";
import { NotFound } from "./NotFound";
import { ServerDown } from "./ServerDown";

describe("NotFound", () => {
  it.each([
    ["organization", "/organizations", "Back to organizations"],
    ["contact", "/contacts", "Back to contacts"],
    ["deal", "/deals", "Back to deals"],
  ] as const)("names the %s and links back to its table (UI-7)", (kind, path, link) => {
    renderUi(<NotFound kind={kind} />);
    expect(screen.getByRole("region", { name: `This ${kind} doesn't exist. It may have been deleted.` })).toBeTruthy();
    expect(screen.getByRole("link", { name: link }).getAttribute("href")).toBe(path);
    expect(document.title).toBe("Not found · Accountable");
  });
});

describe("ServerDown", () => {
  it("has no Try again when there is nothing to try", () => {
    renderUi(<ServerDown />);
    expect(screen.getByRole("alert").textContent).toContain("Check that npm run dev is still running");
    expect(screen.queryByRole("button")).toBeNull();
  });
});
