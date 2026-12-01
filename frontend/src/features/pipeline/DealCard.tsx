import { useSortable } from "@dnd-kit/sortable";
import { memo } from "react";
import { Link } from "react-router";
import { formatDate, money, percent } from "../../lib/format";
import { AlertBadge } from "../../ui/Badge";
import type { DealRow } from "../deals/api";
import { isLate, type StageKey } from "../deals/stages";
import { CardMenu } from "./CardMenu";
import styles from "./DealCard.module.css";

function cardLabel(deal: DealRow): string {
  const late = isLate(deal) ? ", late" : "";
  return `${deal.name}, ${deal.organization_name ?? "No organization"}, ${money(deal.value)}, ${percent(deal.probability)}${late}`;
}

/** What a card shows (PIPE-3): name, organization, value, probability, close date and Late. */
function CardBody({ deal, onNameClick }: { deal: DealRow; onNameClick?: (event: React.MouseEvent) => void }) {
  const late = isLate(deal);
  return (
    <>
      <Link className={styles.name} to={`/deals/${deal.id}`} onClick={onNameClick} draggable={false}>
        {deal.name}
      </Link>
      <div className={[styles.org, deal.organization_name ? "" : styles.none].join(" ")}>
        {deal.organization_name ?? "No organization"}
      </div>
      <div className={styles.money}>
        <strong>{money(deal.value)}</strong>
        <span>{percent(deal.probability)}</span>
      </div>
      <div className={[styles.date, late ? styles.late : ""].join(" ")}>
        <span>{deal.close_date ? formatDate(deal.close_date) : "No close date"}</span>
        {late ? <AlertBadge /> : null}
      </div>
    </>
  );
}

type Props = {
  deal: DealRow;
  onMove: (deal: DealRow, stage: StageKey) => void;
  /** True for a moment after a drag, so the drop doesn't also follow the name's link. */
  wasDragged: () => boolean;
};

/** True when the card would look the same: a move renumbers a whole lane's positions, which a card doesn't show. */
export function sameCard(before: Props, after: Props): boolean {
  if (before.onMove !== after.onMove || before.wasDragged !== after.wasDragged) return false;
  const keys = Object.keys(after.deal) as (keyof DealRow)[];
  return (
    keys.length === Object.keys(before.deal).length &&
    keys.every((key) => key === "position" || before.deal[key] === after.deal[key])
  );
}

// Kept apart from DealCard: on each move dnd-kit re-renders every card in the lanes
// involved, and this way only their outer list item does, not the menu inside (PERF-3).
const CardContent = memo(function CardContent({ deal, onMove, wasDragged }: Props) {
  return (
    <>
      <CardBody deal={deal} onNameClick={(event) => wasDragged() && event.preventDefault()} />
      <CardMenu deal={deal} onMove={(stage) => onMove(deal, stage)} />
    </>
  );
}, sameCard);

/** A card on the board: dragged with the mouse, or picked up with Space when focused (A11Y-7). */
export const DealCard = memo(function DealCard({ deal, onMove, wasDragged }: Props) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, isDragging } = useSortable({
    id: deal.id,
    data: { stage: deal.stage },
    attributes: { role: "listitem", roleDescription: "card" },
  });
  return (
    <li
      ref={(node) => {
        setNodeRef(node);
        setActivatorNodeRef(node);
      }}
      className={[styles.card, isDragging ? styles.placeholder : ""].join(" ")}
      data-card-id={deal.id}
      aria-label={cardLabel(deal)}
      {...attributes}
      {...listeners}
    >
      <CardContent deal={deal} onMove={onMove} wasDragged={wasDragged} />
    </li>
  );
});

/** The lifted card that follows the pointer while dragging. */
export function DragCard({ deal }: { deal: DealRow }) {
  return (
    <div className={[styles.card, styles.lifted].join(" ")} aria-hidden="true">
      <CardBody deal={deal} />
    </div>
  );
}
