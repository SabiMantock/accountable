import type { ReactNode } from "react";
import styles from "./RecordHeader.module.css";

export type Fact = { label: string; value: ReactNode };

type Props = {
  name: string;
  badges?: ReactNode;
  facts: Fact[];
  actions: ReactNode;
  children?: ReactNode;
};

/** The record's name and badges, its key facts as label and value pairs, and Edit and Delete. */
export function RecordHeader({ name, badges, facts, actions, children }: Props) {
  return (
    <section className={styles.header} aria-labelledby="record-name">
      <div className={styles.top}>
        <div className={styles.title}>
          <h1 id="record-name">{name}</h1>
          {badges ? <div className={styles.badges}>{badges}</div> : null}
        </div>
        <div className={styles.actions}>{actions}</div>
      </div>
      <dl className={styles.facts}>
        {facts.map((fact) => (
          <div key={fact.label} className={styles.fact}>
            <dt>{fact.label}</dt>
            <dd>{fact.value}</dd>
          </div>
        ))}
      </dl>
      {children}
    </section>
  );
}

/** A fact that isn't filled in. */
export function NotSet({ children = "Not given" }: { children?: ReactNode }) {
  return <span className={styles.notSet}>{children}</span>;
}
