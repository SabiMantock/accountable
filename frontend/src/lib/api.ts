// The one way the app talks to the backend. Failures come back as one of
// three kinds the screens know how to show.

export const SERVER_DOWN_MESSAGE =
  "Accountable's server isn't responding. Check that npm run dev is still running, then try again.";

/** The backend can't be reached (UI-6). */
export class ServerDownError extends Error {
  constructor() {
    super(SERVER_DOWN_MESSAGE);
    this.name = "ServerDownError";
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
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ServerDownError();
  }
  if ([502, 503, 504].includes(response.status)) throw new ServerDownError();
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
