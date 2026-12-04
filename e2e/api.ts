// Helpers that set up and read records through the API, for tests that need
// particular data. Names used here are never used by the sample data.
import type { APIRequestContext } from "@playwright/test";
import { expect } from "@playwright/test";
import { API_URL } from "../playwright.config";

async function call<T>(
  request: APIRequestContext,
  method: "GET" | "POST" | "PATCH" | "DELETE",
  path: string,
  data?: unknown,
): Promise<T> {
  const response = await request.fetch(`${API_URL}/api${path}`, { method, data });
  expect(response.ok(), `${method} ${path}: ${await response.text()}`).toBe(true);
  return response.status() === 204 ? (undefined as T) : ((await response.json()) as T);
}

export type Row = Record<string, any> & { id: number; name: string };

export const get = <T = any>(request: APIRequestContext, path: string) => call<T>(request, "GET", path);
export const post = <T = any>(request: APIRequestContext, path: string, data: unknown) =>
  call<T>(request, "POST", path, data);
export const patch = <T = any>(request: APIRequestContext, path: string, data: unknown) =>
  call<T>(request, "PATCH", path, data);
export const remove = (request: APIRequestContext, path: string) => call<void>(request, "DELETE", path);

export const createOrganization = (request: APIRequestContext, data: Record<string, unknown>) =>
  post<Row>(request, "/organizations", data);
export const createContact = (request: APIRequestContext, data: Record<string, unknown>) =>
  post<Row>(request, "/contacts", data);
export const createDeal = (request: APIRequestContext, data: Record<string, unknown>) =>
  post<Row>(request, "/deals", { value: 1000, ...data });
export const createActivity = (request: APIRequestContext, data: Record<string, unknown>) =>
  post<Row>(request, "/activities", data);

export async function findByName(
  request: APIRequestContext,
  kind: "organizations" | "contacts" | "deals",
  name: string,
): Promise<Row> {
  const rows = await get<Row[]>(request, `/${kind}`);
  const row = rows.find((r) => r.name === name);
  expect(row, `${kind} named ${name}`).toBeTruthy();
  return row!;
}
