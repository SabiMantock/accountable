import { describe, expect, it } from "vitest";
import { activityDelete, contactDelete, dealDelete, organizationDelete } from "./deleteMessages";

const whole = (m: { title: string; detail: string }) => `${m.title} ${m.detail}`;

describe("the examples in DEL-2 to DEL-5, word for word", () => {
  it("organization", () => {
    expect(whole(organizationDelete("Northwind Traders", { contacts: 3, deals: 2 }))).toBe(
      "Delete Northwind Traders? 3 contacts and 2 deals will be kept without an organization.",
    );
  });

  it("contact", () => {
    expect(whole(contactDelete("Ana Ruiz", { deals: 2, activities: 5 }))).toBe(
      "Delete Ana Ruiz? 2 deals will be kept without a contact. 5 activities logged on this contact will be deleted.",
    );
  });

  it("deal", () => {
    expect(whole(dealDelete("Acme renewal", { activities: 4 }))).toBe(
      "Delete Acme renewal? 4 activities logged on this deal will be deleted.",
    );
  });

  it("activity", () => {
    expect(activityDelete({ type: "call", occurred_at: "2026-11-14T12:00:00" }).title).toBe(
      "Delete this call from 14 Nov 2026?",
    );
  });
});

describe("one and none (DEL-6)", () => {
  it("says 1 contact, 1 deal and 1 activity", () => {
    expect(organizationDelete("A", { contacts: 1, deals: 0 }).detail).toBe(
      "1 contact will be kept without an organization.",
    );
    expect(organizationDelete("A", { contacts: 0, deals: 1 }).detail).toBe(
      "1 deal will be kept without an organization.",
    );
    expect(organizationDelete("A", { contacts: 1, deals: 1 }).detail).toBe(
      "1 contact and 1 deal will be kept without an organization.",
    );
    expect(contactDelete("A", { deals: 1, activities: 1 }).detail).toBe(
      "1 deal will be kept without a contact. 1 activity logged on this contact will be deleted.",
    );
    expect(dealDelete("A", { activities: 1 }).detail).toBe("1 activity logged on this deal will be deleted.");
  });

  it('says "Nothing else is linked to it" when there is nothing', () => {
    expect(organizationDelete("A", { contacts: 0, deals: 0 }).detail).toBe("Nothing else is linked to it.");
    expect(contactDelete("A", { deals: 0, activities: 0 }).detail).toBe("Nothing else is linked to it.");
    expect(dealDelete("A", { activities: 0 }).detail).toBe("Nothing else is linked to it.");
  });

  it("handles contacts only, deals only, and contacts and deals together", () => {
    expect(organizationDelete("A", { contacts: 4, deals: 0 }).detail).toBe(
      "4 contacts will be kept without an organization.",
    );
    expect(contactDelete("A", { deals: 0, activities: 3 }).detail).toBe(
      "3 activities logged on this contact will be deleted.",
    );
    expect(contactDelete("A", { deals: 2, activities: 0 }).detail).toBe("2 deals will be kept without a contact.");
  });
});
