import { format } from "date-fns";
import { Link } from "react-router";
import { errorMessage } from "../../lib/api";
import { parseDay, plural } from "../../lib/format";
import { Checkbox } from "../../ui/Checkbox";
import { useToast } from "../../ui/Toasts";
import { useUpdateActivity } from "../activities/api";
import { BUCKET_NAMES, overdueLabel, type FollowUpBucket } from "../activities/followUps";
import type { Dashboard } from "./api";
import styles from "./Dashboard.module.css";

const GROUPS: FollowUpBucket[] = ["overdue", "today", "next_7_days", "later"];

/** Every open follow-up, grouped, each with a "Mark done" checkbox (DASH-6). */
export function FollowUps({ items }: { items: Dashboard["follow_ups"] }) {
  const update = useUpdateActivity();
  const toast = useToast();
  return (
    <section className={styles.followups} aria-labelledby="fu-title">
      <div className={styles.panelHead}>
        <div>
          <h2 id="fu-title">Follow-ups</h2>
          <p className={styles.sub}>{plural(items.length, "open", "open")}</p>
        </div>
      </div>
      {items.length ? (
        <div className={styles.fuScroll}>
          {GROUPS.map((group) => {
            const list = items.filter((f) => f.group === group);
            if (!list.length) return null;
            return (
              <div key={group} className={styles.fuGroupWrap}>
                <h3 className={[styles.fuGroup, group === "overdue" ? styles.fuGroupOverdue : ""].join(" ")}>
                  {BUCKET_NAMES[group]}
                </h3>
                <ul>
                  {list.map((f) => {
                    const day = parseDay(f.follow_up_date);
                    const record = f.deal
                      ? { to: `/deals/${f.deal.id}`, name: f.deal.name }
                      : f.contact
                        ? { to: `/contacts/${f.contact.id}`, name: f.contact.name }
                        : null;
                    return (
                      <li key={f.id} className={styles.fuItem}>
                        <span
                          className={[
                            styles.fuDate,
                            group === "overdue" ? styles.fuOverdue : group === "today" ? styles.fuToday : "",
                          ].join(" ")}
                        >
                          <b>{format(day, "d")}</b>
                          <span>{format(day, "MMM")}</span>
                        </span>
                        <div className={styles.fuBody}>
                          <div>{f.description}</div>
                          {record ? <Link to={record.to}>{record.name}</Link> : null}
                          {group === "overdue" ? (
                            <span className={styles.fuDue}>{overdueLabel(f.days_overdue)}</span>
                          ) : null}
                        </div>
                        <Checkbox
                          checked={false}
                          label={`Mark done: ${f.description}`}
                          disabled={update.isPending && update.variables?.id === f.id}
                          onChange={() =>
                            update.mutate(
                              { id: f.id, done: true },
                              { onError: (error) => toast({ message: errorMessage(error), tone: "error" }) },
                            )
                          }
                        />
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </div>
      ) : (
        <p className={styles.empty}>No follow-ups yet</p>
      )}
    </section>
  );
}
