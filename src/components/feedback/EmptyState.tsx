interface EmptyStateProps {
  title: string;
  description?: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
}

export function EmptyState({
  title,
  description,
  icon,
  action,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-border bg-surf-2 px-6 py-14 text-center">
      {icon && <div className="text-4xl text-muted">{icon}</div>}
      <p className="font-display text-[15px] font-bold text-txt">{title}</p>
      {description && (
        <p className="max-w-sm font-body text-[13px] text-txt-2">
          {description}
        </p>
      )}
      {action}
    </div>
  );
}
