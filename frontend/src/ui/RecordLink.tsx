import { Link } from "react-router";
import { Missing } from "./DataTable";

/** A link to a linked record, or "No organization" when there isn't one. */
export function RecordLink({ to, name, missing }: { to: string | null; name: string | null; missing: string }) {
  if (!to || !name) return <Missing>{missing}</Missing>;
  return <Link to={to}>{name}</Link>;
}

/** A website as a link that opens in a new tab, shown without its https://. */
export function WebsiteLink({ url }: { url: string }) {
  return (
    <a href={url} target="_blank" rel="noreferrer">
      {url.replace(/^https?:\/\//i, "").replace(/\/$/, "")}
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}
