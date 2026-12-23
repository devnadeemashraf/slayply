import {
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
  useId,
} from "react";

type Labels = { label: ReactNode; hint?: ReactNode; error?: string | null | undefined };

function Field({
  label,
  hint,
  error,
  children,
}: Labels & {
  children: (control: {
    id: string;
    className: string;
    "aria-describedby": string | undefined;
    "aria-invalid": true | undefined;
  }) => ReactNode;
}) {
  const id = useId();
  const described = [hint ? `${id}-hint` : "", error ? `${id}-error` : ""].filter(Boolean);
  return (
    <div className="sl-field">
      <label className="sl-field-label" htmlFor={id}>
        {label}
      </label>
      {hint && (
        <p className="sl-field-hint" id={`${id}-hint`}>
          {hint}
        </p>
      )}
      {children({
        id,
        className: "sl-control",
        "aria-describedby": described.join(" ") || undefined,
        "aria-invalid": error ? true : undefined,
      })}
      {error && (
        <p className="sl-field-error" id={`${id}-error`} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

export function TextField({
  label,
  hint,
  error,
  ...rest
}: Labels & Omit<InputHTMLAttributes<HTMLInputElement>, "id" | "className">) {
  return (
    <Field label={label} hint={hint} error={error}>
      {(control) => <input {...rest} {...control} />}
    </Field>
  );
}

export function TextArea({
  label,
  hint,
  error,
  ...rest
}: Labels & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "id" | "className">) {
  return (
    <Field label={label} hint={hint} error={error}>
      {(control) => <textarea {...rest} {...control} />}
    </Field>
  );
}

export function SelectField({
  label,
  hint,
  error,
  ...rest
}: Labels & Omit<SelectHTMLAttributes<HTMLSelectElement>, "id" | "className">) {
  return (
    <Field label={label} hint={hint} error={error}>
      {(control) => <select {...rest} {...control} />}
    </Field>
  );
}

/** A checkbox or radio with its words beside it. */
export function Check({
  children,
  type = "checkbox",
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, "className"> & { type?: "checkbox" | "radio" }) {
  return (
    <label className="sl-check">
      <input {...rest} type={type} />
      <span>{children}</span>
    </label>
  );
}
