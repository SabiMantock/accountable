// @vitest-environment jsdom
import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { queryClient } from "../../lib/queryClient";
import { renderUi } from "../../test/render";
import { LOCAL_USER, serve, status } from "../../test/server";
import { NameScreen } from "./NameScreen";

function open(answer: unknown = (call: { body: unknown }) => ({ ...LOCAL_USER, ...(call.body as object) })) {
  const server = serve({ "PATCH /me": answer });
  const view = renderUi(<NameScreen />);
  const name = screen.getByRole("textbox", { name: /^Name/ });
  const go = screen.getByRole("button", { name: "Continue" });
  return { ...view, server, name, go };
}

describe("the name screen (USER-1)", () => {
  it("asks the question, and saves the name trimmed", async () => {
    const { user, server, name, go } = open();
    expect(screen.getByRole("heading", { level: 1, name: "What's your name?" })).toBeTruthy();
    expect(screen.getByText("Your team sees it on the records you add.")).toBeTruthy();
    expect(document.title).toBe("Your name · Accountable");
    await user.type(name, "  Ana Ruiz  ");
    await user.click(go);
    await waitFor(() => expect(queryClient.getQueryData(["me"])).toEqual({ ...LOCAL_USER, name: "Ana Ruiz" }));
    expect(server.writes()).toEqual([{ method: "PATCH", path: "/me", body: { name: "Ana Ruiz" } }]);
  });

  it.each([
    ["nothing", "", "Enter your name"],
    ["only spaces", "   ", "Enter your name"],
    ["101 characters", "x".repeat(101), "Use 100 characters or fewer"],
  ])("refuses %s without saving", async (_kind, text, message) => {
    const { user, server, name, go } = open();
    if (text) await user.type(name, text);
    await user.click(go);
    expect(await screen.findByText(message)).toBeTruthy();
    expect(server.writes()).toEqual([]);
  });

  it("takes 100 characters", async () => {
    const { user, server, name, go } = open();
    await user.click(name);
    await user.paste("x".repeat(100));
    await user.click(go);
    await waitFor(() =>
      expect(server.writes()).toEqual([{ method: "PATCH", path: "/me", body: { name: "x".repeat(100) } }]),
    );
  });

  it("shows the server's message under the field", async () => {
    const { user, name, go } = open(status(422, { errors: { name: "Enter your name" } }));
    await user.type(name, "Ana");
    await user.click(go);
    expect(await screen.findByText("Enter your name")).toBeTruthy();
  });
});
