// Renders the app, or one component, as the browser would: the real routes, query client
// and providers, with only fetch replaced (see server.ts). Tests that use this need
// "// @vitest-environment jsdom" at the top.
import { QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, vi } from "vitest";
import { queryClient } from "../lib/queryClient";
import { LOCAL_SESSION_STORAGE, LOCAL_TOKEN, SESSION_KEY } from "../lib/session";
import { routes } from "../routes";
import { ToastProvider } from "../ui/Toasts";
import { LOCAL_CONFIG, LOCAL_USER } from "./server";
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

// Each test starts signed in as the local user. A test of the sign-in screen removes it.
beforeEach(() => {
  localStorage.setItem(LOCAL_SESSION_STORAGE, LOCAL_TOKEN);
});

afterEach(() => {
  cleanup();
  queryClient.clear();
});

/**
 * The whole app, opened at `path`. It starts signed in as the local user, with the
 * session already known, so the page draws on the first render. With `signedIn: false`
 * it starts as a browser does: the gate has to ask for the config, the session and the
 * person, as SignedIn.test.tsx checks.
 */
export function renderApp(path: string, { signedIn = true }: { signedIn?: boolean } = {}) {
  if (signedIn) {
    queryClient.setQueryData(["config"], LOCAL_CONFIG);
    queryClient.setQueryData(SESSION_KEY, "signedIn");
    queryClient.setQueryData(["me"], LOCAL_USER);
  }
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
