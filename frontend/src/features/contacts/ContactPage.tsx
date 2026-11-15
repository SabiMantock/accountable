import { useRecordId } from "../../lib/useRecordId";
import { usePageTitle } from "../../lib/usePageTitle";
import { NotFound } from "../../ui/NotFound";
import { PageHeader } from "../../ui/PageHeader";
import { QueryState } from "../../ui/QueryState";
import { useContact } from "./api";

export function ContactPage() {
  const id = useRecordId();
  const query = useContact(id);
  usePageTitle(query.data?.name);
  if (Number.isNaN(id)) return <NotFound kind="contact" />;
  return (
    <QueryState queries={[query]} kind="contact">
      {() => <PageHeader title={query.data!.name} />}
    </QueryState>
  );
}
