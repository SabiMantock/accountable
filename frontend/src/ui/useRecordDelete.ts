import { useNavigate } from "react-router";
import type { DeleteMessage } from "../lib/deleteMessages";
import { useToast } from "./Toasts";
import { useDeleteDialog } from "./useDeleteDialog";

/** Delete from a record's own page: ask, delete, then go back to its table (DEL-7). */
export function useRecordDelete(options: {
  name: string;
  tablePath: string;
  message: () => Promise<DeleteMessage>;
  remove: () => Promise<unknown>;
}) {
  const navigate = useNavigate();
  const toast = useToast();
  return useDeleteDialog<null>({
    message: options.message,
    remove: options.remove,
    onDeleted: () => {
      navigate(options.tablePath);
      toast({ message: `${options.name} deleted` });
    },
  });
}
