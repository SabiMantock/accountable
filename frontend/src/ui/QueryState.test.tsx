// @vitest-environment jsdom
import { useQuery } from "@tanstack/react-query";
import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { api } from "../lib/api";
import { queryClient } from "../lib/queryClient";
import { renderUi } from "../test/render";
import { serve, status } from "../test/server";
import type { RecordKind } from "./NotFound";
import { QueryState } from "./QueryState";

type Named = { name: string };

function Page({ kind }: { kind?: RecordKind }) {
  const deal = useQuery({ queryKey: ["deals", 1], queryFn: () => api<Named>("/deals/1") });
  const contact = useQuery({ queryKey: ["contacts", 1], queryFn: () => api<Named>("/contacts/1") });
  return (
    <QueryState queries={[deal, contact]} kind={kind}>
      {() => (
        <h1>
          {deal.data!.name} for {contact.data!.name}
        </h1>
      )}
    </QueryState>
  );
}

const deal = { name: "Booking engine" };
const contact = { name: "Ana Ruiz" };
const tryAgain = () => screen.getByRole("button", { name: "Try again" });

describe("QueryState", () => {
  it("says Loading until every query has its data", async () => {
    let answer: (value: Named) => void = () => {};
    serve({ "GET /deals/1": deal, "GET /contacts/1": () => new Promise((resolve) => (answer = resolve)) });
    renderUi(<Page />);
    await waitFor(() => expect(queryClient.getQueryData(["deals", 1])).toEqual(deal));
    expect(screen.getByRole("status").textContent).toBe("Loading");
    expect(screen.queryByRole("heading")).toBeNull();
    answer(contact);
    expect(await screen.findByRole("heading", { name: "Booking engine for Ana Ruiz" })).toBeTruthy();
    expect(screen.queryByText("Loading")).toBeNull();
  });

  it("says a record that isn't there may have been deleted, with a link back to its table", async () => {
    serve({ "GET /deals/1": status(404), "GET /contacts/1": contact });
    renderUi(<Page kind="deal" />);
    expect(
      await screen.findByRole("heading", { name: "This deal doesn't exist. It may have been deleted." }),
    ).toBeTruthy();
    expect(screen.getByRole("link", { name: "Back to deals" }).getAttribute("href")).toBe("/deals");
    expect(document.title).toBe("Not found · Accountable");
  });

  it("says the server isn't responding, and Try again asks again for only what failed (UI-6)", async () => {
    const server = serve({ "GET /deals/1": status(502), "GET /contacts/1": contact });
    const { user } = renderUi(<Page />);
    expect((await screen.findByRole("alert")).textContent).toContain("Accountable's server isn't responding.");
    expect(screen.getByRole("heading", { name: "Accountable's server isn't responding." })).toBeTruthy();

    server.use({ "GET /deals/1": deal });
    await user.click(tryAgain());
    expect(await screen.findByRole("heading", { name: "Booking engine for Ana Ruiz" })).toBeTruthy();
    expect(server.calls.map((c) => c.path).sort()).toEqual(["/contacts/1", "/deals/1", "/deals/1"]);
  });

  it("shows any other failure's message, and Try again", async () => {
    const server = serve({ "GET /deals/1": deal, "GET /contacts/1": status(500) });
    const { user } = renderUi(<Page />);
    expect(
      await screen.findByRole("heading", { name: "Something went wrong on the server (500). Try again." }),
    ).toBeTruthy();
    server.use({ "GET /contacts/1": contact });
    await user.click(tryAgain());
    expect(await screen.findByRole("heading", { name: "Booking engine for Ana Ruiz" })).toBeTruthy();
  });
});
