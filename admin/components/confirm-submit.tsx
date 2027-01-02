"use client";

import type { ComponentProps } from "react";
import { SubmitButton } from "@/components/submit-button";

// SubmitButton that asks first. Must sit inside the <form action=...>.
export function ConfirmSubmit({
  confirmText,
  ...props
}: Omit<ComponentProps<typeof SubmitButton>, "onClick"> & { confirmText: string }) {
  return (
    <SubmitButton
      {...props}
      onClick={(e) => {
        if (!window.confirm(confirmText)) e.preventDefault();
      }}
    />
  );
}
