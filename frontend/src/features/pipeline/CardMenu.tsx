import { Ellipsis, SquareArrowOutUpRight } from "lucide-react";
import { DropdownMenu } from "radix-ui";
import { useRef } from "react";
import { useNavigate } from "react-router";
import type { DealRow } from "../deals/api";
import { STAGES, type StageKey } from "../deals/stages";
import styles from "./CardMenu.module.css";

/** "Move to" the other five stages, and "Open deal" (PIPE-6): the keyboard route that always works. */
export function CardMenu({ deal, onMove }: { deal: DealRow; onMove: (stage: StageKey) => void }) {
  const navigate = useNavigate();
  // After a move the card is in another lane, so the board puts focus back, not the menu.
  const moved = useRef(false);
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          className={styles.trigger}
          aria-label={`Actions for ${deal.name}`}
          // The menu, not the card, takes a press here.
          onPointerDown={(event) => event.stopPropagation()}
        >
          <Ellipsis aria-hidden="true" />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          className={styles.menu}
          align="end"
          sideOffset={4}
          aria-label={`Actions for ${deal.name}`}
          onCloseAutoFocus={(event) => {
            if (moved.current) event.preventDefault();
            moved.current = false;
          }}
        >
          <DropdownMenu.Label className={styles.label}>Move to</DropdownMenu.Label>
          {STAGES.filter((s) => s.key !== deal.stage).map((s) => (
            <DropdownMenu.Item
              key={s.key}
              className={styles.item}
              onSelect={() => {
                moved.current = true;
                onMove(s.key);
              }}
            >
              <span className={[styles.dot, s.key === "lost" ? styles.ring : ""].join(" ")} style={{ background: s.color }} aria-hidden="true" />
              {s.name}
            </DropdownMenu.Item>
          ))}
          <DropdownMenu.Separator className={styles.separator} />
          <DropdownMenu.Item className={styles.item} onSelect={() => navigate(`/deals/${deal.id}`)}>
            <SquareArrowOutUpRight aria-hidden="true" />
            Open deal
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
