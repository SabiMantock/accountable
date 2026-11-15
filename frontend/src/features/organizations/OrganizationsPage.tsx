import { usePageTitle } from "../../lib/usePageTitle";
import { PageHeader } from "../../ui/PageHeader";
import { QueryState } from "../../ui/QueryState";
import { useOrganizations } from "./api";

export function OrganizationsPage() {
  usePageTitle("Organizations");
  const query = useOrganizations();
  return (
    <>
      <PageHeader title="Organizations" />
      <QueryState queries={[query]}>{() => <p>{query.data?.length} organizations</p>}</QueryState>
    </>
  );
}
