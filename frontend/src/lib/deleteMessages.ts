// What each delete confirmation says (DEL-2 to DEL-6).
import { formatDate, plural } from "./format";

export type DeleteMessage = { title: string; detail: string };

const NOTHING = "Nothing else is linked to it.";

function sentence(parts: string[]): string {
  return parts.length ? parts.join(" ") : NOTHING;
}


export function organizationDelete(name: string, impact: { contacts: number; deals: number }): DeleteMessage {
  const linked = [
    impact.contacts ? plural(impact.contacts, "contact", "contacts") : null,
    impact.deals ? plural(impact.deals, "deal", "deals") : null,
  ].filter(Boolean);
  const detail = linked.length ? `${linked.join(" and ")} will be kept without an organization.` : NOTHING;
  return { title: `Delete ${name}?`, detail };
}

export function contactDelete(name: string, impact: { deals: number; activities: number }): DeleteMessage {
  const parts = [];
  if (impact.deals) parts.push(`${plural(impact.deals, "deal", "deals")} will be kept without a contact.`);
  if (impact.activities) {
    parts.push(`${plural(impact.activities, "activity", "activities")} logged on this contact will be deleted.`);
  }
  return { title: `Delete ${name}?`, detail: sentence(parts) };
}

export function dealDelete(name: string, impact: { activities: number }): DeleteMessage {
  const detail = impact.activities
    ? `${plural(impact.activities, "activity", "activities")} logged on this deal will be deleted.`
    : NOTHING;
  return { title: `Delete ${name}?`, detail };
}

export function activityDelete(activity: { type: string; occurred_at: string }): DeleteMessage {
  return { title: `Delete this ${activity.type} from ${formatDate(new Date(activity.occurred_at))}?`, detail: NOTHING };
}
