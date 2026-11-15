// The board's logic: columns, the instant move and the totals (PIPE-1, PIPE-5, STAGE-9).
import { todayIso } from "../../lib/format";
import type { DealRow } from "../deals/api";
import { expectedRevenue, isOpen, stage as stageOf, STAGES, type StageKey } from "../deals/stages";

export type Columns = Record<StageKey, DealRow[]>;

/** The deals grouped by stage, each column in card order. */
export function toColumns(deals: DealRow[]): Columns {
  const columns = Object.fromEntries(STAGES.map((s) => [s.key, [] as DealRow[]])) as Columns;
  for (const deal of deals) columns[deal.stage].push(deal);
  for (const s of STAGES) columns[s.key].sort((a, b) => a.position - b.position || a.id - b.id);
  return columns;
}

/**
 * The same rule as the backend's /move: take the card out, put it in at `index`
 * (clamped to the column), and number both columns from 0. A change of stage
 * takes the stage's usual probability, and Won or Lost sets today as the close
 * date. Returns a new list and leaves the old one as it was, for putting back.
 */
export function applyMove(deals: DealRow[], id: number, stage: StageKey, index: number, today = todayIso()): DealRow[] {
  const moving = deals.find((d) => d.id === id);
  if (!moving) return deals;
  const columns = toColumns(deals);
  const changed = moving.stage !== stage;
  const source = columns[moving.stage].filter((d) => d.id !== id);
  const target = changed ? [...columns[stage]] : source;
  const at = Math.max(0, Math.min(index, target.length));
  const moved: DealRow = changed
    ? {
        ...moving,
        stage,
        probability: stageOf(stage).probability,
        close_date: stage === "won" || stage === "lost" ? today : moving.close_date,
      }
    : moving;
  target.splice(at, 0, moved);

  const updated = new Map<number, DealRow>();
  for (const column of changed ? [source, target] : [target]) {
    column.forEach((deal, position) => updated.set(deal.id, deal.position === position && deal !== moved ? deal : { ...deal, position }));
  }
  return deals.map((d) => updated.get(d.id) ?? d);
}

export type Totals = { count: number; value: number; expected: number };

export function totals(deals: DealRow[]): Totals {
  return { count: deals.length, value: deals.reduce((a, d) => a + d.value, 0), expected: expectedRevenue(deals) };
}

/** The board's own figures count the open deals only. */
export function openTotals(deals: DealRow[]): Totals {
  return totals(deals.filter((d) => isOpen(d.stage)));
}

/** Where a card is: its stage and its place in the column. */
export function locate(columns: Columns, id: number): { stage: StageKey; index: number } | null {
  for (const s of STAGES) {
    const index = columns[s.key].findIndex((d) => d.id === id);
    if (index >= 0) return { stage: s.key, index };
  }
  return null;
}
