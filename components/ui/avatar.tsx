export function Avatar({ name, small = false, className = "" }: { name: string; small?: boolean; className?: string }) {
  const initials = name.trim().split(/\s+/).filter(Boolean).map(part => part[0]).join("").slice(0, 2).toUpperCase() || "A";
  return <span className={`avatar ${small ? "avatar-small" : ""} ${className}`.trim()} aria-label={name} role="img">{initials}</span>;
}
