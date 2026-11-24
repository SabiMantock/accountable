// Renders the app, or one component, as the browser would: the real routes, query client
// and providers, with only fetch replaced (see server.ts). Tests that use this need
// "// @vitest-environment jsdom" at the top.
import { QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, vi } from "vitest";
import { queryClient } from "../lib/queryClient";
import { routes } from "../routes";
import { ToastProvider } from "../ui/Toasts";
import { Tooltip } from "radix-ui";

// What jsdom doesn't have and the components call.
class FakeResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
vi.stubGlobal("ResizeObserver", FakeResizeObserver);
vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
Element.prototype.scrollIntoView = () => {};
Element.prototype.hasPointerCapture = () => false;
Element.prototype.setPointerCapture = () => {};
Element.prototype.releasePointerCapture = () => {};

afterEach(() => {
  cleanup();
  queryClient.clear();
});

/** The whole app, opened at `path`. */
export function renderApp(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const user = userEvent.setup();
  const view = render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { user, router, ...view };
}

/** One component, inside a router, the query client, toasts and tooltips. */
export function renderUi(ui: ReactNode, path = "/") {
  const router = createMemoryRouter(
    [
      {
        path: "*",
        element: (
          <Tooltip.Provider>
            <ToastProvider>{ui}</ToastProvider>
          </Tooltip.Provider>
        ),
      },
    ],
    { initialEntries: [path] },
  );
  const user = userEvent.setup();
  const view = render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { user, router, ...view };
}
