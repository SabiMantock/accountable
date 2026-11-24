import { useId } from "react";
import { money, plural } from "../../lib/format";
import { stage as stageOf } from "../deals/stages";
import type { Dashboard } from "./api";
import { ChartDataTable } from "./ChartDataTable";
import styles from "./Dashboard.module.css";

/**
 * The value of every deal that reached each stage, New to Won (DASH-5), drawn as
 * HTML bars that grow from the left. The longest takes 70% of its track, so each
 * value sits just past its bar and never on the color.
 */
export function Funnel({ funnel }: { funnel: Dashboard["funnel"] }) {
  const titleId = useId();
  const summaryId = useId();
  const max = Math.max(...funnel.map((row) => row.value), 0);
  const total = funnel[0]?.count ?? 0;
  const won = funnel[funnel.length - 1];

  return (
    <figure className={styles.figure} aria-labelledby={titleId} aria-describedby={summaryId}>
      <div className={styles.panelHead}>
        <div>
          <h2 id={titleId}>Sales funnel</h2>
          <p className={styles.sub}>Value of all deals that reached each stage, and the share that carried on</p>
        </div>
      </div>
      <p id={summaryId} className="sr-only">
        {total
          ? `${plural(total, "deal", "deals")} worth ${money(funnel[0].value)} started; ${plural(won.count, "deal", "deals")} worth ${money(won.value)} reached Won.`
          : "No deals yet."}
      </p>
      {total ? (
        <div className={styles.funnel} aria-hidden="true">
          {funnel.map((row) => {
            const width = max ? (row.value / max) * 70 : 0;
            const s = stageOf(row.stage);
            return (
              <div key={row.stage} className={styles.fnRow}>
                <div className={styles.fnName}>
                  {s.name}
                  <small>{plural(row.count, "deal", "deals")}</small>
                </div>
                <div className={styles.fnTrack}>
                  <div className={styles.fnBar} style={{ width: `${width}%`, background: s.color }} />
                  <span className={styles.fnValue} style={{ left: `${width}%` }}>
                    {money(row.value)}
                  </span>
                </div>
                <div className={styles.fnShare}>
                  {row.carried_on !== null ? (
                    <>
                      <b>{row.carried_on}%</b>carried on
                    </>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <p className={styles.empty}>No deals yet</p>
      )}
      <ChartDataTable
        caption="Sales funnel"
        headers={["Stage", "Deals", "Value", "Carried on"]}
        rows={funnel.map((row) => [
          stageOf(row.stage).name,
          row.count,
          money(row.value),
          row.carried_on === null ? "" : `${row.carried_on}%`,
        ])}
      />
    </figure>
  );
}
