import styles from "./FormError.module.css";

/** A message for the whole form, such as the server not responding. */
export function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p className={styles.error} role="alert">
      {message}
    </p>
  );
}
