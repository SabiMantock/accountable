import { useParams } from "react-router";

/** The :id in the address as a number, or NaN when it isn't one. */
export function useRecordId(): number {
  const { id } = useParams();
  return id && /^\d+$/.test(id) ? Number(id) : Number.NaN;
}
