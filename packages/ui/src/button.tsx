import type { ButtonHTMLAttributes } from "react";
import { Icon, type IconName } from "./icon.js";
import { Spinner } from "./progress.js";

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  look?: "primary" | "plain" | "quiet" | "danger";
  icon?: IconName;
  /** It has been pressed and is still working. Keeps its focus, and ignores further presses. */
  busy?: boolean;
};

export function Button({
  look = "plain",
  className = "",
  type,
  icon,
  busy = false,
  onClick,
  children,
  ...rest
}: ButtonProps) {
  // A button inside a form must opt in to submitting; the default is a plain button.
  const kind = type === "submit" ? "submit" : "button";
  return (
    <button
      {...rest}
      type={kind}
      className={`sl-btn sl-btn-${look} ${className}`.trim()}
      aria-busy={busy || undefined}
      aria-disabled={busy || undefined}
      onClick={(event) => {
        if (busy) event.preventDefault();
        else onClick?.(event);
      }}
    >
      {busy ? <Spinner /> : icon && <Icon name={icon} />}
      {children}
    </button>
  );
}

/** A button that is only an icon. `label` is its name, and shows on hover. */
export function IconButton({
  icon,
  label,
  className = "",
  ...rest
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children" | "type"> & {
  icon: IconName;
  label: string;
}) {
  return (
    <button
      {...rest}
      type="button"
      className={`sl-icon-btn ${className}`.trim()}
      aria-label={label}
      title={label}
    >
      <Icon name={icon} />
    </button>
  );
}
