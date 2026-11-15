import { useEffect } from "react";

/** Sets the document title, such as "Deals · Accountable". */
export function usePageTitle(title: string | undefined) {
  useEffect(() => {
    document.title = title ? `${title} · Accountable` : "Accountable";
  }, [title]);
}
