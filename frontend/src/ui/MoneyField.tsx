import type { InputHTMLAttributes, Ref } from "react";
import { inputClass } from "./Field";
import styles from "./MoneyField.module.css";

/** A text field for whole dollars. It takes 48000, 48,000 or $48,000; lib/format parseMoney reads it. */
export function MoneyField({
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
      placeholder="$0"
      className={[inputClass, styles.money, className].filter(Boolean).join(" ")}
      {...rest}
    />
  );
}
