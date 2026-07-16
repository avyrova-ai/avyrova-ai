import type { ReactNode } from "react";

export interface PageHeaderProps {
  title: string;
  description: string;
  eyebrow?: string;
  breadcrumbs?: ReactNode;
  actions?: ReactNode;
  aside?: ReactNode;
  className?: string;
}

export function PageHeader({ title, description, eyebrow, breadcrumbs, actions, aside, className = "" }: PageHeaderProps) {
  return <header className={`page-header ${className}`.trim()}>
    <div className="page-header-copy">
      {breadcrumbs && <nav className="page-breadcrumbs" aria-label="Breadcrumb">{breadcrumbs}</nav>}
      {eyebrow && <span className="page-header-eyebrow">{eyebrow}</span>}
      <h2>{title}</h2>
      <p>{description}</p>
    </div>
    {(aside || actions) && <div className="page-header-aside">{aside}{actions && <div className="page-header-actions">{actions}</div>}</div>}
  </header>;
}
