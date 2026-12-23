import { useEffect, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { AppIcon } from '../icons/NavIcons';
import { PlusToCrossIcon } from './MicroInteractions';

// ─── 1. Slide-Over Drawer ───────────────────────────────────────────────────

export function Drawer({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  widthClass = 'max-w-[480px]',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
  widthClass?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="no-print fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`anim-drawer-in flex h-full w-full flex-col border-l border-[var(--color-border)] bg-[var(--color-surf)] shadow-2xl ${widthClass}`}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[var(--color-border)] px-5 py-4">
          <div className="min-w-0">
            <h3 className="truncate text-[15px] font-bold text-[var(--color-txt)]">
              {title}
            </h3>
            {subtitle && (
              <p className="mt-0.5 text-[12px] text-[var(--color-txt-2)]">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf-2)] text-[var(--color-txt)] hover:bg-[var(--color-surf-3)]"
          >
            <PlusToCrossIcon open size={15} />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {children}
        </div>

        {footer && (
          <div className="border-t border-[var(--color-border)] bg-[var(--color-surf-2)]/60 px-5 py-3">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── 2. Bottom Sheet ────────────────────────────────────────────────────────

export function BottomSheet({
  open,
  onClose,
  title,
  subtitle,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="no-print fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="anim-sheet-in flex max-h-[82vh] w-full max-w-[680px] flex-col rounded-t-[20px] border-t border-x border-[var(--color-border)] bg-[var(--color-surf)] shadow-2xl"
      >
        <div className="flex justify-center pt-2.5 pb-1">
          <span className="h-1 w-10 rounded-full bg-[var(--color-border)]" />
        </div>
        <div className="flex items-start justify-between gap-3 border-b border-[var(--color-border)] px-5 py-3">
          <div>
            <h3 className="text-[15px] font-bold text-[var(--color-txt)]">
              {title}
            </h3>
            {subtitle && (
              <p className="mt-0.5 text-[12px] text-[var(--color-txt-2)]">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close bottom sheet"
            className="flex h-8 w-8 items-center justify-center rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf-2)] text-[var(--color-txt)]"
          >
            <PlusToCrossIcon open size={15} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {children}
        </div>
      </div>
    </div>
  );
}

// ─── 3. Refined Modal ───────────────────────────────────────────────────────

export function RefinedModal({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  maxWidthClass = 'max-w-[540px]',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
  maxWidthClass?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`anim-fade-up flex max-h-[88vh] w-full flex-col rounded-[16px] border border-[var(--color-border)] bg-[var(--color-surf)] shadow-2xl ${maxWidthClass}`}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[var(--color-border)] px-5 py-4">
          <div className="min-w-0">
            <h3 className="text-[15px] font-bold text-[var(--color-txt)]">
              {title}
            </h3>
            {subtitle && (
              <p className="mt-0.5 text-[12px] text-[var(--color-txt-2)]">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] border border-[var(--color-border)] bg-[var(--color-surf-2)] text-[var(--color-txt)]"
          >
            <PlusToCrossIcon open size={15} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {children}
        </div>
        {footer && (
          <div className="border-t border-[var(--color-border)] px-5 py-3">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── 4. Interactive Breadcrumbs ─────────────────────────────────────────────

export interface BreadcrumbItem {
  label: string;
  to?: string;
}

export function Breadcrumbs({ items }: { items: BreadcrumbItem[] }) {
  return (
    <nav
      aria-label="Breadcrumb"
      className="flex flex-wrap items-center gap-1 text-[12px] text-[var(--color-muted)]"
    >
      {items.map((item, idx) => {
        const isLast = idx === items.length - 1;
        return (
          <span key={`${item.label}-${idx}`} className="inline-flex items-center gap-1">
            {idx > 0 && (
              <AppIcon
                name="chevronRight"
                size={12}
                className="text-[var(--color-muted)] opacity-60"
              />
            )}
            {item.to && !isLast ? (
              <Link
                to={item.to}
                className="mi-pen-underline font-medium text-[var(--color-txt-2)] no-underline hover:text-[var(--color-primary)]"
              >
                {item.label}
              </Link>
            ) : (
              <span
                className={
                  isLast
                    ? 'font-semibold text-[var(--color-txt)]'
                    : 'font-medium text-[var(--color-txt-2)]'
                }
              >
                {item.label}
              </span>
            )}
          </span>
        );
      })}
    </nav>
  );
}

// ─── 5. Square-Pill Filter Chips ────────────────────────────────────────────

export function FilterChip({
  label,
  active,
  count,
  onClick,
}: {
  label: string;
  active: boolean;
  count?: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-active={active ? 'true' : 'false'}
      className={`mi-square-pill inline-flex h-7 items-center gap-1.5 border px-3 text-[11.5px] font-semibold ${
        active
          ? 'border-transparent bg-[var(--color-btn-primary)] text-[var(--color-btn-primary-ink)]'
          : 'border-[var(--color-border)] bg-[var(--color-surf-2)] text-[var(--color-txt-2)] hover:border-[var(--color-primary)]/40 hover:text-[var(--color-txt)]'
      }`}
    >
      <span>{label}</span>
      {count !== undefined && (
        <span
          className={`font-mono-num text-[10.5px] ${
            active ? 'opacity-85' : 'text-[var(--color-muted)]'
          }`}
        >
          {count}
        </span>
      )}
    </button>
  );
}

// ─── 6. Precision Range Slider ──────────────────────────────────────────────

export function RangeSlider({
  label,
  value,
  min,
  max,
  step = 0.01,
  unit = '',
  helper,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  helper?: string;
  onChange: (next: number) => void;
}) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2 text-[12px]">
        <span className="font-semibold text-[var(--color-txt)]">{label}</span>
        <span className="rounded-[6px] border border-[var(--color-border)] bg-[var(--color-surf-2)] px-2 py-0.5 font-mono-num text-[11.5px] font-bold text-[var(--color-primary)]">
          {value.toFixed(step >= 1 ? 0 : step >= 0.1 ? 1 : 2)}
          {unit}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={label}
        onChange={(e) => onChange(Number(e.target.value))}
        className="cf-range-slider w-full"
      />
      {helper && (
        <div className="text-[10.5px] text-[var(--color-muted)]">{helper}</div>
      )}
    </div>
  );
}

// ─── 7. Structured Activity & Audit Logs ────────────────────────────────────

export interface ActivityLogEntry {
  id: string;
  timestamp: string;
  category: 'workflow' | 'weighting' | 'amendment' | 'sync' | 'info';
  title: string;
  detail: string;
  actor?: string;
}

export function ActivityLogList({
  entries,
  emptyMessage = 'No recorded audit or activity events yet.',
}: {
  entries: ActivityLogEntry[];
  emptyMessage?: string;
}) {
  if (entries.length === 0) {
    return (
      <div className="rounded-[10px] border border-dashed border-[var(--color-border)] bg-[var(--color-surf-2)]/50 p-6 text-center text-[12.5px] text-[var(--color-muted)]">
        {emptyMessage}
      </div>
    );
  }

  const badgeClass = (cat: ActivityLogEntry['category']) => {
    switch (cat) {
      case 'amendment':
        return 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300';
      case 'workflow':
        return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300';
      case 'weighting':
        return 'bg-amber-500/15 text-amber-800 dark:text-amber-300';
      case 'sync':
        return 'bg-blue-500/15 text-blue-700 dark:text-blue-300';
      default:
        return 'bg-[var(--color-surf-3)] text-[var(--color-txt-2)]';
    }
  };

  return (
    <ol className="relative space-y-2.5 border-l border-[var(--color-border)] pl-4">
      {entries.map((entry) => (
        <li
          key={entry.id}
          className="relative rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surf-2)]/60 p-3"
        >
          <span
            aria-hidden="true"
            className="absolute top-4 -left-[21px] h-2.5 w-2.5 rounded-full border-2 border-[var(--color-surf)] bg-[var(--color-primary)]"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${badgeClass(
                entry.category,
              )}`}
            >
              {entry.category}
            </span>
            <span className="font-mono-num text-[10.5px] text-[var(--color-muted)]">
              {entry.timestamp.slice(0, 16).replace('T', ' ')}
            </span>
          </div>
          <div className="mt-1.5 text-[12.5px] font-bold text-[var(--color-txt)]">
            {entry.title}
          </div>
          <p className="mt-0.5 text-[11.5px] leading-relaxed text-[var(--color-txt-2)]">
            {entry.detail}
          </p>
          {entry.actor && (
            <div className="mt-1 text-[10.5px] text-[var(--color-muted)]">
              Recorded by <strong>{entry.actor}</strong>
            </div>
          )}
        </li>
      ))}
    </ol>
  );
}
