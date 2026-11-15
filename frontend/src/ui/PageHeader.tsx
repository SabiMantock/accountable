import type { ReactNode } from "react";
import styles from "./PageHeader.module.css";

/** The title on the left and the page's own main action on the right. */
export function PageHeader({ title, actions }: { title: ReactNode; actions?: ReactNode }) {
  return (
    <header className={styles.header}>
      <h1>{title}</h1>
      {actions ? <div className={styles.actions}>{actions}</div> : null}
    </header>
  );
}
