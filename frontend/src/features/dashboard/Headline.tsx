import { formatLongDate, formatMonth, money, plural } from "../../lib/format";
import type { Dashboard } from "./api";
import styles from "./Dashboard.module.css";

function greeting(hour: number): string {
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

/** The greeting, today's date and the four headline figures (DASH-2). */
export function Headline({ data }: { data: Dashboard }) {
  const now = new Date();
  const { open, won_this_month: thisMonth, won_last_month: lastMonth, follow_up_counts: follow } = data;
  return (
    <div>
      <h1 className={styles.greeting}>{greeting(now.getHours())}</h1>
      <p className={styles.today}>{formatLongDate(now)}</p>
      <dl className={styles.figures}>
        <div>
          <dt>Open pipeline</dt>
          <dd className={styles.figValue}>{money(open.value)}</dd>
          <dd className={styles.figSub}>
            {plural(open.count, "open deal", "open deals")},{" "}
            <span className={open.late ? styles.alertText : undefined}>{open.late} late</span>
          </dd>
        </div>
        <div>
          <dt>Expected revenue</dt>
          <dd className={styles.figValue}>{money(open.expected)}</dd>
          <dd className={styles.figSub}>Value times probability of close</dd>
        </div>
        <div>
          <dt>Won this month</dt>
          <dd className={styles.figValue}>{money(thisMonth.value)}</dd>
          <dd className={styles.figSub}>
            {plural(thisMonth.count, "deal", "deals")}, against {money(lastMonth.value)} in{" "}
            {formatMonth(lastMonth.month, true).split(" ")[0]}
          </dd>
        </div>
        <div>
          <dt>Follow-ups</dt>
          <dd className={styles.figValue}>
            <span className={follow.overdue ? styles.alertText : undefined}>{follow.overdue}</span>
            <small className={follow.overdue ? styles.alertText : undefined}>overdue</small>
          </dd>
          <dd className={styles.figSub}>
            {follow.today} due today, {follow.upcoming} upcoming
          </dd>
        </div>
      </dl>
    </div>
  );
}
