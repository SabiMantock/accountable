import { RotateCw } from "lucide-react";
import { isLocalMode } from "../lib/session";
import { Button } from "./Button";
import styles from "./Notice.module.css";

/** Shown when the backend can't be reached (UI-6), worded for local mode or the built app. */
export function ServerDown({ onRetry }: { onRetry?: () => void }) {
  return (
    <section className={styles.notice} role="alert" aria-labelledby="server-down-title">
      <h1 id="server-down-title" className={styles.title}>
        Accountable's server isn't responding.
      </h1>
      {isLocalMode() ? (
        <p>
          Check that <code>npm run dev</code> is still running, then try again.
        </p>
      ) : (
        <p>Check your internet connection, then try again.</p>
      )}
      {onRetry ? (
        <Button variant="primary" icon={<RotateCw aria-hidden="true" />} onClick={onRetry}>
          Try again
        </Button>
      ) : null}
    </section>
  );
}
