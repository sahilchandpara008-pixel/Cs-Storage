"use client";

import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui";

// Submit button for a permanent delete. Must sit inside the <form action=...>.
// Asks first, then disables itself while the server works: deleting a channel
// removes its videos from Bunny and can take several seconds, and a second
// click used to send a second request for something already gone.
export function DeleteButton({
  label,
  pendingLabel,
  confirmText,
  name,
  value,
  compact = false,
}: {
  label: string;
  pendingLabel: string;
  confirmText: string;
  name?: string;
  value?: string;
  // compact: a small trash-can button from md up (the word stays on phones
  // and for screen readers), for crowded table rows.
  compact?: boolean;
}) {
  const { pending } = useFormStatus();
  return (
    <Button
      variant="danger"
      type="submit"
      name={name}
      value={value}
      disabled={pending}
      title={compact ? label : undefined}
      className={compact ? "md:px-2.5" : ""}
      onClick={(e) => {
        if (!pending && !window.confirm(confirmText)) e.preventDefault();
      }}
    >
      {compact && (
        <svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="hidden md:block">
          <path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v6M14 11v6" />
        </svg>
      )}
      <span className={compact ? "md:sr-only" : undefined}>{pending ? pendingLabel : label}</span>
    </Button>
  );
}
