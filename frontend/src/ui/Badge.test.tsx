// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { STAGES } from "../features/deals/stages";
import { renderUi } from "../test/render";
import { AlertBadge, StageBadge, STATUSES, StatusBadge, statusName } from "./Badge";

describe("badges", () => {
  it.each(STAGES)("name the $name stage, on its own tint", ({ key, name, tint }) => {
    renderUi(<StageBadge stage={key} />);
    expect(screen.getByText(name).style.background).toBe(tint);
  });

  it.each(STATUSES)("name the $name status, on its own tint", ({ key, name, tint }) => {
    renderUi(<StatusBadge status={key} />);
    expect(screen.getByText(name).style.background).toBe(tint);
    expect(statusName(key)).toBe(name);
  });

  it("say Late, or what they're told, in words", () => {
    renderUi(
      <>
        <AlertBadge />
        <AlertBadge>4 days overdue</AlertBadge>
      </>,
    );
    expect(screen.getByText("Late")).toBeTruthy();
    expect(screen.getByText("4 days overdue")).toBeTruthy();
  });
});
