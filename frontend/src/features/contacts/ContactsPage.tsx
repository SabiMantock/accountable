import { Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { contactDelete } from "../../lib/deleteMessages";
import { usePageTitle } from "../../lib/usePageTitle";
import { STATUSES, StatusBadge, type ContactStatus } from "../../ui/Badge";
import { Button } from "../../ui/Button";
import { DataTable, type Column } from "../../ui/DataTable";
import { PageHeader } from "../../ui/PageHeader";
import { Panel } from "../../ui/Panel";
import { QueryState } from "../../ui/QueryState";
import { RecordLink } from "../../ui/RecordLink";
import { matchesSearch } from "../../ui/table";
import { useToast } from "../../ui/Toasts";
import { useDeleteDialog } from "../../ui/useDeleteDialog";
import { useSavedToast } from "../../ui/useSavedToast";
import { contactDeleteImpact, useContacts, useDeleteContact, type ContactRow } from "./api";
import { ContactFormDialog } from "./ContactForm";
import styles from "./ContactsPage.module.css";

const STATUS_ORDER = STATUSES.map((s) => s.key);

const COLUMNS: Column<ContactRow>[] = [
  { id: "name", header: "Name", value: (c) => c.name, cell: (c) => <Link to={`/contacts/${c.id}`}>{c.name}</Link> },
  {
    id: "status",
    header: "Status",
    value: (c) => STATUS_ORDER.indexOf(c.status),
    cell: (c) => <StatusBadge status={c.status} />,
  },
  {
    id: "organization",
    header: "Organization",
    value: (c) => c.organization_name,
    cell: (c) => (
      <RecordLink
        to={c.organization_id ? `/organizations/${c.organization_id}` : null}
        name={c.organization_name}
        missing="No organization"
      />
    ),
  },
  { id: "job_title", header: "Job title", value: (c) => c.job_title },
  { id: "email", header: "Email", value: (c) => c.email },
  { id: "phone", header: "Phone", value: (c) => c.phone },
];
const searchFields = (c: ContactRow) => [c.name, c.email, c.phone, c.job_title, c.organization_name];

function readStatus(value: string | null): ContactStatus | null {
  return STATUS_ORDER.includes(value as ContactStatus) ? (value as ContactStatus) : null;
}

export function ContactsPage() {
  usePageTitle("Contacts");
  const contacts = useContacts();
  const [params, setParams] = useSearchParams();
  const status = readStatus(params.get("status"));
  const [query, setQuery] = useState("");
  const [form, setForm] = useState<{ open: boolean; contact?: ContactRow }>({ open: false });
  const deleteContact = useDeleteContact();
  const toast = useToast();
  const saved = useSavedToast();
  const remover = useDeleteDialog<ContactRow>({
    message: async (c) => contactDelete(c.name, await contactDeleteImpact(c.id)),
    remove: (c) => deleteContact.mutateAsync(c.id),
    onDeleted: (c) => toast({ message: `${c.name} deleted` }),
  });

  const all = useMemo(() => contacts.data ?? [], [contacts.data]);
  // The counts follow the search, so each one matches the rows its filter shows.
  const counts = useMemo(() => {
    const found = all.filter((c) => matchesSearch(searchFields(c), query));
    return {
      all: found.length,
      ...Object.fromEntries(STATUS_ORDER.map((s) => [s, found.filter((c) => c.status === s).length])),
    };
  }, [all, query]) as Record<ContactStatus | "all", number>;
  const rows = useMemo(() => (status ? all.filter((c) => c.status === status) : all), [all, status]);

  function choose(next: ContactStatus | null) {
    setParams(next ? { status: next } : {}, { replace: true });
  }

  const newButton = (
    <Button variant="primary" icon={<Plus aria-hidden="true" />} onClick={() => setForm({ open: true })}>
      New contact
    </Button>
  );

  const filter = (
    <div className={styles.filter} role="group" aria-label="Show contacts by status">
      {[{ key: null, name: "All" }, ...STATUSES].map((s) => (
        <button
          key={s.key ?? "all"}
          type="button"
          className={styles.option}
          aria-pressed={status === s.key}
          onClick={() => choose(s.key)}
        >
          {s.name}
          <span className={styles.count}>{counts[s.key ?? "all"]}</span>
        </button>
      ))}
    </div>
  );

  return (
    <>
      <PageHeader title="Contacts" actions={newButton} />
      <Panel aria-label="Contacts table">
        <QueryState queries={[contacts]}>
          {() => (
            <DataTable
              noun={{ one: "contact", many: "contacts" }}
              rows={rows}
              total={all.length}
              columns={COLUMNS}
              searchFields={searchFields}
              query={query}
              onQueryChange={setQuery}
              rowName={(c) => c.name}
              onEdit={(c) => setForm({ open: true, contact: c })}
              onDelete={remover.ask}
              newButton={newButton}
              toolbar={filter}
              filteredEmpty={`No contacts with the ${STATUSES.find((s) => s.key === status)?.name ?? ""} status.`}
            />
          )}
        </QueryState>
      </Panel>
      <ContactFormDialog
        open={form.open}
        onOpenChange={(open) => setForm((f) => ({ ...f, open }))}
        contact={form.contact}
        onSaved={(c, created) => saved(c.name, `/contacts/${c.id}`, created)}
      />
      {remover.dialog}
    </>
  );
}
