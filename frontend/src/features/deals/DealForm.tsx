import { useMemo, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { parseMoney, money } from "../../lib/format";
import { changedOnly, check, showServerErrors } from "../../lib/forms";
import { Button } from "../../ui/Button";
import { Combobox } from "../../ui/Combobox";
import { DateField } from "../../ui/DateField";
import { Dialog, DialogActions } from "../../ui/Dialog";
import { Field, fieldRowClass, inputClass } from "../../ui/Field";
import { FormError } from "../../ui/FormError";
import { MoneyField } from "../../ui/MoneyField";
import { useContacts } from "../contacts/api";
import { useOrganizations } from "../organizations/api";
import { useCreateDeal, useUpdateDeal, type Deal, type DealRow } from "./api";
import { dealEdit, stageAutofill, STAGES, type StageKey } from "./stages";
import styles from "./DealForm.module.css";

type Values = {
  name: string;
  stage: StageKey;
  value: string;
  probability: string;
  close_date: string | null;
  organization_id: number | null;
  contact_id: number | null;
};
const FIELDS = ["name", "stage", "value", "probability", "close_date", "organization_id", "contact_id"] as const;

export type DealDefaults = { stage?: StageKey; organization_id?: number | null; contact_id?: number | null };

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  deal?: DealRow;
  defaults?: DealDefaults;
  onSaved?: (deal: Deal, created: boolean) => void;
};

export function DealFormDialog({ open, onOpenChange, deal, defaults, onSaved }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={deal ? `Edit ${deal.name}` : "New deal"}>
      <DealForm
        deal={deal}
        defaults={defaults}
        onCancel={() => onOpenChange(false)}
        onSaved={(saved, created) => {
          onOpenChange(false);
          onSaved?.(saved, created);
        }}
      />
    </Dialog>
  );
}

function startValues(deal?: DealRow, defaults: DealDefaults = {}): Values {
  if (deal) {
    return {
      name: deal.name,
      stage: deal.stage,
      value: deal.value.toLocaleString("en-US"),
      probability: String(deal.probability),
      close_date: deal.close_date,
      organization_id: deal.organization_id,
      contact_id: deal.contact_id,
    };
  }
  const stage = defaults.stage ?? "new";
  const fill = stageAutofill(stage);
  return {
    name: "",
    stage,
    value: "",
    probability: String(fill.probability),
    close_date: fill.close_date ?? null,
    organization_id: defaults.organization_id ?? null,
    contact_id: defaults.contact_id ?? null,
  };
}

function saveBody(values: Values) {
  return {
    name: values.name.trim(),
    stage: values.stage,
    value: parseMoney(values.value)!,
    probability: Number(values.probability),
    close_date: values.close_date,
    organization_id: values.organization_id,
    contact_id: values.contact_id,
  };
}

/** Value times probability as typed, or $0 until both can be read. */
function expectedText(valueText: string, probabilityText: string): string {
  const value = parseMoney(valueText);
  if (value === null || check.probability(probabilityText) !== true) return "$0";
  return money((value * Number(probabilityText)) / 100);
}

/** The chosen organization's contacts first, then everyone else. */
function useContactOptions(organizationId: number | null) {
  const contacts = useContacts();
  return useMemo(() => {
    const all = (contacts.data ?? []).map((c) => ({
      id: c.id,
      label: c.name,
      hint: c.organization_name ?? undefined,
      org: c.organization_id,
    }));
    const first = all.filter((c) => organizationId !== null && c.org === organizationId);
    const rest = all.filter((c) => organizationId === null || c.org !== organizationId);
    return [...first, ...rest];
  }, [contacts.data, organizationId]);
}

function DealForm({
  deal,
  defaults,
  onCancel,
  onSaved,
}: Omit<Props, "open" | "onOpenChange"> & { onCancel: () => void }) {
  const create = useCreateDeal();
  const update = useUpdateDeal(deal?.id ?? 0);
  const organizations = useOrganizations();
  const [formError, setFormError] = useState<string | null>(null);

  const { register, control, handleSubmit, setError, setValue, getValues, formState } = useForm<Values>({
    defaultValues: startValues(deal, defaults),
  });
  // Read during render: formState is a proxy that only tracks what render reads.
  const { errors, isSubmitting, dirtyFields } = formState;
  const [valueText, probabilityText, organizationId] = useWatch({
    control,
    name: ["value", "probability", "organization_id"],
  });

  const orgOptions = useMemo(
    () => (organizations.data ?? []).map((o) => ({ id: o.id, label: o.name })),
    [organizations.data],
  );
  const contactOptions = useContactOptions(organizationId);

  const submit = handleSubmit(async (values) => {
    setFormError(null);
    const body = saveBody(values);
    try {
      const saved = deal
        ? await update.mutateAsync(dealEdit(body, changedOnly(body, dirtyFields), deal))
        : await create.mutateAsync(body);
      onSaved?.(saved, !deal);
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
        <Field label="Stage" required error={errors.stage?.message}>
          {(p) => (
            <select
              className={inputClass}
              {...p}
              {...register("stage", {
                // STAGE-3: the new stage's probability, and today for Won or Lost, straight away.
                onChange: (event) => {
                  const fill = stageAutofill(event.target.value as StageKey);
                  setValue("probability", String(fill.probability), { shouldDirty: true, shouldValidate: true });
                  if (fill.close_date) setValue("close_date", fill.close_date, { shouldDirty: true });
                },
              })}
            >
              {STAGES.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.name}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Value" required error={errors.value?.message}>
          {(p) => <MoneyField {...p} {...register("value", { validate: check.value })} />}
        </Field>
      </div>
      <div className={fieldRowClass}>
        <Field label="Probability of close" error={errors.probability?.message}>
          {(p) => (
            <div className={styles.percent}>
              <input
                className={inputClass}
                inputMode="numeric"
                autoComplete="off"
                {...p}
                {...register("probability", { validate: check.probability })}
              />
              <span aria-hidden="true">%</span>
            </div>
          )}
        </Field>
        <Field label="Close date" error={errors.close_date?.message}>
          {(p, labelId) => (
            <Controller
              control={control}
              name="close_date"
              render={({ field }) => (
                <DateField
                  control={p}
                  labelId={labelId}
                  value={field.value}
                  onChange={field.onChange}
                  buttonRef={field.ref}
                  optional
                  placeholder="No close date"
                />
              )}
            />
          )}
        </Field>
      </div>
      <p className={styles.expected}>
        <span>Expected revenue</span>
        <strong className="num" aria-live="polite">
          {expectedText(valueText, probabilityText)}
        </strong>
      </p>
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
        <Field label="Main contact" error={errors.contact_id?.message}>
          {(p, labelId) => (
            <Controller
              control={control}
              name="contact_id"
              render={({ field }) => (
                <Combobox
                  control={p}
                  labelId={labelId}
                  noun="contacts"
                  options={contactOptions}
                  value={field.value}
                  inputRef={field.ref}
                  onChange={(id) => {
                    field.onChange(id);
                    // Picking a contact fills an empty organization with theirs.
                    const picked = contactOptions.find((c) => c.id === id);
                    if (picked?.org && getValues("organization_id") === null) {
                      setValue("organization_id", picked.org, { shouldDirty: true });
                    }
                  }}
                />
              )}
            />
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
