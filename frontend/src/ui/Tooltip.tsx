import { Tooltip } from "radix-ui";
import { useState, type ReactElement } from "react";
import { isFocusGivenBack } from "./returnFocus";
import styles from "./Tooltip.module.css";

/** A Midnight tooltip above or below `children`, which must take a ref, such as a button. */
export function WithTooltip({ text, children }: { text: string; children: ReactElement }) {
  const [open, setOpen] = useState(false);
  return (
    // Radix opens it whenever its button takes focus, so it skips the focus a closing dialog or
    // menu gives back: the person has just used that button (A11Y-4).
    <Tooltip.Root open={open} onOpenChange={(next) => setOpen(next && !isFocusGivenBack())}>
      <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content className={styles.tooltip} sideOffset={6}>
          {text}
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}
