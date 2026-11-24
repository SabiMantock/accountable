import { format, parseISO } from "date-fns";
import { useId, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { changedOnly, check, showServerErrors } from "../../lib/forms";
import { Button } from "../../ui/Button";
import { DateField } from "../../ui/DateField";
import { DateTimeField } from "../../ui/DateTimeField";
import { errorClass, Field, inputClass } from "../../ui/Field";
import { FormError } from "../../ui/FormError";
import { ACTIVITY_TYPES, useCreateActivity, useUpdateActivity, type Activity, type ActivityType } from "./api";
import styles from "./ActivityForm.module.css";

type Values = {
  type: ActivityType;
  description: string;
  date: string | null;
  time: string;
  follow_up_date: string | null;
};

type Props = {
  /** Where a new activity is logged: the page's contact or deal. */
  target?: { contact_id: number } | { deal_id: number };
  /** The activity being edited in place. */
  activity?: Activity;
  onDone?: () => void;
  onCancel?: () => void;
};

function startValues(activity?: Activity): Values {
  const when = activity ? parseISO(activity.occurred_at) : new Date();
  return {
    type: activity?.type ?? "note",
    description: activity?.description ?? "",
    date: format(when, "yyyy-MM-dd"),
    time: format(when, "HH:mm"),
    follow_up_date: activity?.follow_up_date ?? null,
  };
}

/** Logs an activity (ACT-1), or edits one in place with the same fields (ACT-4). */
export function ActivityForm({ target, activity, onDone, onCancel }: Props) {
  const create = useCreateActivity();
  const update = useUpdateActivity();
  const [formError, setFormError] = useState<string | null>(null);
  const { register, control, handleSubmit, setError, reset, setFocus, formState } = useForm<Values>({
    defaultValues: startValues(activity),
  });
  const { errors, isSubmitting, dirtyFields } = formState;

  const submit = handleSubmit(async (values) => {
    setFormError(null);
    if (!values.date) {
      setError("date", { message: "Choose a date" });
      return;
    }
    const body = {
      type: values.type,
      description: values.description.trim(),
      occurred_at: new Date(`${values.date}T${values.time.trim()}:00`).toISOString(),
      follow_up_date: values.follow_up_date,
    };
    try {
      if (activity) {
        const dirty = { ...dirtyFields, occurred_at: dirtyFields.date || dirtyFields.time };
        await update.mutateAsync({ id: activity.id, ...changedOnly(body, dirty) });
      } else {
        await create.mutateAsync({ ...target, ...body });
        reset(startValues());
        setFocus("description");
      }
      onDone?.();
    } catch (error) {
      // The backend's occurred_at is When's time here.
      const message = showServerErrors(error, setError, ["type", "description", "time", "follow_up_date"], {
        occurred_at: "time",
      });
      setFormError(message);
    }
  });
  const typeErrorId = useId();

  return (
    <form className={styles.form} onSubmit={submit} noValidate aria-label={activity ? "Edit activity" : "Log activity"}>
      <FormError message={formError} />
      {/* A radio group, so an error can mark the choices as a whole as invalid. */}
      <fieldset
        className={styles.types}
        role="radiogroup"
        aria-invalid={errors.type ? true : undefined}
        aria-describedby={errors.type ? typeErrorId : undefined}
      >
        <legend className="sr-only">Type</legend>
        {ACTIVITY_TYPES.map((t) => (
          <label key={t.key} className={styles.type}>
            <input type="radio" value={t.key} {...register("type")} />
            <span>{t.name}</span>
          </label>
        ))}
      </fieldset>
      {errors.type ? (
        <p className={errorClass} id={typeErrorId}>
          {errors.type.message}
        </p>
      ) : null}
      <Field label="Description" required error={errors.description?.message}>
        {(p) => (
          <textarea
            className={inputClass}
            rows={activity ? 3 : 2}
            placeholder="What happened, or what needs doing"
            {...p}
            {...register("description", { validate: check.description })}
          />
        )}
      </Field>
      <div className={styles.row}>
        <Controller
          control={control}
          name="date"
          render={({ field }) => (
            <DateTimeField
              label="When"
              date={field.value}
              onDateChange={field.onChange}
              timeProps={register("time", { validate: check.time })}
              error={errors.time?.message ?? errors.date?.message}
            />
          )}
        />
        <Field label="Follow-up date" error={errors.follow_up_date?.message}>
          {(p, labelId) => (
            <Controller
              control={control}
              name="follow_up_date"
              render={({ field }) => (
                <DateField
                  control={p}
                  labelId={labelId}
                  value={field.value}
                  onChange={field.onChange}
                  buttonRef={field.ref}
                  optional
                  placeholder="No follow-up"
                />
              )}
            />
          )}
        </Field>
      </div>
      <div className={styles.actions}>
        {activity ? (
          <>
            <Button variant="secondary" onClick={onCancel}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" disabled={isSubmitting}>
              Save
            </Button>
          </>
        ) : (
          <Button variant="primary" type="submit" disabled={isSubmitting}>
            Log activity
          </Button>
        )}
      </div>
    </form>
  );
}
