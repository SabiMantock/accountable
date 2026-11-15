import { useRecordId } from "../../lib/useRecordId";
import { usePageTitle } from "../../lib/usePageTitle";
import { NotFound } from "../../ui/NotFound";
import { PageHeader } from "../../ui/PageHeader";
import { QueryState } from "../../ui/QueryState";
import { useDeal } from "./api";

export function DealPage() {
  const id = useRecordId();
  const query = useDeal(id);
  usePageTitle(query.data?.name);
  if (Number.isNaN(id)) return <NotFound kind="deal" />;
  return (
    <QueryState queries={[query]} kind="deal">
      {() => <PageHeader title={query.data!.name} />}
    </QueryState>
  );
}
