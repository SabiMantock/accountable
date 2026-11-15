import { usePageTitle } from "../../lib/usePageTitle";
import { PageHeader } from "../../ui/PageHeader";
import { QueryState } from "../../ui/QueryState";
import { useContacts } from "./api";

export function ContactsPage() {
  usePageTitle("Contacts");
  const query = useContacts();
  return (
    <>
      <PageHeader title="Contacts" />
      <QueryState queries={[query]}>{() => <p>{query.data?.length} contacts</p>}</QueryState>
    </>
  );
}
