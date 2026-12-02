import { useId } from "react";
import { Area, AreaChart, CartesianGrid, LabelList, Tooltip, XAxis, YAxis } from "recharts";
import { money, moneyShort, plural } from "../../lib/format";
import type { Dashboard } from "./api";
import { ChartDataTable } from "./ChartDataTable";
import { monthPoints, showsYear, type MonthPoint } from "./months";
import { ValueTick } from "./ValueTick";
import styles from "./Dashboard.module.css";

const INK = "var(--ink)";
const AXIS = "var(--ink-muted)";
const GRID = "var(--rule)";

type TickProps = { x?: number; y?: number; payload?: { value: string; index: number } };

function MonthTick({ x = 0, y = 0, payload, points }: TickProps & { points: MonthPoint[] }) {
  if (!payload) return null;
  const point = points[payload.index];
  return (
    <g transform={`translate(${x},${y})`}>
      <text dy={14} textAnchor="middle" fill={AXIS} className={styles.axis}>
        {point.short}
      </text>
      {showsYear(points, payload.index) ? (
        <text dy={32} textAnchor="middle" fill={AXIS} className={styles.axis}>
          {point.year}
        </text>
      ) : null}
    </g>
  );
}

function RevenueTooltip({ active, payload }: { active?: boolean; payload?: { payload: MonthPoint }[] }) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload;
  return (
    <div className={styles.tooltip}>
      {point.full}: {money(point.won_value)} from {plural(point.won_count, "deal", "deals")} won
    </div>
  );
}

/** Revenue won each month over the last 12 months (DASH-3), with the highest and latest months labelled. */
export function RevenueChart({ months }: { months: Dashboard["months"] }) {
  const titleId = useId();
  const summaryId = useId();
  const points = monthPoints(months);
  const total = points.reduce((sum, p) => sum + p.won_value, 0);
  const peak = points.reduce((best, p, i) => (p.won_value > points[best].won_value ? i : best), 0);
  const last = points.length - 1;

  const summary = total
    ? `${money(total)} won over the last 12 months. The best month was ${points[peak].full}, with ${money(points[peak].won_value)}.`
    : "No deals won in the last 12 months.";

  return (
    <figure className={styles.revenue} aria-labelledby={titleId} aria-describedby={summaryId}>
      <div className={styles.chartHead}>
        <div>
          <h2 id={titleId}>Revenue won by month</h2>
          <p className={styles.sub}>Last 12 months, by close date</p>
        </div>
        <div className={styles.chartTotal}>
          <strong className="num">{money(total)}</strong>
          <span>won in 12 months</span>
        </div>
      </div>
      <p id={summaryId} className="sr-only">
        {summary}
      </p>
      {total ? (
        <div className={styles.chartBox} aria-hidden="true">
          <AreaChart
            responsive
            width="100%"
            height={340}
            data={points}
            margin={{ top: 30, right: 28, bottom: 0, left: 0 }}
            accessibilityLayer={false}
          >
            <CartesianGrid vertical={false} stroke={GRID} />
            <XAxis
              dataKey="short"
              tickLine={false}
              axisLine={false}
              interval={0}
              height={44}
              tick={<MonthTick points={points} />}
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              width={56}
              tickMargin={6}
              tick={<ValueTick format={(v) => moneyShort(v)} />}
              allowDecimals={false}
            />
            <Tooltip content={<RevenueTooltip />} cursor={{ stroke: GRID }} isAnimationActive={false} />
            <Area
              type="linear"
              dataKey="won_value"
              stroke="var(--sea-green-text)"
              strokeWidth={2.5}
              fill="color-mix(in srgb, var(--sea-green) 16%, transparent)"
              fillOpacity={1}
              dot={{ r: 4.5, fill: "var(--sea-green)", stroke: "var(--panel)", strokeWidth: 2 }}
              activeDot={{ r: 6, fill: "var(--sea-green)", stroke: "var(--panel)", strokeWidth: 2 }}
              isAnimationActive={false}
            >
              <LabelList
                dataKey="won_value"
                content={(props) => {
                  const { x, y, index } = props as { x?: number; y?: number; index?: number };
                  if (index !== peak && index !== last) return null;
                  return (
                    <text
                      x={Number(x) + (index === last ? 8 : 0)}
                      y={Number(y) - 14}
                      textAnchor={index === last ? "end" : "middle"}
                      fill={INK}
                      className={styles.chartLabel}
                    >
                      {money(points[index!].won_value)}
                    </text>
                  );
                }}
              />
            </Area>
          </AreaChart>
        </div>
      ) : (
        <p className={styles.empty}>No deals won yet</p>
      )}
      <ChartDataTable
        caption="Revenue won by month"
        headers={["Month", "Revenue won", "Deals won"]}
        rows={points.map((p) => [p.full, money(p.won_value), p.won_count])}
      />
    </figure>
  );
}
