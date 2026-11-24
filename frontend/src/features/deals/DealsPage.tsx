import { Plus } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { dealDelete } from "../../lib/deleteMessages";
import { formatDate, money, percent } from "../../lib/format";
import { usePageTitle } from "../../lib/usePageTitle";
import { AlertBadge, StageBadge } from "../../ui/Badge";
import { Button } from "../../ui/Button";
import { DataTable, type Column } from "../../ui/DataTable";
import { PageHeader } from "../../ui/PageHeader";
import { Panel } from "../../ui/Panel";
import { QueryState } from "../../ui/QueryState";
import { RecordLink } from "../../ui/RecordLink";
import { useToast } from "../../ui/Toasts";
import { useDeleteDialog } from "../../ui/useDeleteDialog";
import { useSavedToast } from "../../ui/useSavedToast";
import { dealDeleteImpact, useDeals, useDeleteDeal, type DealRow } from "./api";
import { DealFormDialog } from "./DealForm";
import { useNewDeal } from "./NewDealProvider";
import { expectedRevenue, isLate, STAGE_KEYS } from "./stages";
import styles from "./DealsPage.module.css";

const COLUMNS: Column<DealRow>[] = [
  { id: "name", header: "Name", value: (d) => d.name, cell: (d) => <Link to={`/deals/${d.id}`}>{d.name}</Link> },
  {
    id: "stage",
    header: "Stage",
    value: (d) => STAGE_KEYS.indexOf(d.stage),
    cell: (d) => <StageBadge stage={d.stage} />,
  },
  { id: "value", header: "Value", value: (d) => d.value, cell: (d) => money(d.value), numeric: true },
  {
    id: "probability",
    header: "Probability",
    value: (d) => d.probability,
    cell: (d) => percent(d.probability),
    numeric: true,
  },
  {
    id: "expected",
    header: "Expected revenue",
    value: (d) => expectedRevenue([d]),
    cell: (d) => money(expectedRevenue([d])),
    numeric: true,
  },
  {
    id: "close_date",
    header: "Close date",
    value: (d) => d.close_date,
    cell: (d) =>
      d.close_date ? (
        <span className={styles.date}>
          {formatDate(d.close_date)}
          {isLate(d) ? <AlertBadge /> : null}
        </span>
      ) : null,
  },
  {
    id: "organization",
    header: "Organization",
    value: (d) => d.organization_name,
    cell: (d) => (
      <RecordLink
        to={d.organization_id ? `/organizations/${d.organization_id}` : null}
        name={d.organization_name}
        missing="No organization"
      />
    ),
  },
  {
    id: "contact",
    header: "Main contact",
    value: (d) => d.contact_name,
    cell: (d) => (
      <RecordLink to={d.contact_id ? `/contacts/${d.contact_id}` : null} name={d.contact_name} missing="No contact" />
    ),
  },
];
const searchFields = (d: DealRow) => [d.name, d.organization_name, d.contact_name];

export function DealsPage() {
  usePageTitle("Deals");
  const deals = useDeals();
  const openNewDeal = useNewDeal();
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<{ open: boolean; deal?: DealRow }>({ open: false });
  const deleteDeal = useDeleteDeal();
  const toast = useToast();
  const saved = useSavedToast();
  const remover = useDeleteDialog<DealRow>({
    message: async (d) => dealDelete(d.name, await dealDeleteImpact(d.id)),
    remove: (d) => deleteDeal.mutateAsync(d.id),
    onDeleted: (d) => toast({ message: `${d.name} deleted` }),
  });

  const newButton = (
    <Button variant="primary" icon={<Plus aria-hidden="true" />} onClick={() => openNewDeal()}>
      New deal
    </Button>
  );

  return (
    <>
      <PageHeader title="Deals" actions={newButton} />
      <Panel aria-label="Deals table">
        <QueryState queries={[deals]}>
          {() => (
            <DataTable
              noun={{ one: "deal", many: "deals" }}
              rows={deals.data!}
              total={deals.data!.length}
              columns={COLUMNS}
              searchFields={searchFields}
              query={query}
              onQueryChange={setQuery}
              rowName={(d) => d.name}
              onEdit={(d) => setEditing({ open: true, deal: d })}
              onDelete={remover.ask}
              newButton={newButton}
            />
          )}
        </QueryState>
      </Panel>
      <DealFormDialog
        open={editing.open}
        onOpenChange={(open) => setEditing((e) => ({ ...e, open }))}
        deal={editing.deal}
        onSaved={(d, created) => saved(d.name, `/deals/${d.id}`, created)}
      />
      {remover.dialog}
    </>
  );
}
