import { X } from "lucide-react";
import { Dialog as Radix } from "radix-ui";
import { useRef, type ReactNode } from "react";
import { rememberOpener } from "./returnFocus";
import styles from "./Dialog.module.css";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: ReactNode;
};

/** A 520-pixel dialog. Radix keeps focus inside, closes on Escape and returns focus (A11Y-4). */
export function Dialog({ open, onOpenChange, title, description, children }: Props) {
  const giveBack = useRef<() => void>(() => {});
  return (
    <Radix.Root open={open} onOpenChange={onOpenChange}>
      <Radix.Portal>
        <Radix.Overlay className={styles.overlay} />
        <Radix.Content
          className={styles.content}
          {...(description ? {} : { "aria-describedby": undefined })}
          onOpenAutoFocus={(event) => {
            giveBack.current = rememberOpener();
            // Start in the first field, not on the Close button.
            const first = (event.currentTarget as HTMLElement | null)?.querySelector<HTMLElement>(
              "input, textarea, select",
            );
            if (first) {
              event.preventDefault();
              first.focus();
            }
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            giveBack.current();
          }}
          onEscapeKeyDown={(event) => {
            // An open picker takes Escape first: it closes the list and keeps the form open.
            if ((event.target as Element | null)?.closest?.("[data-combobox-open]")) event.preventDefault();
          }}
        >
          <div className={styles.head}>
            <Radix.Title className={styles.title}>{title}</Radix.Title>
            <Radix.Close className={styles.close} aria-label="Close">
              <X aria-hidden="true" />
            </Radix.Close>
          </div>
          {description ? <Radix.Description className={styles.description}>{description}</Radix.Description> : null}
          {children}
        </Radix.Content>
      </Radix.Portal>
    </Radix.Root>
  );
}

/** Save and Cancel at the foot of a form dialog. */
export function DialogActions({ children }: { children: ReactNode }) {
  return <div className={styles.actions}>{children}</div>;
}
