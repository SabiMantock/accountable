// The one way the app talks to the backend. It sends the sign-in token with every
// request, and failures come back as one of a few kinds the screens know how to show.
import { currentToken, isLocalMode, signInEnded } from "./session";

export const SERVER_DOWN_MESSAGE =
  "Accountable's server isn't responding. Check that npm run dev is still running, then try again.";
export const BUILT_SERVER_DOWN_MESSAGE =
  "Accountable's server isn't responding. Check your internet connection, then try again.";
export const SIGN_IN_ENDED_MESSAGE = "Your sign-in has ended. Sign in again.";

/** The backend can't be reached (UI-6). The wording depends on where it runs. */
export class ServerDownError extends Error {
  constructor() {
    super(isLocalMode() ? SERVER_DOWN_MESSAGE : BUILT_SERVER_DOWN_MESSAGE);
    this.name = "ServerDownError";
  }
}

/** The API refused the sign-in, so the sign-in screen is showing again (AUTH-5). */
export class SignInEndedError extends Error {
  constructor() {
    super(SIGN_IN_ENDED_MESSAGE);
    this.name = "SignInEndedError";
  }
}

/** The record doesn't exist (UI-7). */
export class NotFoundError extends Error {
  constructor(message = "Not found") {
    super(message);
    this.name = "NotFoundError";
  }
}

/** The backend refused the fields, with a message for each one. */
export class FieldErrorsError extends Error {
  constructor(public readonly errors: Record<string, string>) {
    super("Check the fields marked in the form");
    this.name = "FieldErrorsError";
  }
}

export class ApiError extends Error {
  constructor(public readonly status: number) {
    super(`Something went wrong on the server (${status}). Try again.`);
    this.name = "ApiError";
  }
}

type Method = "GET" | "POST" | "PATCH" | "DELETE";

export async function api<T>(path: string, method: Method = "GET", body?: unknown): Promise<T> {
  const token = await currentToken();
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ServerDownError();
  }
  if ([502, 503, 504].includes(response.status)) throw new ServerDownError();
  if (response.status === 401) {
    await signInEnded();
    throw new SignInEndedError();
  }
  if (response.status === 404) throw new NotFoundError();
  if (response.status === 422) {
    const data = (await response.json().catch(() => ({}))) as { errors?: Record<string, string> };
    throw new FieldErrorsError(data.errors ?? {});
  }
  if (!response.ok) throw new ApiError(response.status);
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

/** A plain sentence for any error, for toasts and form messages. */
export function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return "Something went wrong. Try again.";
}
