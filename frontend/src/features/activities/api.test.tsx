// @vitest-environment jsdom
import { QueryClientProvider } from "@tanstack/react-query";
import { renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { expect, it } from "vitest";
import { FieldErrorsError, NotFoundError } from "../../lib/api";
import { queryClient } from "../../lib/queryClient";
import { activity } from "../../test/data";
import { serve, status } from "../../test/server";
import { useCreateActivity, useDeleteActivity, useUpdateActivity } from "./api";

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
);

it("creates, changes and deletes an activity, with the id only in the address", async () => {
  const server = serve({
    "POST /activities": activity({ id: 4 }),
    "PATCH /activities/4": activity({ id: 4, done: true }),
    "DELETE /activities/4": undefined,
  });
  const create = renderHook(() => useCreateActivity(), { wrapper }).result.current;
  const update = renderHook(() => useUpdateActivity(), { wrapper }).result.current;
  const remove = renderHook(() => useDeleteActivity(), { wrapper }).result.current;

  expect(await create.mutateAsync({ deal_id: 2, type: "note", description: "Hello" })).toMatchObject({ id: 4 });
  expect(await update.mutateAsync({ id: 4, done: true })).toMatchObject({ done: true });
  await remove.mutateAsync(4);
  expect(server.calls).toEqual([
    { method: "POST", path: "/activities", body: { deal_id: 2, type: "note", description: "Hello" } },
    { method: "PATCH", path: "/activities/4", body: { done: true } },
    { method: "DELETE", path: "/activities/4", body: undefined },
  ]);
});

it("passes on what the server refused", async () => {
  serve({
    "POST /activities": status(422, { errors: { description: "Enter a description" } }),
    "PATCH /activities/4": status(404),
  });
  const create = renderHook(() => useCreateActivity(), { wrapper }).result.current;
  const update = renderHook(() => useUpdateActivity(), { wrapper }).result.current;
  const refused = await create.mutateAsync({ description: "" }).catch((e: unknown) => e);
  expect(refused).toBeInstanceOf(FieldErrorsError);
  expect(refused).toHaveProperty("errors", { description: "Enter a description" });
  await expect(update.mutateAsync({ id: 4, done: true })).rejects.toBeInstanceOf(NotFoundError);
});
