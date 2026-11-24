import type { InputHTMLAttributes, Ref } from "react";
import { inputClass } from "./Field";
import styles from "./TimeInput.module.css";

export const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

/** A 24-hour HH:MM text field. Chrome's time input can be 12-hour, which UI-2 rules out. */
export function TimeInput({
  className,
  ref,
  ...rest
}: InputHTMLAttributes<HTMLInputElement> & { ref?: Ref<HTMLInputElement> }) {
  return (
    <input
      ref={ref}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      placeholder="15:30"
      maxLength={5}
      className={[inputClass, styles.time, className].filter(Boolean).join(" ")}
      {...rest}
    />
  );
}
