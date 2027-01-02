"use client";

import type { ComponentProps } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui";

// Submit button for a server-action form. While the server works, every
// submit button in the form is disabled, so a second tap can't run the action
// twice (granting a plan twice used to stack its days). The button that was
// pressed also shows a spinner and "Working…".
export function SubmitButton({
  children,
  pendingLabel = "Working…",
  disabled,
  ...props
}: Omit<ComponentProps<typeof Button>, "type"> & { pendingLabel?: string }) {
  const { pending, data, action } = useFormStatus();
  let pressed = pending;
  if (pending) {
    if (props.name && props.value !== undefined) pressed = data?.get(props.name) === String(props.value);
    else if (props.formAction) pressed = action === props.formAction;
  }
  return (
    <Button type="submit" disabled={disabled || pending} aria-busy={pressed || undefined} {...props}>
      {pressed ? (
        <>
          <span
            aria-hidden="true"
            className="size-3.5 shrink-0 animate-spin rounded-full border-2 border-current border-r-transparent motion-reduce:animate-none"
          />
          {pendingLabel}
        </>
      ) : (
        children
      )}
    </Button>
  );
}
