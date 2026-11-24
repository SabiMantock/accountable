// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { renderUi } from "../test/render";
import { DateTimeField } from "./DateTimeField";

function When({ error }: { error?: string }) {
  const [date, setDate] = useState<string | null>("2031-03-14");
  const [time, setTime] = useState("15:30");
  return (
    <>
      <DateTimeField
        label="When"
        date={date}
        onDateChange={setDate}
        timeProps={{ value: time, onChange: (e) => setTime(e.target.value) }}
        error={error}
      />
      <output>{`${date} ${time}`}</output>
    </>
  );
}

const time = () => screen.getByRole("textbox", { name: "When, time (24-hour)" }) as HTMLInputElement;

describe("DateTimeField", () => {
  it("is one group with a date and a 24-hour time", async () => {
    const { user } = renderUi(<When />);
    expect(screen.getByRole("group", { name: "When" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "When, date 14 Mar 2031" }));
    await user.click(screen.getByRole("button", { name: "Thursday, 20 Mar 2031" }));
    await user.clear(time());
    await user.type(time(), "09:05");
    expect(screen.getByRole("status").textContent).toBe("2031-03-20 09:05");
  });

  it("takes no more than HH:MM", async () => {
    const { user } = renderUi(<When />);
    await user.clear(time());
    await user.type(time(), "09:05 am");
    expect(time().value).toBe("09:05");
  });

  it("ties its error to the time", () => {
    renderUi(<When error="Enter a time like 15:30" />);
    expect(time().getAttribute("aria-invalid")).toBe("true");
    expect(document.getElementById(time().getAttribute("aria-describedby")!)?.textContent).toBe(
      "Enter a time like 15:30",
    );
  });

  it("isn't marked when there is no error", () => {
    renderUi(<When />);
    expect(time().getAttribute("aria-invalid")).toBe("false");
    expect(time().getAttribute("aria-describedby")).toBeNull();
  });
});
