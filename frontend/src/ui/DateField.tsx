import { CalendarDays } from "lucide-react";
import { Popover } from "radix-ui";
import { useState, type Ref } from "react";
import { DayPicker } from "react-day-picker";
import "react-day-picker/style.css";
import { formatDate, formatLongDate, isoDay, parseDay } from "../lib/format";
import { Button } from "./Button";
import { inputClass, type ControlProps } from "./Field";
import styles from "./DateField.module.css";

type Props = {
  control: ControlProps;
  labelId: string;
  value: string | null;
  onChange: (value: string | null) => void;
  /** Optional dates get a Clear button. */
  optional?: boolean;
  placeholder?: string;
  /** React Hook Form's ref, so an error can put focus here (UI-5). */
  buttonRef?: Ref<HTMLButtonElement>;
};

/**
 * A button that shows the date as 14 Nov 2026 and opens a calendar. Chrome's own
 * date input would show 11/14/2026 on a US computer, which UI-2 rules out.
 */
export function DateField({
  control,
  labelId,
  value,
  onChange,
  optional,
  placeholder = "Choose a date",
  buttonRef,
}: Props) {
  const [open, setOpen] = useState(false);
  const valueId = `${control.id}-value`;
  const selected = value ? parseDay(value) : undefined;

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button
          ref={buttonRef}
          type="button"
          className={[inputClass, styles.trigger].join(" ")}
          {...control}
          aria-labelledby={`${labelId} ${valueId}`}
        >
          <span id={valueId} className={value ? undefined : styles.placeholder}>
            {value ? formatDate(value) : placeholder}
          </span>
          <CalendarDays aria-hidden="true" />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          className={styles.popover}
          sideOffset={6}
          align="start"
          onOpenAutoFocus={(event) => {
            // Start on the selected day, or today: the one day DayPicker puts in the tab order.
            event.preventDefault();
            (event.currentTarget as HTMLElement)
              .querySelector<HTMLElement>('[role="gridcell"] [tabindex="0"]')
              ?.focus();
          }}
        >
          <DayPicker
            mode="single"
            selected={selected}
            defaultMonth={selected ?? new Date()}
            onSelect={(day) => {
              if (day) onChange(isoDay(day));
              setOpen(false);
            }}
            weekStartsOn={1}
            labels={{
              // "Sunday, 15 Nov 2026": the app's own date format, with the visible day number in the name.
              labelDayButton: (date, modifiers) =>
                `${modifiers.today ? "Today, " : ""}${formatLongDate(date)}${modifiers.selected ? ", selected" : ""}`,
            }}
          />
          {optional && value ? (
            <div className={styles.footer}>
              <Button
                variant="ghost"
                onClick={() => {
                  onChange(null);
                  setOpen(false);
                }}
              >
                Clear date
              </Button>
            </div>
          ) : null}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
