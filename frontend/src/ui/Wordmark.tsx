import styles from "./Wordmark.module.css";

/** "Accountable" with its dot, in the top bar and on the sign-in screens. */
export function Wordmark() {
  return (
    <div className={styles.wordmark}>
      <span className={styles.mark} aria-hidden="true" />
      Accountable
    </div>
  );
}
