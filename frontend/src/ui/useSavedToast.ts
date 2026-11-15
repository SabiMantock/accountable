import { useToast } from "./Toasts";

/** "Northwind Traders added", with a link to open it (TBL-6), or "... saved" after an edit. */
export function useSavedToast() {
  const toast = useToast();
  return (name: string, path: string, created: boolean) =>
    toast({
      message: created ? `${name} added` : `${name} saved`,
      link: created ? { to: path, label: "Open", name } : undefined,
    });
}
