import { useId, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { changedOnly, check, orNull, showServerErrors } from "../../lib/forms";
import { Button } from "../../ui/Button";
import { Dialog, DialogActions } from "../../ui/Dialog";
import { Field, inputClass } from "../../ui/Field";
import { FormError } from "../../ui/FormError";
import {
  useCreateOrganization,
  useOrganizations,
  useUpdateOrganization,
  type Organization,
  type OrganizationRow,
} from "./api";

type Values = { name: string; website: string; industry: string; notes: string };
const FIELDS = ["name", "website", "industry", "notes"] as const;

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The organization to edit, or none to add a new one. */
  organization?: OrganizationRow;
  onSaved?: (organization: Organization, created: boolean) => void;
};

export function OrganizationFormDialog({ open, onOpenChange, organization, onSaved }: Props) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={organization ? `Edit ${organization.name}` : "New organization"}
    >
      <OrganizationForm
        organization={organization}
        onCancel={() => onOpenChange(false)}
        onSaved={(saved, created) => {
          onOpenChange(false);
          onSaved?.(saved, created);
        }}
      />
    </Dialog>
  );
}

function OrganizationForm({
  organization,
  onCancel,
  onSaved,
}: Omit<Props, "open" | "onOpenChange"> & { onCancel: () => void }) {
  const create = useCreateOrganization();
  const update = useUpdateOrganization(organization?.id ?? 0);
  const all = useOrganizations();
  const [formError, setFormError] = useState<string | null>(null);
  const listId = useId();
  const industries = useMemo(
    () => [...new Set((all.data ?? []).map((o) => o.industry).filter((i): i is string => Boolean(i)))].sort(),
    [all.data],
  );

  const { register, handleSubmit, setError, formState } = useForm<Values>({
    defaultValues: {
      name: organization?.name ?? "",
      website: organization?.website ?? "",
      industry: organization?.industry ?? "",
      notes: organization?.notes ?? "",
    },
  });
  // Read during render: formState is a proxy that only tracks what render reads.
  const { errors, isSubmitting, dirtyFields } = formState;

  const submit = handleSubmit(async (values) => {
    setFormError(null);
    const body = {
      name: values.name.trim(),
      website: orNull(values.website),
      industry: orNull(values.industry),
      notes: orNull(values.notes),
    };
    try {
      const saved = organization
        ? await update.mutateAsync(changedOnly(body, dirtyFields))
        : await create.mutateAsync(body);
      onSaved?.(saved, !organization);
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
      <Field label="Website" error={errors.website?.message}>
        {(p) => (
          <input
            className={inputClass}
            placeholder="northwind.com"
            autoComplete="off"
            {...p}
            {...register("website", { validate: check.website })}
          />
        )}
      </Field>
      <Field label="Industry" error={errors.industry?.message}>
        {(p) => (
          <>
            <input
              className={inputClass}
              list={listId}
              autoComplete="off"
              {...p}
              {...register("industry", { validate: check.text(200) })}
            />
            <datalist id={listId}>
              {industries.map((industry) => (
                <option key={industry} value={industry} />
              ))}
            </datalist>
          </>
        )}
      </Field>
      <Field label="Notes" error={errors.notes?.message}>
        {(p) => (
          <textarea className={inputClass} rows={4} {...p} {...register("notes", { validate: check.text(5000) })} />
        )}
      </Field>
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
