// One of each record, as the backend sends it. Pass what differs.
import type { Activity, TimelineEntry } from "../features/activities/api";
import type { Recorded } from "../features/auth/api";
import type { Contact, ContactRow } from "../features/contacts/api";
import type { Dashboard } from "../features/dashboard/api";
import type { Deal, DealRow } from "../features/deals/api";
import type { Organization, OrganizationRow } from "../features/organizations/api";

/** Who added each record and when: a teammate, at 15:30 on 14 Nov 2026 local time. */
export function recorded(extra: Partial<Recorded> = {}): Recorded {
  const anaRuiz = { id: 4, name: "Ana Ruiz" };
  const at = new Date(2026, 10, 14, 15, 30).toISOString();
  return { created_at: at, updated_at: at, created_by: anaRuiz, updated_by: anaRuiz, ...extra };
}

export function organizationRow(extra: Partial<OrganizationRow> = {}): OrganizationRow {
  return {
    ...recorded(),
    id: 1,
    name: "Northwind Traders",
    website: "https://northwind.example",
    industry: "Retail",
    notes: "Buys through a central team.",
    contact_count: 2,
    open_deal_count: 1,
    open_value: 32000,
    ...extra,
  };
}

export function organization(extra: Partial<Organization> = {}): Organization {
  return { ...organizationRow(), contacts: [], deals: [], ...extra };
}

export function contactRow(extra: Partial<ContactRow> = {}): ContactRow {
  return {
    ...recorded(),
    id: 1,
    name: "Ana Ruiz",
    email: "ana.ruiz@northwind.example",
    phone: "212-555-0110",
    job_title: "Head of Purchasing",
    organization_id: 1,
    organization_name: "Northwind Traders",
    status: "customer",
    ...extra,
  };
}

export function contact(extra: Partial<Contact> = {}): Contact {
  return { ...contactRow(), organization: { id: 1, name: "Northwind Traders" }, deals: [], ...extra };
}

export function dealRow(extra: Partial<DealRow> = {}): DealRow {
  return {
    ...recorded(),
    id: 1,
    name: "Warehouse scanners",
    organization_id: 1,
    organization_name: "Northwind Traders",
    contact_id: 1,
    contact_name: "Ana Ruiz",
    stage: "qualified",
    value: 32000,
    probability: 20,
    close_date: "2099-01-15",
    position: 0,
    ...extra,
  };
}

export function deal(extra: Partial<Deal> = {}): Deal {
  return {
    ...dealRow(),
    organization: { id: 1, name: "Northwind Traders" },
    contact: {
      id: 1,
      name: "Ana Ruiz",
      status: "customer",
      email: "ana.ruiz@northwind.example",
      phone: "212-555-0110",
    },
    ...extra,
  };
}

export function activity(extra: Partial<Activity> = {}): Activity {
  return {
    ...recorded(),
    id: 1,
    type: "call",
    contact_id: 1,
    deal_id: null,
    description: "Intro call with Ana",
    occurred_at: "2026-11-02T15:30:00Z",
    follow_up_date: null,
    done: false,
    ...extra,
  };
}

/** An activity as a timeline shows it. */
export function activityEntry(extra: Partial<Activity> = {}): TimelineEntry {
  const one = activity(extra);
  return { key: `activity-${one.id}`, kind: "activity", at: one.occurred_at, deal: null, ...one };
}

export function dashboard(extra: Partial<Dashboard> = {}): Dashboard {
  const months = Array.from({ length: 12 }, (_, i) => ({
    month: `2026-${String(i + 1).padStart(2, "0")}`,
    won_value: i * 10000,
    won_count: i,
    lost_count: 1,
  }));
  return {
    today: "2026-11-24",
    open: { count: 20, value: 500000, expected: 180000.5, late: 4 },
    won_this_month: { month: "2026-11", count: 2, value: 90000 },
    won_last_month: { month: "2026-10", count: 1, value: 40000 },
    follow_up_counts: { overdue: 1, today: 1, next_7_days: 1, later: 1, upcoming: 2, open: 4 },
    months,
    funnel: [
      { stage: "new", count: 10, value: 200000, carried_on: null },
      { stage: "qualified", count: 8, value: 150000, carried_on: 75 },
      { stage: "proposal", count: 5, value: 100000, carried_on: 67 },
      { stage: "negotiation", count: 3, value: 60000, carried_on: 60 },
      { stage: "won", count: 2, value: 40000, carried_on: 67 },
    ],
    follow_ups: [
      {
        id: 1,
        type: "call",
        description: "Call Tom about the quote",
        follow_up_date: "2026-11-20",
        group: "overdue",
        days_overdue: 4,
        contact: null,
        deal: { id: 1, name: "Depot cameras" },
      },
      {
        id: 2,
        type: "email",
        description: "Send case studies",
        follow_up_date: "2026-11-24",
        group: "today",
        days_overdue: 0,
        contact: { id: 1, name: "Ana Ruiz" },
        deal: null,
      },
    ],
    recent: [
      {
        key: "activity-1",
        kind: "activity",
        id: 1,
        at: "2026-11-23T15:30:00Z",
        type: "note",
        description: "Budget confirmed",
        contact: { id: 1, name: "Ana Ruiz" },
        deal: null,
      },
      {
        key: "stage-1",
        kind: "stage_change",
        id: 1,
        at: "2026-11-22T10:00:00Z",
        from_stage: "new",
        to_stage: "qualified",
        contact: null,
        deal: { id: 1, name: "Warehouse scanners" },
      },
    ],
    ...extra,
  };
}
