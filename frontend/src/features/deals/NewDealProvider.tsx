import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { useSavedToast } from "../../ui/useSavedToast";
import { DealFormDialog, type DealDefaults } from "./DealForm";

const NewDealContext = createContext<(defaults?: DealDefaults) => void>(() => {});

/** The New deal form, opened from the top bar, the pipeline's lanes and record pages. */
export function NewDealProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [defaults, setDefaults] = useState<DealDefaults | undefined>();
  const saved = useSavedToast();
  const openNewDeal = useCallback((next?: DealDefaults) => {
    setDefaults(next);
    setOpen(true);
  }, []);
  return (
    <NewDealContext.Provider value={openNewDeal}>
      {children}
      <DealFormDialog
        open={open}
        onOpenChange={setOpen}
        defaults={defaults}
        onSaved={(deal) => saved(deal.name, `/deals/${deal.id}`, true)}
      />
    </NewDealContext.Provider>
  );
}

export function useNewDeal() {
  return useContext(NewDealContext);
}
