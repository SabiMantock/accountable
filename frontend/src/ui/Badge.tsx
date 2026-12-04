import { Clock } from "lucide-react";
import type { ReactNode } from "react";
import { stage, type StageKey } from "../features/deals/stages";
import styles from "./Badge.module.css";

export type ContactStatus = "lead" | "qualified" | "customer";

export const STATUSES: { key: ContactStatus; name: string; color: string; tint: string }[] = [
  { key: "lead", name: "Lead", color: "var(--cerulean)", tint: "var(--cerulean-tint)" },
  { key: "qualified", name: "Qualified", color: "var(--marigold)", tint: "var(--marigold-tint)" },
  { key: "customer", name: "Customer", color: "var(--sea-green)", tint: "var(--sea-green-tint)" },
];

export function statusName(key: ContactStatus): string {
  return STATUSES.find((s) => s.key === key)!.name;
}

/** A tint, Midnight text and a dot in the full color, such as "● Proposal". */
export function Badge({
  color,
  tint,
  children,
  ring,
}: {
  color: string;
  tint: string;
  children: ReactNode;
  ring?: boolean;
}) {
  return (
    <span className={styles.badge} style={{ background: tint }}>
      <span
        className={[styles.dot, ring ? styles.ring : ""].join(" ")}
        style={{ background: color }}
        aria-hidden="true"
      />
      {children}
    </span>
  );
}

/** A stage's dot alone, ringed for Lost so it shows on a light background. */
export function StageDot({ stage: key }: { stage: StageKey }) {
  return (
    <span
      className={[styles.dot, key === "lost" ? styles.ring : ""].join(" ")}
      style={{ background: stage(key).color }}
      aria-hidden="true"
    />
  );
}

export function StageBadge({ stage: key }: { stage: StageKey }) {
  const s = stage(key);
  return (
    <Badge color={s.color} tint={s.tint} ring={key === "lost"}>
      {s.name}
    </Badge>
  );
}

export function StatusBadge({ status }: { status: ContactStatus }) {
  const s = STATUSES.find((x) => x.key === status)!;
  return (
    <Badge color={s.color} tint={s.tint}>
      {s.name}
    </Badge>
  );
}

/** The solid alert badge for Late and Overdue, with a clock so it never depends on color alone. */
export function AlertBadge({ children = "Late" }: { children?: ReactNode }) {
  return (
    <span className={styles.alert}>
      <Clock aria-hidden="true" />
      {children}
    </span>
  );
}
