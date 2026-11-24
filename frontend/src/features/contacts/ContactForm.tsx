import { useMemo, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { changedOnly, check, orNull, showServerErrors } from "../../lib/forms";
import { STATUSES, type ContactStatus } from "../../ui/Badge";
import { Button } from "../../ui/Button";
import { Combobox } from "../../ui/Combobox";
import { Dialog, DialogActions } from "../../ui/Dialog";
import { Field, fieldRowClass, inputClass } from "../../ui/Field";
import { FormError } from "../../ui/FormError";
import { useOrganizations } from "../organizations/api";
import { useCreateContact, useUpdateContact, type Contact, type ContactRow } from "./api";

type Values = {
  name: string;
  email: string;
  phone: string;
  job_title: string;
  organization_id: number | null;
  status: ContactStatus;
};
const FIELDS = ["name", "email", "phone", "job_title", "organization_id", "status"] as const;

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  contact?: ContactRow;
  /** For a new contact: the organization to start with. */
  organizationId?: number | null;
  onSaved?: (contact: Contact, created: boolean) => void;
};

export function ContactFormDialog({ open, onOpenChange, contact, organizationId, onSaved }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={contact ? `Edit ${contact.name}` : "New contact"}>
      <ContactForm
        contact={contact}
        organizationId={organizationId}
        onCancel={() => onOpenChange(false)}
        onSaved={(saved, created) => {
          onOpenChange(false);
          onSaved?.(saved, created);
        }}
      />
    </Dialog>
  );
}

function startValues(contact?: ContactRow, organizationId: number | null = null): Values {
  return {
    name: contact?.name ?? "",
    email: contact?.email ?? "",
    phone: contact?.phone ?? "",
    job_title: contact?.job_title ?? "",
    organization_id: contact ? contact.organization_id : organizationId,
    status: contact?.status ?? "lead",
  };
}

function saveBody(values: Values) {
  return {
    name: values.name.trim(),
    email: orNull(values.email),
    phone: orNull(values.phone),
    job_title: orNull(values.job_title),
    organization_id: values.organization_id,
    status: values.status,
  };
}

function ContactForm({
  contact,
  organizationId,
  onCancel,
  onSaved,
}: Omit<Props, "open" | "onOpenChange"> & { onCancel: () => void }) {
  const create = useCreateContact();
  const update = useUpdateContact(contact?.id ?? 0);
  const organizations = useOrganizations();
  const [formError, setFormError] = useState<string | null>(null);
  const orgOptions = useMemo(
    () => (organizations.data ?? []).map((o) => ({ id: o.id, label: o.name })),
    [organizations.data],
  );

  const { register, control, handleSubmit, setError, formState } = useForm<Values>({
    defaultValues: startValues(contact, organizationId),
  });
  // Read during render: formState is a proxy that only tracks what render reads.
  const { errors, isSubmitting, dirtyFields } = formState;

  const submit = handleSubmit(async (values) => {
    setFormError(null);
    const body = saveBody(values);
    try {
      const saved = contact ? await update.mutateAsync(changedOnly(body, dirtyFields)) : await create.mutateAsync(body);
      onSaved?.(saved, !contact);
    } catch (error) {
      setFormError(showServerErrors(error, setError, FIELDS));
    }
  });

  return (
    <form onSubmit={submit} noValidate>
      <FormError message={formError} />
      <Field label="Name" required error={errors.name?.message}>
        {(p) => (
          <input className={inputClass} autoComplete="off" {...p} {...register("name", { validate: check.name })} />
        )}
      </Field>
      <div className={fieldRowClass}>
        <Field label="Email" error={errors.email?.message}>
          {(p) => (
            <input
              className={inputClass}
              type="email"
              autoComplete="off"
              {...p}
              {...register("email", { validate: check.email })}
            />
          )}
        </Field>
        <Field label="Phone" error={errors.phone?.message}>
          {(p) => (
            <input
              className={inputClass}
              type="tel"
              autoComplete="off"
              {...p}
              {...register("phone", { validate: check.text(200) })}
            />
          )}
        </Field>
      </div>
      <Field label="Job title" error={errors.job_title?.message}>
        {(p) => (
          <input
            className={inputClass}
            autoComplete="off"
            {...p}
            {...register("job_title", { validate: check.text(200) })}
          />
        )}
      </Field>
      <div className={fieldRowClass}>
        <Field label="Organization" error={errors.organization_id?.message}>
          {(p, labelId) => (
            <Controller
              control={control}
              name="organization_id"
              render={({ field }) => (
                <Combobox
                  control={p}
                  labelId={labelId}
                  noun="organizations"
                  options={orgOptions}
                  value={field.value}
                  onChange={field.onChange}
                  inputRef={field.ref}
                />
              )}
            />
          )}
        </Field>
        <Field label="Status" error={errors.status?.message}>
          {(p) => (
            <select className={inputClass} {...p} {...register("status")}>
              {STATUSES.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.name}
                </option>
              ))}
            </select>
          )}
        </Field>
      </div>
      <DialogActions>
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button variant="primary" type="submit" disabled={isSubmitting}>
          Save
        </Button>
      </DialogActions>
    </form>
  );
}
