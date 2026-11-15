import { Link } from "react-router";
import { usePageTitle } from "../lib/usePageTitle";
import styles from "./Notice.module.css";

export type RecordKind = "organization" | "contact" | "deal";

const TABLES: Record<RecordKind, { path: string; label: string }> = {
  organization: { path: "/organizations", label: "Back to organizations" },
  contact: { path: "/contacts", label: "Back to contacts" },
  deal: { path: "/deals", label: "Back to deals" },
};

/** "This deal doesn't exist. It may have been deleted." with a link back to its table (UI-7). */
export function NotFound({ kind }: { kind?: RecordKind }) {
  usePageTitle(kind ? "Not found" : "Page not found");
  return (
    <section className={styles.notice} aria-labelledby="not-found-title">
      <h1 id="not-found-title" className={styles.title}>
        {kind ? `This ${kind} doesn't exist. It may have been deleted.` : "This page doesn't exist."}
      </h1>
      {kind ? <Link to={TABLES[kind].path}>{TABLES[kind].label}</Link> : <Link to="/">Go to the dashboard</Link>}
    </section>
  );
}
