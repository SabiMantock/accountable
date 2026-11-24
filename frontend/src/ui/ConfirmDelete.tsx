import { AlertDialog } from "radix-ui";
import { useRef, useState } from "react";
import { errorMessage } from "../lib/api";
import type { DeleteMessage } from "../lib/deleteMessages";
import { Button } from "./Button";
import styles from "./Dialog.module.css";
import own from "./ConfirmDelete.module.css";
import { rememberOpener } from "./returnFocus";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** null while the counts are still loading. */
  message: DeleteMessage | null;
  onConfirm: () => Promise<unknown>;
};

/** Asks before deleting (DEL-1). Cancel has focus when it opens; nothing changes until Delete. */
export function ConfirmDelete({ open, onOpenChange, message, onConfirm }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const giveBack = useRef<() => void>(() => {});

  async function confirm(event: React.MouseEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await onConfirm();
      onOpenChange(false);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AlertDialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!next) setError(null);
        onOpenChange(next);
      }}
    >
      <AlertDialog.Portal>
        <AlertDialog.Overlay className={styles.overlay} />
        <AlertDialog.Content
          className={styles.content}
          onOpenAutoFocus={() => {
            // Radix still puts focus on Cancel; this only remembers what to give it back to.
            giveBack.current = rememberOpener();
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            giveBack.current();
          }}
        >
          <AlertDialog.Title className={styles.title}>{message?.title ?? "Delete"}</AlertDialog.Title>
          <AlertDialog.Description className={own.detail}>
            {message ? message.detail : "Checking what's linked to it"}
          </AlertDialog.Description>
          {error ? (
            <p className={own.error} role="alert">
              {error}
            </p>
          ) : null}
          <div className={styles.actions}>
            <AlertDialog.Cancel asChild>
              <Button variant="secondary">Cancel</Button>
            </AlertDialog.Cancel>
            <AlertDialog.Action asChild>
              <Button variant="danger" onClick={confirm} disabled={busy || !message}>
                Delete
              </Button>
            </AlertDialog.Action>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
