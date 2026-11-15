import { Check } from "lucide-react";
import { Checkbox as Radix } from "radix-ui";
import styles from "./Checkbox.module.css";

type Props = {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  disabled?: boolean;
  tone?: "default" | "onAlert";
};

export function Checkbox({ checked, onChange, label, disabled, tone = "default" }: Props) {
  return (
    <Radix.Root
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
