// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, describe, expect, it } from "vitest";
import { useRecordId } from "./useRecordId";

function Page() {
  return <output>{String(useRecordId())}</output>;
}

afterEach(cleanup);

describe("useRecordId", () => {
  it.each([
    ["/deals/12", "12"],
    ["/deals/abc", "NaN"],
    ["/deals/12x", "NaN"],
    ["/deals/-1", "NaN"],
    ["/deals/1.5", "NaN"],
    ["/deals", "NaN"],
  ])("reads %s as %s", (path, id) => {
    const router = createMemoryRouter([{ path: "/deals/:id?", element: <Page /> }], { initialEntries: [path] });
    render(<RouterProvider router={router} />);
    expect(screen.getByRole("status").textContent).toBe(id);
  });
});
