import { useState } from "react";
import { useForm } from "react-hook-form";
import { check, showServerErrors } from "../../lib/forms";
import { Button } from "../../ui/Button";
import { Dialog, DialogActions } from "../../ui/Dialog";
import { Field, inputClass } from "../../ui/Field";
import { FormError } from "../../ui/FormError";
import { useToast } from "../../ui/Toasts";
import { useSaveName } from "../auth/api";

type Props = { open: boolean; onOpenChange: (open: boolean) => void; name: string };
type Values = { name: string };

/** "Change name" from the menu (USER-6). */
export function ChangeNameDialog({ open, onOpenChange, name }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Change your name">
      <ChangeNameForm name={name} onDone={() => onOpenChange(false)} />
    </Dialog>
  );
}

function ChangeNameForm({ name, onDone }: { name: string; onDone: () => void }) {
  const save = useSaveName();
  const toast = useToast();
  const [formError, setFormError] = useState<string | null>(null);
  const { register, handleSubmit, setError, formState } = useForm<Values>({ defaultValues: { name } });
  const { errors, isSubmitting } = formState;

  const submit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      const me = await save.mutateAsync(values.name.trim());
      onDone();
      toast({ message: `Name changed to ${me.name ?? ""}` });
    } catch (error) {
      setFormError(showServerErrors(error, setError, ["name"]));
    }
  });

  return (
    <form onSubmit={submit} noValidate>
      <FormError message={formError} />
      <Field label="Name" required error={errors.name?.message}>
        {(p) => (
          <input
            className={inputClass}
            autoComplete="name"
            {...p}
            {...register("name", { validate: check.personName })}
          />
        )}
      </Field>
      <DialogActions>
        <Button variant="secondary" onClick={onDone}>
          Cancel
        </Button>
        <Button variant="primary" type="submit" disabled={isSubmitting}>
          Save
        </Button>
      </DialogActions>
    </form>
  );
}
