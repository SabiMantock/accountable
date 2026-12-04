import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { organizationDelete } from "../../lib/deleteMessages";
import { money, plural } from "../../lib/format";
import { usePageTitle } from "../../lib/usePageTitle";
import { useRecordId } from "../../lib/useRecordId";
import { StatusBadge } from "../../ui/Badge";
import { Button } from "../../ui/Button";
import { NotFound } from "../../ui/NotFound";
import { Panel } from "../../ui/Panel";
import { PanelHeading } from "../../ui/PanelHeading";
import { QueryState } from "../../ui/QueryState";
import { NotSet, RecordHeader } from "../../ui/RecordHeader";
import { WebsiteLink } from "../../ui/RecordLink";
import layout from "../../ui/RecordLayout.module.css";
import { useRecordDelete } from "../../ui/useRecordDelete";
import { useSavedToast } from "../../ui/useSavedToast";
import { ContactFormDialog } from "../contacts/ContactForm";
import { useNewDeal } from "../deals/NewDealProvider";
import { DealList } from "../deals/DealList";
import { organizationDeleteImpact, useDeleteOrganization, useOrganization, type Organization } from "./api";
import { OrganizationFormDialog } from "./OrganizationForm";
import { addedBy } from "../users/people";

export function OrganizationPage() {
  const id = useRecordId();
  const query = useOrganization(id);
  usePageTitle(query.data?.name);
  if (Number.isNaN(id)) return <NotFound kind="organization" />;
  return (
    <QueryState queries={[query]} kind="organization">
      {() => <OrganizationView organization={query.data!} />}
    </QueryState>
  );
}

function OrganizationView({ organization: org }: { organization: Organization }) {
  const [editing, setEditing] = useState(false);
  const [addingContact, setAddingContact] = useState(false);
  const openNewDeal = useNewDeal();
  const saved = useSavedToast();
  const deleteOrganization = useDeleteOrganization(org.id);
  const remover = useRecordDelete({
    name: org.name,
    tablePath: "/organizations",
    message: async () => organizationDelete(org.name, await organizationDeleteImpact(org.id)),
    remove: () => deleteOrganization.mutateAsync(org.id),
  });

  return (
    <div className={layout.page}>
      <RecordHeader
        name={org.name}
        facts={[
          { label: "Industry", value: org.industry ?? <NotSet /> },
          { label: "Website", value: org.website ? <WebsiteLink url={org.website} /> : <NotSet /> },
          { label: "Contacts", value: <span className="num">{org.contact_count}</span> },
          { label: "Open deals", value: <span className="num">{org.open_deal_count}</span> },
          { label: "Open value", value: <span className="num">{money(org.open_value)}</span> },
          { label: "Added by", value: addedBy(org) },
        ]}
        actions={
          <>
            <Button icon={<Pencil aria-hidden="true" />} onClick={() => setEditing(true)}>
              Edit
            </Button>
            <Button icon={<Trash2 aria-hidden="true" />} onClick={() => remover.ask(null)}>
              Delete
            </Button>
          </>
        }
      >
        <div className={layout.notes}>
          <div className={layout.notesLabel}>Notes</div>
          {org.notes ? <p>{org.notes}</p> : <NotSet>No notes</NotSet>}
        </div>
      </RecordHeader>

      <div className={layout.columns}>
        <Panel className={layout.half} aria-labelledby="org-contacts">
          <PanelHeading
            id="org-contacts"
            title="Contacts"
            sub={plural(org.contacts.length, "contact", "contacts")}
            actions={
              <Button variant="secondary" icon={<Plus aria-hidden="true" />} onClick={() => setAddingContact(true)}>
                New contact
              </Button>
            }
          />
          {org.contacts.length ? (
            <ul className={layout.list}>
              {org.contacts.map((c) => (
                <li key={c.id} className={layout.item}>
                  <div className={layout.itemMain}>
                    <Link to={`/contacts/${c.id}`}>{c.name}</Link>
                    <div className={layout.itemSub}>
                      {[c.job_title, c.email].filter(Boolean).join(" · ") || "No job title or email"}
                    </div>
                  </div>
                  <div className={layout.itemSide}>
                    <StatusBadge status={c.status} />
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className={layout.empty}>No contacts yet.</p>
          )}
        </Panel>

        <Panel className={layout.half} aria-labelledby="org-deals">
          <PanelHeading
            id="org-deals"
            title="Deals"
            sub={`${plural(org.open_deal_count, "open deal", "open deals")}, ${money(org.open_value)}`}
            actions={
              <Button
                variant="secondary"
                icon={<Plus aria-hidden="true" />}
                onClick={() => openNewDeal({ organization_id: org.id })}
              >
                New deal
              </Button>
            }
          />
          <DealList deals={org.deals} empty="No deals yet." />
        </Panel>
      </div>

      <OrganizationFormDialog
        open={editing}
        onOpenChange={setEditing}
        organization={org}
        onSaved={(o) => saved(o.name, `/organizations/${o.id}`, false)}
      />
      <ContactFormDialog
        open={addingContact}
        onOpenChange={setAddingContact}
        organizationId={org.id}
        onSaved={(c) => saved(c.name, `/contacts/${c.id}`, true)}
      />
      {remover.dialog}
    </div>
  );
}
