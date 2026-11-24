// @vitest-environment jsdom
import { useMutation, useQuery, type QueryKey } from "@tanstack/react-query";
import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderUi } from "../test/render";
import { serve, status } from "../test/server";
import { api, errorMessage } from "./api";
import { queryClient } from "./queryClient";

type Named = { id: number; name: string };

/** The deals table and deal 12's page, kept on screen together, and one change. */
function Page({ path, method, deleted }: { path: string; method: "POST" | "DELETE"; deleted?: QueryKey }) {
  const deals = useQuery({ queryKey: ["deals"], queryFn: () => api<Named[]>("/deals") });
  const change = useMutation({ mutationFn: () => api(path, method), meta: { deleted } });
  return (
    <>
      <ul>
        {deals.data?.map((d) => (
          <li key={d.id}>{d.name}</li>
        ))}
      </ul>
      <button type="button" onClick={() => change.mutate()}>
        Change
      </button>
      <p role="alert">{change.error ? errorMessage(change.error) : null}</p>
    </>
  );
}

const shown = () => screen.getAllByRole("listitem").map((item) => item.textContent);
const engine = { id: 12, name: "Booking engine" };
const cameras = { id: 13, name: "Depot cameras" };

describe("after a change", () => {
  it("shows every query's new answer", async () => {
    const server = serve({ "GET /deals": [engine], "POST /deals": cameras });
    const { user } = renderUi(<Page path="/deals" method="POST" />);
    await screen.findByText("Booking engine");
    server.use({ "GET /deals": [engine, cameras] });
    await user.click(screen.getByRole("button", { name: "Change" }));
    await screen.findByText("Depot cameras");
    expect(shown()).toEqual(["Booking engine", "Depot cameras"]);
  });

  it("drops a deleted record and everything under it, and asks again for the rest", async () => {
    const server = serve({ "GET /deals": [engine, cameras], "DELETE /deals/12": undefined });
    queryClient.setQueryData(["deals", 12], engine);
    queryClient.setQueryData(["deals", 12, "timeline"], []);
    queryClient.setQueryData(["deals", 13], cameras);
    const { user } = renderUi(<Page path="/deals/12" method="DELETE" deleted={["deals", 12]} />);
    await screen.findByText("Booking engine");
    server.use({ "GET /deals": [cameras] });
    await user.click(screen.getByRole("button", { name: "Change" }));
    await waitFor(() => expect(shown()).toEqual(["Depot cameras"]));

    expect(queryClient.getQueryData(["deals", 12])).toBeUndefined();
    expect(queryClient.getQueryData(["deals", 12, "timeline"])).toBeUndefined();
    // Another record is kept, to be refreshed the next time it's shown.
    expect(queryClient.getQueryData(["deals", 13])).toEqual(cameras);
    expect(queryClient.getQueryState(["deals", 13])?.isInvalidated).toBe(true);
  });

  it("doesn't ask for a deleted record that is still on screen", async () => {
    const server = serve({ "GET /deals": [engine], "GET /deals/12": engine, "DELETE /deals/12": undefined });
    function DealPage() {
      const deal = useQuery({ queryKey: ["deals", 12], queryFn: () => api<Named>("/deals/12") });
      return <h1>{deal.data?.name}</h1>;
    }
    const { user } = renderUi(
      <>
        <DealPage />
        <Page path="/deals/12" method="DELETE" deleted={["deals", 12]} />
      </>,
    );
    await screen.findByRole("heading", { name: "Booking engine" });
    await screen.findByRole("listitem");
    await user.click(screen.getByRole("button", { name: "Change" }));
    await waitFor(() => expect(server.calls.filter((c) => c.path === "/deals")).toHaveLength(2));
    expect(server.calls.filter((c) => c.method === "GET" && c.path === "/deals/12")).toHaveLength(1);
  });

  it("asks for nothing when the change failed", async () => {
    const server = serve({ "GET /deals": [engine], "POST /deals": status(500) });
    const { user } = renderUi(<Page path="/deals" method="POST" />);
    await screen.findByText("Booking engine");
    await user.click(screen.getByRole("button", { name: "Change" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("Something went wrong"));
    expect(server.calls.map((c) => `${c.method} ${c.path}`)).toEqual(["GET /deals", "POST /deals"]);
  });

  it("doesn't retry a query that fails", async () => {
    const server = serve({ "GET /deals": status(500) });
    renderUi(<Page path="/deals" method="POST" />);
    await waitFor(() => expect(queryClient.getQueryState(["deals"])?.status).toBe("error"));
    expect(server.calls).toHaveLength(1);
  });
});
