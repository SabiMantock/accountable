import { expect, test } from "vitest";
import { serve } from "../../test/server";
import { dealRow } from "../../test/data";
import { moveDeal } from "./api";

test("moving a card sends its new stage and its place in that column", async () => {
  const server = serve({ "POST /deals/7/move": dealRow({ id: 7, stage: "won" }) });
  expect(await moveDeal(7, "won", 2)).toMatchObject({ id: 7, stage: "won" });
  expect(server.calls).toEqual([{ method: "POST", path: "/deals/7/move", body: { stage: "won", index: 2 } }]);
});
