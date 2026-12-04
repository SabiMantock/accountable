import { useState } from "react";
import { useForm } from "react-hook-form";
import { errorMessage, SIGN_IN_ENDED_MESSAGE } from "../../lib/api";
import { signInLocally, signInWithPassword, WRONG_PASSWORD, type SignInConfig } from "../../lib/session";
import { usePageTitle } from "../../lib/usePageTitle";
import { Button } from "../../ui/Button";
import { Field, inputClass } from "../../ui/Field";
import { FormError } from "../../ui/FormError";
import { Wordmark } from "../../ui/Wordmark";
import styles from "./AuthPanel.module.css";

type Props = { config: SignInConfig; ended: boolean };

/** Shown in place of any page while nobody is signed in (AUTH-1, AUTH-7). */
export function SignInScreen({ config, ended }: Props) {
  usePageTitle("Sign in");
  const local = config.signIn === "local";
  const startError = ended ? SIGN_IN_ENDED_MESSAGE : null;
  return (
    <main className={styles.screen}>
      <section className={styles.panel} aria-labelledby="sign-in-title">
        <div className={styles.brand}>
          <Wordmark />
          <p className={styles.tagline}>Your team's customers and deals, in one place</p>
        </div>
        <h1 id="sign-in-title" className={styles.heading}>
          Sign in
        </h1>
        {local ? <LocalSignIn startError={startError} /> : <PasswordSignIn startError={startError} />}
      </section>
      {local ? null : (
        <p className={styles.under}>No account? Ask whoever runs Accountable for your team to add you.</p>
      )}
    </main>
  );
}

function LocalSignIn({ startError }: { startError: string | null }) {
  return (
    <div className={styles.form}>
      <FormError message={startError} />
      <p>This copy of Accountable runs on this computer, with its own data and no password.</p>
      <Button variant="primary" className={styles.submit} onClick={signInLocally}>
        Sign in as local user
      </Button>
    </div>
  );
}

type Values = { email: string; password: string };

function PasswordSignIn({ startError }: { startError: string | null }) {
  const [formError, setFormError] = useState(startError);
  const { register, handleSubmit, resetField, setFocus, formState } = useForm<Values>({
    defaultValues: { email: "", password: "" },
  });
  const { errors, isSubmitting } = formState;

  const submit = handleSubmit(async ({ email, password }) => {
    setFormError(null);
    try {
      await signInWithPassword(email.trim(), password);
    } catch (error) {
      const message = errorMessage(error);
      setFormError(message);
      if (message === WRONG_PASSWORD) {
        resetField("password");
        setFocus("password");
      }
    }
  });

  return (
    <form className={styles.form} onSubmit={submit} noValidate>
      <FormError message={formError} />
      <Field label="Email" error={errors.email?.message}>
        {(p) => (
          <input
            className={inputClass}
            type="email"
            autoComplete="username"
            {...p}
            {...register("email", { validate: (text) => Boolean(text.trim()) || "Enter your email" })}
          />
        )}
      </Field>
      <Field label="Password" error={errors.password?.message}>
        {(p) => (
          <input
            className={inputClass}
            type="password"
            autoComplete="current-password"
            {...p}
            {...register("password", { validate: (text) => Boolean(text) || "Enter your password" })}
          />
        )}
      </Field>
      <Button variant="primary" type="submit" className={styles.submit} disabled={isSubmitting}>
        {isSubmitting ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
}
