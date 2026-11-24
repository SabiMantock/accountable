import type { ReactNode } from "react";
import styles from "./PanelHeading.module.css";

/** A panel's title, an optional line under it, and its own actions on the right. */
export function PanelHeading({
  id,
  title,
  sub,
  actions,
}: {
  id?: string;
  title: string;
  sub?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className={styles.heading}>
      <div>
        <h2 id={id}>{title}</h2>
        {sub ? <p className={styles.sub}>{sub}</p> : null}
      </div>
      {actions ? <div className={styles.actions}>{actions}</div> : null}
    </div>
  );
}
