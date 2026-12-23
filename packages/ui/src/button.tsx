import type { ButtonHTMLAttributes } from "react";

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  look?: "primary" | "plain" | "quiet" | "danger";
};

export function Button({ look = "plain", className = "", type, ...rest }: ButtonProps) {
  // A button inside a form must opt in to submitting; the default is a plain button.
  const kind = type === "submit" ? "submit" : "button";
  return <button {...rest} type={kind} className={`sl-btn sl-btn-${look} ${className}`.trim()} />;
}
