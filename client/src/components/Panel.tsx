import type { ReactNode } from 'react';

interface PanelProps {
  id: string;
  title: string;
  className?: string;
  status?: ReactNode;
  children: ReactNode;
}

export function Panel({ id, title, className, status, children }: PanelProps) {
  const headingId = `${id}-heading`;
  return (
    <section className={`panel ${className ?? ''}`.trim()} aria-labelledby={headingId}>
      <header className="panel__header">
        <h2 id={headingId} className="panel__title">
          {title}
        </h2>
        {status}
      </header>
      <div className="panel__body">{children}</div>
    </section>
  );
}
