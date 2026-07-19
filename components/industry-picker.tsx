"use client";
import { useId, useMemo, useState } from "react";
import { Input } from "@/components/ui";
import { INDUSTRIES, industryLabel } from "@/lib/catalog/industries";

export function IndustryPicker({
  value,
  customValue = "",
  onChange,
  required = true,
}: {
  value: string;
  customValue?: string;
  onChange: (value: string, custom: string) => void;
  required?: boolean;
}) {
  const listId = useId();
  const [query, setQuery] = useState(industryLabel(value, customValue));
  const labels = useMemo(
    () =>
      new Map(
        INDUSTRIES.map((option) => [option.label.toLowerCase(), option.value]),
      ),
    [],
  );
  return (
    <div className="industry-picker">
      <Input
        list={listId}
        value={query}
        required={required}
        autoComplete="off"
        placeholder="Search industries…"
        onChange={(event) => {
          const next = event.target.value;
          setQuery(next);
          const match = labels.get(next.trim().toLowerCase());
          if (match) onChange(match, match === "other" ? customValue : "");
        }}
        onBlur={() => {
          if (!labels.has(query.trim().toLowerCase()))
            setQuery(industryLabel(value, customValue));
        }}
      />
      <datalist id={listId}>
        {INDUSTRIES.map((option) => (
          <option key={option.value} value={option.label}>
            {option.group}
          </option>
        ))}
      </datalist>
      {value === "other" && (
        <Input
          value={customValue}
          required
          placeholder="Enter your industry"
          aria-label="Custom industry"
          onChange={(event) => onChange("other", event.target.value)}
        />
      )}
    </div>
  );
}
