import { Plus } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { organizationDelete } from "../../lib/deleteMessages";
import { money } from "../../lib/format";
import { usePageTitle } from "../../lib/usePageTitle";
import { Button } from "../../ui/Button";
import { DataTable, type Column } from "../../ui/DataTable";
import { PageHeader } from "../../ui/PageHeader";
import { Panel } from "../../ui/Panel";
import { QueryState } from "../../ui/QueryState";
import { WebsiteLink } from "../../ui/RecordLink";
import { useToast } from "../../ui/Toasts";
import { useDeleteDialog } from "../../ui/useDeleteDialog";
import { useSavedToast } from "../../ui/useSavedToast";
import { organizationDeleteImpact, useDeleteOrganization, useOrganizations, type OrganizationRow } from "./api";
import { OrganizationFormDialog } from "./OrganizationForm";

const COLUMNS: Column<OrganizationRow>[] = [
  {
    id: "name",
    header: "Name",
    value: (o) => o.name,
    cell: (o) => <Link to={`/organizations/${o.id}`}>{o.name}</Link>,
  },
  { id: "industry", header: "Industry", value: (o) => o.industry },
  {
    id: "website",
    header: "Website",
    value: (o) => o.website,
    cell: (o) => (o.website ? <WebsiteLink url={o.website} /> : null),
  },
  { id: "contacts", header: "Contacts", value: (o) => o.contact_count, numeric: true },
  { id: "open_deals", header: "Open deals", value: (o) => o.open_deal_count, numeric: true },
  {
    id: "open_value",
    header: "Open value",
    value: (o) => o.open_value,
    cell: (o) => money(o.open_value),
    numeric: true,
  },
];
const searchFields = (o: OrganizationRow) => [o.name, o.industry, o.website];

export function OrganizationsPage() {
  usePageTitle("Organizations");
  const organizations = useOrganizations();
  const [query, setQuery] = useState("");
  const [form, setForm] = useState<{ open: boolean; organization?: OrganizationRow }>({ open: false });
  const deleteOrganization = useDeleteOrganization();
  const toast = useToast();
  const saved = useSavedToast();
  const remover = useDeleteDialog<OrganizationRow>({
    message: async (o) => organizationDelete(o.name, await organizationDeleteImpact(o.id)),
    remove: (o) => deleteOrganization.mutateAsync(o.id),
    onDeleted: (o) => toast({ message: `${o.name} deleted` }),
  });

  const newButton = (
    <Button variant="primary" icon={<Plus aria-hidden="true" />} onClick={() => setForm({ open: true })}>
      New organization
    </Button>
  );

  return (
    <>
      <PageHeader title="Organizations" actions={newButton} />
      <Panel aria-label="Organizations table">
        <QueryState queries={[organizations]}>
          {() => (
            <DataTable
              noun={{ one: "organization", many: "organizations" }}
              rows={organizations.data!}
              total={organizations.data!.length}
              columns={COLUMNS}
              searchFields={searchFields}
              query={query}
              onQueryChange={setQuery}
              rowName={(o) => o.name}
              onEdit={(o) => setForm({ open: true, organization: o })}
              onDelete={remover.ask}
              newButton={newButton}
            />
          )}
        </QueryState>
      </Panel>
      <OrganizationFormDialog
        open={form.open}
        onOpenChange={(open) => setForm((f) => ({ ...f, open }))}
        organization={form.organization}
        onSaved={(o, created) => saved(o.name, `/organizations/${o.id}`, created)}
      />
      {remover.dialog}
    </>
  );
}
