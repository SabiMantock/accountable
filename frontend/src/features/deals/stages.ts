// The six stages, and the deal rules the frontend needs for an instant answer.
// The backend owns the rules; these match it (STAGE-1, STAGE-3, STAGE-8, STAGE-9).
import { parseDay, todayIso } from "../../lib/format";

export type StageKey = "new" | "qualified" | "proposal" | "negotiation" | "won" | "lost";

export type Stage = {
  key: StageKey;
  name: string;
  probability: number;
  open: boolean;
  /** The fill for dots, bars and lanes. */
  color: string;
  /** The light tint for badge backgrounds. */
  tint: string;
};

export const STAGES: Stage[] = [
  { key: "new", name: "New", probability: 5, open: true, color: "var(--cerulean)", tint: "var(--cerulean-tint)" },
  {
    key: "qualified",
    name: "Qualified",
    probability: 20,
    open: true,
    color: "var(--marigold)",
    tint: "var(--marigold-tint)",
  },
  { key: "proposal", name: "Proposal", probability: 40, open: true, color: "var(--coral)", tint: "var(--coral-tint)" },
  {
    key: "negotiation",
    name: "Negotiation",
    probability: 70,
    open: true,
    color: "var(--raspberry)",
    tint: "var(--raspberry-tint)",
  },
  { key: "won", name: "Won", probability: 100, open: false, color: "var(--sea-green)", tint: "var(--sea-green-tint)" },
  { key: "lost", name: "Lost", probability: 0, open: false, color: "var(--sea-mist)", tint: "var(--sea-mist-tint)" },
];

export const STAGE_KEYS = STAGES.map((s) => s.key);
export const OPEN_STAGES = STAGES.filter((s) => s.open).map((s) => s.key);

export function stage(key: StageKey): Stage {
  return STAGES.find((s) => s.key === key)!;
}

export function isOpen(key: StageKey): boolean {
  return OPEN_STAGES.includes(key);
}

/** Open, with a close date before today (STAGE-8). */
export function isLate(deal: { stage: StageKey; close_date: string | null }, today: string = todayIso()): boolean {
  if (!isOpen(deal.stage) || !deal.close_date) return false;
  return parseDay(deal.close_date) < parseDay(today);
}

/** Value times probability, added up before any rounding (STAGE-9). */
export function expectedRevenue(deals: { value: number; probability: number }[]): number {
  return deals.reduce((total, d) => total + (d.value * d.probability) / 100, 0);
}

/**
 * What a deal edit sends: the fields the user changed. After a change of stage, the
 * probability and close date go too, as the form shows them (STAGE-3). A value set
 * back to the saved one doesn't count as changed, and left out, it would be replaced
 * by the new stage's default (STAGE-2).
 */
export function dealEdit<T extends { stage: StageKey; probability: number; close_date: string | null }>(
  form: T,
  changed: Partial<T>,
  saved: { stage: StageKey },
): Partial<T> {
  if (form.stage === saved.stage) return changed;
  return { ...changed, probability: form.probability, close_date: form.close_date };
}

/** What the deal form fills in when a stage is chosen (STAGE-3). */
export function stageAutofill(key: StageKey, today: string = todayIso()): { probability: number; close_date?: string } {
  const fill: { probability: number; close_date?: string } = { probability: stage(key).probability };
  if (!isOpen(key)) fill.close_date = today;
  return fill;
}
