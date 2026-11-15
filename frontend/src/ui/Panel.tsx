import type { HTMLAttributes } from "react";
import styles from "./Panel.module.css";

/** A white, rounded panel with no outline. */
export function Panel({ className, ...rest }: HTMLAttributes<HTMLElement>) {
  return <section className={[styles.panel, className].filter(Boolean).join(" ")} {...rest} />;
}
