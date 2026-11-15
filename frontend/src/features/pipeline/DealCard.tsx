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
      <div className={[styles.org, deal.organization_name ? "" : styles.none].join(" ")}>{deal.organization_name ?? "No organization"}</div>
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

/** A card on the board: dragged with the mouse, or picked up with Space when focused (A11Y-7). */
export const DealCard = memo(function DealCard({ deal, onMove, wasDragged }: Props) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, isDragging } = useSortable({
    id: deal.id,
    data: { stage: deal.stage },
    attributes: { role: "listitem", roleDescription: "card" },
  });
  // aria-pressed isn't allowed on a list item.
  const { "aria-pressed": _pressed, ...aria } = attributes;
  return (
    <li
      ref={(node) => {
        setNodeRef(node);
        setActivatorNodeRef(node);
      }}
      className={[styles.card, isDragging ? styles.placeholder : ""].join(" ")}
      data-card-id={deal.id}
      aria-label={cardLabel(deal)}
      {...aria}
      {...listeners}
    >
      <CardBody deal={deal} onNameClick={(event) => wasDragged() && event.preventDefault()} />
      <CardMenu deal={deal} onMove={(stage) => onMove(deal, stage)} />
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
