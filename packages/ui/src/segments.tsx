import { type ReactNode, useId } from "react";

/** One choice out of a few, all in view. Native radio buttons underneath. */
export function Segments<Value extends string>({
  label,
  hideLabel = false,
  options,
  value,
  onChange,
  disabled = false,
}: {
  label: string;
  hideLabel?: boolean;
  options: readonly { value: Value; label: ReactNode }[];
  value: Value;
  onChange: (value: Value) => void;
  disabled?: boolean;
}) {
  const name = useId();
  return (
    <fieldset className="sl-segments" disabled={disabled}>
      <legend className={hideLabel ? "unseen" : "sl-field-label"}>{label}</legend>
      <div className="sl-segments-row">
        {options.map((option) => (
          <label key={option.value} className="sl-segment">
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={option.value === value}
              onChange={() => onChange(option.value)}
            />
            <span>{option.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
