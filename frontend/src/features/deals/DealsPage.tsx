import { usePageTitle } from "../../lib/usePageTitle";
import { PageHeader } from "../../ui/PageHeader";
import { QueryState } from "../../ui/QueryState";
import { useDeals } from "./api";

export function DealsPage() {
  usePageTitle("Deals");
  const query = useDeals();
  return (
    <>
      <PageHeader title="Deals" />
      <QueryState queries={[query]}>{() => <p>{query.data?.length} deals</p>}</QueryState>
    </>
  );
}
