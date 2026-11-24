import { useDroppable } from "@dnd-kit/core";
import { SortableContext } from "@dnd-kit/sortable";
import { Plus } from "lucide-react";
import type { ReactNode } from "react";
import { money } from "../../lib/format";
import { IconButton } from "../../ui/Button";
import type { Stage } from "../deals/stages";
import type { Totals } from "./board";
import styles from "./Lane.module.css";

// The board places cards itself, from the lanes it keeps during a drag, so
// dnd-kit's own shifting is switched off and the two can never disagree.
const noShift = () => null;

type Props = {
  stage: Stage;
  ids: number[];
  totals: Totals;
  /** The lane the dragged card is over: tinted with its stage's color. */
  highlighted: boolean;
  onAdd: () => void;
  laneRef: (node: HTMLElement | null) => void;
  children: ReactNode;
};

/** One stage's column (PIPE-1, PIPE-2): its heading stays put while its cards scroll. */
export function Lane({ stage, ids, totals, highlighted, onAdd, laneRef, children }: Props) {
  const { setNodeRef } = useDroppable({ id: `lane:${stage.key}` });
  const headingId = `lane-${stage.key}`;
  return (
    <section
      ref={(node) => {
        setNodeRef(node);
        laneRef(node);
      }}
      className={[styles.lane, highlighted ? styles.highlighted : ""].join(" ")}
      style={{ ["--tint" as string]: stage.tint }}
      aria-labelledby={headingId}
    >
      <div className={styles.head}>
        <div className={styles.title}>
          <span
            className={[styles.dot, stage.key === "lost" ? styles.ring : ""].join(" ")}
            style={{ background: stage.color }}
            aria-hidden="true"
          />
          <h2 id={headingId}>{stage.name}</h2>
          <span className={styles.count} aria-label={`${totals.count} deals`}>
            {totals.count}
          </span>
          <IconButton
            size="sm"
            className={styles.add}
            label={`Add deal to ${stage.name}`}
            icon={<Plus aria-hidden="true" />}
            onClick={onAdd}
          />
        </div>
        <div className={styles.value}>{money(totals.value)}</div>
        <div className={styles.expected}>{money(totals.expected)} expected</div>
      </div>
      <SortableContext items={ids} strategy={noShift}>
        <ul className={styles.cards} aria-label={`${stage.name} deals`}>
          {children}
        </ul>
      </SortableContext>
    </section>
  );
}
