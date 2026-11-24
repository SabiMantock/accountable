import { Check } from "lucide-react";
import { Checkbox as Radix } from "radix-ui";
import styles from "./Checkbox.module.css";

type Props = {
  /** For a label elsewhere that names it with htmlFor. */
  id?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  disabled?: boolean;
  tone?: "default" | "onAlert";
};

export function Checkbox({ id, checked, onChange, label, disabled, tone = "default" }: Props) {
  return (
    <Radix.Root
      id={id}
      className={[styles.box, tone === "onAlert" ? styles.onAlert : ""].join(" ")}
      checked={checked}
      onCheckedChange={(value) => onChange(value === true)}
      aria-label={label}
      disabled={disabled}
    >
      <Radix.Indicator className={styles.indicator}>
        <Check aria-hidden="true" />
      </Radix.Indicator>
    </Radix.Root>
  );
}
