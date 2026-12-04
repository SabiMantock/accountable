import { Tooltip } from "radix-ui";
import type { ReactElement } from "react";
import styles from "./Tooltip.module.css";

/** A Midnight tooltip above or below `children`, which must take a ref, such as a button. */
export function WithTooltip({ text, children }: { text: string; children: ReactElement }) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content className={styles.tooltip} sideOffset={6}>
          {text}
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}
