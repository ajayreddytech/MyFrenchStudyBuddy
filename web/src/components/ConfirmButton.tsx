import { useState } from 'react';

// A button that asks once before running its action.
export function ConfirmButton({
  label,
  confirmLabel,
  onConfirm,
  className,
}: {
  label: string;
  confirmLabel: string;
  onConfirm: () => void;
  className: string;
}) {
  const [asking, setAsking] = useState(false);
  if (!asking) return <button className={className} onClick={() => setAsking(true)}>{label}</button>;
  return (
    <span className="confirm">
      <button className="btn danger small" onClick={() => { setAsking(false); onConfirm(); }}>{confirmLabel}</button>
      <button className="btn ghost small" onClick={() => setAsking(false)}>Cancel</button>
    </span>
  );
}
