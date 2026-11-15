import { useRef, useState } from "react";
import { errorMessage } from "../lib/api";
import type { DeleteMessage } from "../lib/deleteMessages";
import { ConfirmDelete } from "./ConfirmDelete";

type Options<T> = {
  /** The confirmation's wording, usually from the record's delete-impact counts. */
  message: (record: T) => Promise<DeleteMessage> | DeleteMessage;
  remove: (record: T) => Promise<unknown>;
  onDeleted?: (record: T) => void;
};

/** Asks before deleting, with the counted message (DEL-1). Returns `ask` and the dialog to render. */
export function useDeleteDialog<T>({ message, remove, onDeleted }: Options<T>) {
  const [record, setRecord] = useState<T | null>(null);
  const [text, setText] = useState<DeleteMessage | null>(null);
  const [open, setOpen] = useState(false);
  const request = useRef(0);

  function ask(target: T) {
    const mine = ++request.current;
    setRecord(target);
    setText(null);
    setOpen(true);
    Promise.resolve(message(target)).then(
      (m) => mine === request.current && setText(m),
      (error) => mine === request.current && setText({ title: "This can't be deleted right now", detail: errorMessage(error) }),
    );
  }

  const dialog = (
    <ConfirmDelete
      open={open}
      onOpenChange={setOpen}
      message={text}
      onConfirm={async () => {
        if (!record) return;
        await remove(record);
        onDeleted?.(record);
      }}
    />
  );
  return { ask, dialog };
}
