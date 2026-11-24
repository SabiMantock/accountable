import { ArrowRight, Mail, Phone, StickyNote } from "lucide-react";
import { Link } from "react-router";
import { formatDateTime } from "../../lib/format";
import { stage as stageOf } from "../deals/stages";
import type { Dashboard } from "./api";
import styles from "./Dashboard.module.css";

const ICONS = { note: StickyNote, call: Phone, email: Mail };

/** The 10 latest activities and stage changes, newest first, in two columns of five (DASH-7). */
export function RecentActivity({ items }: { items: Dashboard["recent"] }) {
  return (
    <section className={styles.recent} aria-labelledby="ra-title">
      <div className={styles.panelHead}>
        <h2 id="ra-title">Recent activity</h2>
      </div>
      {items.length ? (
        <ol className={styles.timeline}>
          {items.map((item) => {
            const Icon = item.kind === "stage_change" ? ArrowRight : ICONS[item.type];
            const record = item.deal
              ? { to: `/deals/${item.deal.id}`, name: item.deal.name }
              : item.contact
                ? { to: `/contacts/${item.contact.id}`, name: item.contact.name }
                : null;
            return (
              <li key={item.key} className={styles.tlItem}>
                <span
                  className={[styles.tlIcon, item.kind === "stage_change" ? styles.tlStage : ""].join(" ")}
                  aria-hidden="true"
                >
                  <Icon />
                </span>
                <div>
                  <div className={styles.tlWhen}>{formatDateTime(item.at)}</div>
                  <div>
                    {item.kind === "stage_change"
                      ? `Moved from ${stageOf(item.from_stage).name} to ${stageOf(item.to_stage).name}`
                      : item.description}
                  </div>
                  {record ? <Link to={record.to}>{record.name}</Link> : null}
                </div>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className={styles.empty}>Nothing has happened yet</p>
      )}
    </section>
  );
}
