import type { ButtonHTMLAttributes, ReactNode, Ref } from "react";
import styles from "./Button.module.css";
import { WithTooltip } from "./Tooltip";

type Variant = "primary" | "secondary" | "danger" | "ghost";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  icon?: ReactNode;
  ref?: Ref<HTMLButtonElement>;
};

export function Button({ variant = "secondary", icon, children, className, type = "button", ...rest }: ButtonProps) {
  return (
    <button type={type} className={[styles.button, styles[variant], className].filter(Boolean).join(" ")} {...rest}>
      {icon}
      {children}
    </button>
  );
}

type IconButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> & {
  /** The button's name, which includes its record: "Edit Northwind Traders" (A11Y-6). */
  label: string;
  icon: ReactNode;
  tone?: "default" | "danger";
  size?: "md" | "sm";
  ref?: Ref<HTMLButtonElement>;
};

/** A 32-pixel square button with only an icon, a name and a tooltip. */
export function IconButton({
  label,
  icon,
  tone = "default",
  size = "md",
  className,
  type = "button",
  ...rest
}: IconButtonProps) {
  return (
    <WithTooltip text={label}>
      <button
        type={type}
        aria-label={label}
        className={[styles.iconButton, styles[`tone-${tone}`], styles[`size-${size}`], className]
          .filter(Boolean)
          .join(" ")}
        {...rest}
      >
        {icon}
      </button>
    </WithTooltip>
  );
}
