import styles from "./Dashboard.module.css";

const AXIS = "var(--ink-muted)";

type Props = { x?: number; y?: number; payload?: { value: number }; format?: (value: number) => string };

/**
 * A y-axis label with its baseline 4 pixels below its grid line, as in the mockup.
 * Recharts' own labels sit about a pixel lower.
 */
export function ValueTick({ x = 0, y = 0, payload, format = String }: Props) {
  if (!payload) return null;
  return (
    <text x={x} y={y + 4} textAnchor="end" fill={AXIS} className={styles.axis}>
      {format(payload.value)}
    </text>
  );
}
