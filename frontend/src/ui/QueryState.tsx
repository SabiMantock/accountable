import type { UseQueryResult } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { errorMessage, NotFoundError, ServerDownError } from "../lib/api";
import { Button } from "./Button";
import { NotFound, type RecordKind } from "./NotFound";
import { ServerDown } from "./ServerDown";
import styles from "./Notice.module.css";

type Props = {
  queries: UseQueryResult<unknown>[];
  /** The kind of record, so a 404 shows "This deal doesn't exist". */
  kind?: RecordKind;
  children: () => ReactNode;
};

/** Shows the page once every query has its data, or says what went wrong. */
export function QueryState({ queries, kind, children }: Props) {
  const failed = queries.find((q) => q.isError);
  if (failed) {
    const retry = () => queries.forEach((q) => q.isError && q.refetch());
    if (failed.error instanceof NotFoundError) return <NotFound kind={kind} />;
    if (failed.error instanceof ServerDownError) return <ServerDown onRetry={retry} />;
    return (
      <section className={styles.notice} role="alert">
        <h1 className={styles.title}>{errorMessage(failed.error)}</h1>
        <Button variant="primary" onClick={retry}>
          Try again
        </Button>
      </section>
    );
  }
  if (queries.some((q) => q.isPending)) {
    return (
      <p className="muted" role="status">
        Loading
      </p>
    );
  }
  return <>{children()}</>;
}
