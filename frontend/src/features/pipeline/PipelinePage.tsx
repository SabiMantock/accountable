import { usePageTitle } from "../../lib/usePageTitle";
import { PageHeader } from "../../ui/PageHeader";
import { QueryState } from "../../ui/QueryState";
import { useDeals } from "../deals/api";

export function PipelinePage() {
  usePageTitle("Pipeline");
  const deals = useDeals();
  return (
    <>
      <PageHeader title="Pipeline" />
      <QueryState queries={[deals]}>{() => <p>{deals.data?.length} deals</p>}</QueryState>
    </>
  );
}
