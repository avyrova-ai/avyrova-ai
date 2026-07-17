export type BadgeTone = "green" | "amber" | "yellow" | "red" | "gray" | "blue";

export function Badge({ children, tone = "green", className = "" }: { children: React.ReactNode; tone?: BadgeTone; className?: string }) {
  return <span className={`badge badge-${tone} ${className}`.trim()}>{children}</span>;
}
