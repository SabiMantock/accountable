import { useState } from "react";
import { useForm } from "react-hook-form";
import { check, showServerErrors } from "../../lib/forms";
import { usePageTitle } from "../../lib/usePageTitle";
import { Button } from "../../ui/Button";
import { Field, inputClass } from "../../ui/Field";
import { FormError } from "../../ui/FormError";
import { Wordmark } from "../../ui/Wordmark";
import { useSaveName } from "./api";
import styles from "./AuthPanel.module.css";

type Values = { name: string };

/** Asked once, at a person's first sign-in, before any page (USER-1). */
export function NameScreen() {
  usePageTitle("Your name");
  const save = useSaveName();
  const [formError, setFormError] = useState<string | null>(null);
  const { register, handleSubmit, setError, formState } = useForm<Values>({ defaultValues: { name: "" } });
  const { errors, isSubmitting } = formState;

  const submit = handleSubmit(async ({ name }) => {
    setFormError(null);
    try {
      await save.mutateAsync(name.trim());
    } catch (error) {
      setFormError(showServerErrors(error, setError, ["name"]));
    }
  });

  return (
    <main className={styles.screen}>
      <section className={styles.panel} aria-labelledby="name-title">
        <Wordmark />
        <div className={styles.brand}>
          <h1 id="name-title" className={styles.heading}>
            What's your name?
          </h1>
          <p>Your team sees it on the records you add.</p>
        </div>
        <form className={styles.form} onSubmit={submit} noValidate>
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
          <Button variant="primary" type="submit" className={styles.submit} disabled={isSubmitting}>
            Continue
          </Button>
        </form>
      </section>
    </main>
  );
}
