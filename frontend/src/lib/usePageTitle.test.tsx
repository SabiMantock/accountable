// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { usePageTitle } from "./usePageTitle";

describe("usePageTitle", () => {
  it("names the page, and follows the record's name once it's loaded", () => {
    const { rerender } = renderHook(({ title }) => usePageTitle(title), {
      initialProps: { title: undefined as string | undefined },
    });
    expect(document.title).toBe("Accountable");
    act(() => rerender({ title: "Booking engine" }));
    expect(document.title).toBe("Booking engine · Accountable");
  });
});
