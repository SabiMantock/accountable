import { useId, useRef } from "react";
import { Bar, BarChart, CartesianGrid, Tooltip, XAxis, YAxis } from "recharts";
import { plural } from "../../lib/format";
import type { Dashboard } from "./api";
import { ChartDataTable } from "./ChartDataTable";
import { monthPoints, showsYear, type MonthPoint } from "./months";
import { useWidth } from "./useWidth";
import { ValueTick } from "./ValueTick";
import styles from "./Dashboard.module.css";

const AXIS = "var(--ink-muted)";
const GRID = "var(--rule)";
const WON = "var(--sea-green)";
const LOST = "var(--slate)";

type TickProps = { x?: number; y?: number; payload?: { index: number } };

function MonthTick({ x = 0, y = 0, payload, points, every }: TickProps & { points: MonthPoint[]; every: number }) {
  if (!payload) return null;
  const { index } = payload;
  // In a narrow chart, every other month, counting back from the current one.
  const labelled = (i: number) => (points.length - 1 - i) % every === 0;
  if (!labelled(index)) return null;
  const firstLabelled = points.findIndex((_, i) => labelled(i));
  const point = points[index];
  return (
    <g transform={`translate(${x},${y})`}>
      <text dy={14} textAnchor="middle" fill={AXIS} className={styles.axis}>
        {point.short}
      </text>
      {showsYear(points, index, firstLabelled) ? (
        <text dy={32} textAnchor="middle" fill={AXIS} className={styles.axis}>
          {point.year}
        </text>
      ) : null}
    </g>
  );
}

function WonLostTooltip({ active, payload }: { active?: boolean; payload?: { payload: MonthPoint }[] }) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload;
  return (
    <div className={styles.tooltip}>
      {point.full}: {plural(point.won_count, "deal", "deals")} won, {point.lost_count} lost
    </div>
  );
}

/** The number of deals won and lost each month (DASH-4). */
export function WonLostChart({ months }: { months: Dashboard["months"] }) {
  const titleId = useId();
  const summaryId = useId();
  const box = useRef<HTMLDivElement>(null);
  const width = useWidth(box);
  const points = monthPoints(months);
  const won = points.reduce((a, p) => a + p.won_count, 0);
  const lost = points.reduce((a, p) => a + p.lost_count, 0);
  const every = width && (width - 36) / points.length < 40 ? 2 : 1;

  return (
    <figure className={styles.figure} aria-labelledby={titleId} aria-describedby={summaryId}>
      <div className={styles.panelHead}>
        <div>
          <h2 id={titleId}>Deals won and lost</h2>
          <p className={styles.sub}>Number of deals closed each month</p>
        </div>
        <div className={styles.legend} aria-hidden="true">
          <span>
            <i style={{ background: WON }} />
            Won
          </span>
          <span>
            <i style={{ background: LOST }} />
            Lost
          </span>
        </div>
      </div>
      <p id={summaryId} className="sr-only">
        {won || lost
          ? `${plural(won, "deal", "deals")} won and ${lost} lost over the last 12 months.`
          : "No deals won or lost in the last 12 months."}
      </p>
      {won || lost ? (
        <div className={styles.chartBox} ref={box} aria-hidden="true">
          <BarChart
            responsive
            width="100%"
            height={236}
            data={points}
            margin={{ top: 12, right: 8, bottom: 0, left: 0 }}
            barGap={2}
            accessibilityLayer={false}
          >
            <CartesianGrid vertical={false} stroke={GRID} />
            <XAxis
              dataKey="short"
              tickLine={false}
              axisLine={false}
              interval={0}
              height={44}
              tick={<MonthTick points={points} every={every} />}
            />
            <YAxis
              allowDecimals={false}
              domain={[0, (max: number) => Math.max(3, Math.ceil(max) + 1)]}
              tickLine={false}
              axisLine={false}
              width={28}
              tickMargin={4}
              tick={<ValueTick />}
            />
            <Tooltip
              content={<WonLostTooltip />}
              cursor={{ fill: "var(--ink)", fillOpacity: 0.04 }}
              isAnimationActive={false}
            />
            <Bar
              dataKey="won_count"
              name="Won"
              fill={WON}
              radius={[4, 4, 0, 0]}
              maxBarSize={12}
              isAnimationActive={false}
            />
            <Bar
              dataKey="lost_count"
              name="Lost"
              fill={LOST}
              radius={[4, 4, 0, 0]}
              maxBarSize={12}
              isAnimationActive={false}
            />
          </BarChart>
        </div>
      ) : (
        <p className={styles.empty}>No deals won or lost yet</p>
      )}
      <ChartDataTable
        caption="Deals won and lost by month"
        headers={["Month", "Won", "Lost"]}
        rows={points.map((p) => [p.full, p.won_count, p.lost_count])}
      />
    </figure>
  );
}
