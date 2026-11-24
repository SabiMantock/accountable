import { useId, type ReactNode } from "react";
import styles from "./Field.module.css";

export type ControlProps = {
  id: string;
  "aria-invalid": boolean;
  "aria-describedby"?: string;
  "aria-required"?: boolean;
};

type Props = {
  label: string;
  required?: boolean;
  error?: string;
  hint?: ReactNode;
  /** Renders the control with the id and aria attributes it needs, and the label's id. */
  children: (control: ControlProps, labelId: string) => ReactNode;
};

/** A label above its field, "Required" where it applies, and the error under it (UI-5). */
export function Field({ label, required, error, hint, children }: Props) {
  const id = useId();
  const labelId = `${id}-label`;
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const describedBy = [error ? errorId : null, hint ? hintId : null].filter(Boolean).join(" ") || undefined;
  return (
    <div className={styles.field}>
      <label className={styles.label} htmlFor={id} id={labelId}>
        {label}
        {required ? <span className={styles.required}>Required</span> : null}
      </label>
      {children(
        { id, "aria-invalid": Boolean(error), "aria-describedby": describedBy, "aria-required": required || undefined },
        labelId,
      )}
      {hint ? (
        <div className={styles.hint} id={hintId}>
          {hint}
        </div>
      ) : null}
      {error ? (
        <p className={styles.error} id={errorId}>
          {error}
        </p>
      ) : null}
    </div>
  );
}

export const inputClass = styles.input;
export const errorClass = styles.error;
export const fieldRowClass = styles.row;
