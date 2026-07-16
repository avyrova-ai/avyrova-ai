export function Table({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`table-container ${className}`.trim()}><table>{children}</table></div>;
}
export function TableHead({ children }: { children: React.ReactNode }) { return <thead>{children}</thead>; }
export function TableBody({ children }: { children: React.ReactNode }) { return <tbody>{children}</tbody>; }
export function TableRow({ children, className = "" }: { children: React.ReactNode; className?: string }) { return <tr className={className}>{children}</tr>; }
export function TableHeader({ children, scope = "col" }: { children: React.ReactNode; scope?: "col" | "row" }) { return <th scope={scope}>{children}</th>; }
export function TableCell({ children, className = "" }: { children: React.ReactNode; className?: string }) { return <td className={className}>{children}</td>; }
