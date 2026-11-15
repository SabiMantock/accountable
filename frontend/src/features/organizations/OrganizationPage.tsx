import { useRecordId } from "../../lib/useRecordId";
import { usePageTitle } from "../../lib/usePageTitle";
import { NotFound } from "../../ui/NotFound";
import { PageHeader } from "../../ui/PageHeader";
import { QueryState } from "../../ui/QueryState";
import { useOrganization } from "./api";

export function OrganizationPage() {
  const id = useRecordId();
  const query = useOrganization(id);
  usePageTitle(query.data?.name);
  if (Number.isNaN(id)) return <NotFound kind="organization" />;
  return (
    <QueryState queries={[query]} kind="organization">
      {() => <PageHeader title={query.data!.name} />}
    </QueryState>
  );
}
