"use client";

import { Clock3 } from "lucide-react";
import { Input, type InputProps } from "./input";

export function TimeInput(props: Omit<InputProps, "type">) {
  const openPicker = (element: HTMLInputElement) => {
    element.focus();
    try {
      element.showPicker();
    } catch {
      /* Manual entry remains available. */
    }
  };
  return (
    <span
      className="time-input-control"
      onClick={(event) => {
        const input = event.currentTarget.querySelector("input");
        if (input) openPicker(input);
      }}
    >
      <Input
        {...props}
        type="time"
        onClick={(event) => {
          props.onClick?.(event);
          openPicker(event.currentTarget);
        }}
      />
      <Clock3 size={16} aria-hidden="true" />
    </span>
  );
}
