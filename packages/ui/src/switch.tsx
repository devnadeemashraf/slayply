export function Switch({
  checked,
  onChange,
  children,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  children: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      className="sl-switch"
      onClick={() => onChange(!checked)}
    >
      {children}
      <span className="sl-switch-track" aria-hidden="true">
        <span className="sl-switch-thumb" />
      </span>
    </button>
  );
}
