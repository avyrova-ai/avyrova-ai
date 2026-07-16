export function Skeleton({ rows = 3, className = "" }: { rows?: number; className?: string }) {
  return <div className={`skeleton-wrap ${className}`.trim()} aria-label="Loading" role="status">{Array.from({ length: rows }, (_, index) => <span className="skeleton" key={index} />)}</div>;
}
