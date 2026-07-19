"use client";
import { forwardRef, useRef, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Input, type InputProps } from "./input";

export const PasswordInput = forwardRef<
  HTMLInputElement,
  Omit<InputProps, "type">
>(function PasswordInput(props, forwardedRef) {
  const localRef = useRef<HTMLInputElement | null>(null);
  const [visible, setVisible] = useState(false);
  const assignRef = (node: HTMLInputElement | null) => {
    localRef.current = node;
    if (typeof forwardedRef === "function") forwardedRef(node);
    else if (forwardedRef) forwardedRef.current = node;
  };
  const toggle = () => {
    const input = localRef.current,
      start = input?.selectionStart ?? null,
      end = input?.selectionEnd ?? null;
    setVisible((value) => !value);
    requestAnimationFrame(() => {
      input?.focus({ preventScroll: true });
      if (start !== null && end !== null) input?.setSelectionRange(start, end);
    });
  };
  return (
    <span className="password-control">
      <Input {...props} ref={assignRef} type={visible ? "text" : "password"} />
      <button
        type="button"
        onClick={toggle}
        aria-label={visible ? "Hide password" : "Show password"}
        aria-pressed={visible}
      >
        {visible ? <EyeOff size={17} /> : <Eye size={17} />}
      </button>
    </span>
  );
});
