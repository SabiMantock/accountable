import { describe, expect, it } from "vitest";
import { FieldErrorsError, SERVER_DOWN_MESSAGE, ServerDownError } from "./api";
import { changedOnly, check, orNull, showServerErrors } from "./forms";

describe("the form rules match the backend's messages", () => {
  it("name", () => {
    expect(check.name("  ")).toBe("Enter a name");
    expect(check.name("x".repeat(201))).toBe("Use 200 characters or fewer");
    expect(check.name("Northwind")).toBe(true);
  });
  it("value", () => {
    expect(check.value("")).toBe("Enter a value");
    expect(check.value("-1")).toBe("Enter a value of $0 or more");
    expect(check.value("$-5")).toBe("Enter a value of $0 or more");
    expect(check.value("12.5")).toBe("Enter a whole number of dollars");
    expect(check.value("$48,000")).toBe(true);
    // The largest whole number a browser holds exactly, as on the backend.
    expect(check.value("$9,007,199,254,740,991")).toBe(true);
    expect(check.value("9007199254740992")).toBe("Enter a value of $9,007,199,254,740,991 or less");
    expect(check.value("$99,999,999,999,999,999,999")).toBe("Enter a value of $9,007,199,254,740,991 or less");
  });
  it("description", () => {
    expect(check.description(" ")).toBe("Enter a description");
    expect(check.description("x".repeat(5000))).toBe(true);
    expect(check.description("x".repeat(5001))).toBe("Use 5,000 characters or fewer");
  });
  it("optional text counts only what will be saved", () => {
    expect(check.text(100)("")).toBe(true);
    expect(check.text(100)(` ${"x".repeat(100)} `)).toBe(true);
    expect(check.text(100)("x".repeat(101))).toBe("Use 100 characters or fewer");
  });
  it("probability, email, website and time", () => {
    expect(check.probability("101")).toBe("Enter a whole number from 0 to 100");
    expect(check.probability("40")).toBe(true);
    expect(check.email("ana@")).toBe("Enter an email address like name@example.com");
    expect(check.email("")).toBe(true);
    expect(check.website("northwind.com")).toBe(true);
    expect(check.website("HTTPS://northwind.com/shop")).toBe(true);
    expect(check.website(" ")).toBe(true);
    expect(check.website("not a site")).toBe("Enter a website like northwind.com");
    expect(check.time("15:30")).toBe(true);
    expect(check.time("3:30 pm")).toBe("Enter a time like 15:30");
  });
});

describe("orNull", () => {
  it("trims text, and sends blank text as null", () => {
    expect(orNull(" Retail ")).toBe("Retail");
    expect(orNull("  ")).toBeNull();
  });
});

describe("changedOnly", () => {
  it("keeps only the fields marked as changed", () => {
    expect(changedOnly({ name: "A", stage: "won", probability: 100 }, { stage: true, probability: true })).toEqual({
      stage: "won",
      probability: 100,
    });
  });
});

describe("showServerErrors", () => {
  type Values = { description: string; time: string; follow_up_date: string | null };
  const FIELDS = ["description", "time", "follow_up_date"] as const;

  function show(errors: Record<string, string>, rename: Record<string, keyof Values> = {}) {
    const calls: [string, string, boolean][] = [];
    const setError = ((field: string, error: { message: string }, options?: { shouldFocus?: boolean }) =>
      calls.push([field, error.message, Boolean(options?.shouldFocus)])) as never;
    const general = showServerErrors<Values>(new FieldErrorsError(errors), setError, FIELDS, rename);
    return { calls, general };
  }

  it("puts each message under its field, and focuses the first in form order", () => {
    const { calls, general } = show({ follow_up_date: "Enter a date", description: "Enter a description" });
    expect(calls).toEqual([
      ["description", "Enter a description", true],
      ["follow_up_date", "Enter a date", false],
    ]);
    expect(general).toBeNull();
  });

  it("places a backend field under the form's own name for it", () => {
    const { calls, general } = show({ occurred_at: "Enter a date and time" }, { occurred_at: "time" });
    expect(calls).toEqual([["time", "Enter a date and time", true]]);
    expect(general).toBeNull();
  });

  it("returns what it can't place as one general message", () => {
    const { calls, general } = show({
      relates_to: "Log the activity on one contact or one deal",
      description: "Enter a description",
    });
    expect(calls).toEqual([["description", "Enter a description", true]]);
    expect(general).toBe("Log the activity on one contact or one deal");
  });

  it("returns any other failure's message", () => {
    expect(showServerErrors(new ServerDownError(), (() => {}) as never, FIELDS)).toBe(SERVER_DOWN_MESSAGE);
  });
});
