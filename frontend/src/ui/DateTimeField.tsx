import { useId } from "react";
import { DateField } from "./DateField";
import { TimeInput } from "./TimeInput";
import type { InputHTMLAttributes } from "react";
import styles from "./DateTimeField.module.css";
import fieldStyles from "./Field.module.css";

type Props = {
  label: string;
  date: string | null;
  onDateChange: (date: string | null) => void;
  /** The time field's own props, such as React Hook Form's register("time"). */
  timeProps: InputHTMLAttributes<HTMLInputElement>;
  error?: string;
};

/** A date and a 24-hour time, side by side, read as 14 Nov 2026 and 15:30 (UI-2). */
export function DateTimeField({ label, date, onDateChange, timeProps, error }: Props) {
  const id = useId();
  const labelId = `${id}-label`;
  const errorId = `${id}-error`;
  return (
    <div className={fieldStyles.field} role="group" aria-labelledby={labelId}>
      <span className={fieldStyles.label} id={labelId}>
        {label}
      </span>
      <div className={styles.row}>
        <div className={styles.date}>
          <span id={`${id}-date`} className="sr-only">
            {label}, date
          </span>
          <DateField
            control={{ id: `${id}-date-button`, "aria-invalid": false }}
            labelId={`${id}-date`}
            value={date}
            onChange={onDateChange}
          />
        </div>
        <label className="sr-only" htmlFor={`${id}-time`}>
          {label}, time (24-hour)
        </label>
        <TimeInput
          id={`${id}-time`}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : undefined}
          {...timeProps}
        />
      </div>
      {error ? (
        <p className={fieldStyles.error} id={errorId}>
          {error}
        </p>
      ) : null}
    </div>
  );
}
