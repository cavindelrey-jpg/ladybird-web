import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
  type ReactNode,
} from 'react';
import { AppIcon, type IconName } from '../icons/NavIcons';

/**
 * 1. Arrow Relay — outgoing arrow slides right while incoming arrow relays from left.
 */
export function ArrowRelay({
  children,
  icon = 'arrowForward',
  size = 14,
  className = '',
}: {
  children?: ReactNode;
  icon?: IconName;
  size?: number;
  className?: string;
}) {
  return (
    <span className={`mi-arrow-relay ${className}`}>
      {children}
      <span className="mi-arrow-relay-box" aria-hidden="true">
        <span className="mi-arrow-relay-a">
          <AppIcon name={icon} size={size} />
        </span>
        <span className="mi-arrow-relay-b">
          <AppIcon name={icon} size={size} />
        </span>
      </span>
    </span>
  );
}

/**
 * 2. Letter Roll — staggered vertical cylinder roll on hover/focus.
 */
export function LetterRollText({
  text,
  className = '',
}: {
  text: string;
  className?: string;
}) {
  return (
    <span className={`mi-letter-roll ${className}`} aria-label={text}>
      {Array.from(text).map((ch, idx) => (
        <span
          key={`${idx}-${ch}`}
          aria-hidden="true"
          className="mi-letter-roll-char"
          style={{ '--char-idx': idx } as CSSProperties}
        >
          <span className="mi-letter-roll-top">{ch === ' ' ? '\u00A0' : ch}</span>
          <span className="mi-letter-roll-bot">{ch === ' ' ? '\u00A0' : ch}</span>
        </span>
      ))}
    </span>
  );
}

/**
 * 5. Lift and Tilt — tactile 3D perspective lift + subtle pointer micro-tilt.
 */
export function TiltCard({
  children,
  className = '',
  maxTiltDeg = 3.2,
  as: Tag = 'div',
}: {
  children: ReactNode;
  className?: string;
  maxTiltDeg?: number;
  as?: 'div' | 'section' | 'article';
}) {
  const ref = useRef<HTMLDivElement>(null);

  const handleMove = (e: MouseEvent<HTMLElement>) => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    el.style.setProperty('--tilt-x', `${(-py * maxTiltDeg * 2).toFixed(2)}deg`);
    el.style.setProperty('--tilt-y', `${(px * maxTiltDeg * 2).toFixed(2)}deg`);
  };

  const handleLeave = () => {
    const el = ref.current;
    if (!el) return;
    el.style.setProperty('--tilt-x', '0deg');
    el.style.setProperty('--tilt-y', '0deg');
  };

  return (
    <Tag
      ref={ref}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      className={`mi-lift-tilt mi-tracing-line ${className}`}
    >
      {children}
    </Tag>
  );
}

/**
 * 7. Cursor Sense Hop — directional spring micro-hop reacting to pointer entry angle.
 */
export function CursorSenseTile({
  children,
  className = '',
  intensity = 3,
}: {
  children: ReactNode;
  className?: string;
  intensity?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);

  const handleEnter = (e: MouseEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const dx = e.clientX - (rect.left + rect.width / 2);
    const dy = e.clientY - (rect.top + rect.height / 2);
    const mag = Math.hypot(dx, dy) || 1;
    el.style.setProperty('--hop-x', `${((-dx / mag) * intensity).toFixed(1)}px`);
    el.style.setProperty('--hop-y', `${((-dy / mag) * intensity).toFixed(1)}px`);
  };

  const handleLeave = () => {
    const el = ref.current;
    if (!el) return;
    el.style.setProperty('--hop-x', '0px');
    el.style.setProperty('--hop-y', '0px');
  };

  return (
    <div
      ref={ref}
      onMouseEnter={handleEnter}
      onMouseLeave={handleLeave}
      className={`mi-cursor-hop ${className}`}
    >
      {children}
    </div>
  );
}

/**
 * 8. Selection Hop — segmented control / tab group with an elastic sliding active pill.
 */
export interface SelectionHopOption<T extends string> {
  value: T;
  label: string;
  icon?: IconName;
  badge?: number | string;
}

export function SelectionHopGroup<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  className = '',
}: {
  options: Array<SelectionHopOption<T>>;
  value: T;
  onChange: (next: T) => void;
  ariaLabel: string;
  className?: string;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const btnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [indicator, setIndicator] = useState<{ left: number; width: number }>({
    left: 0,
    width: 0,
  });

  const measure = () => {
    const activeBtn = btnRefs.current[value];
    if (!activeBtn) return;
    setIndicator({
      left: activeBtn.offsetLeft,
      width: activeBtn.offsetWidth,
    });
  };

  useLayoutEffect(() => {
    measure();
  }, [value, options.length]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [value]);

  return (
    <div
      ref={trackRef}
      role="tablist"
      aria-label={ariaLabel}
      className={`mi-selection-hop-track rounded-[9px] border border-[var(--color-border)] bg-[var(--color-surf-2)] p-0.5 ${className}`}
    >
      {indicator.width > 0 && (
        <span
          aria-hidden="true"
          className="mi-selection-hop-pill"
          style={{
            width: `${indicator.width}px`,
            transform: `translateX(${indicator.left}px)`,
          }}
        />
      )}
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            ref={(el) => {
              btnRefs.current[opt.value] = el;
            }}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className={`relative z-10 inline-flex h-8 items-center gap-1.5 rounded-[7px] px-3 text-[12px] font-semibold transition-colors ${
              active
                ? 'text-[var(--color-btn-primary-ink)]'
                : 'text-[var(--color-txt-2)] hover:text-[var(--color-txt)]'
            }`}
          >
            {opt.icon && <AppIcon name={opt.icon} size={13} />}
            <span>{opt.label}</span>
            {opt.badge !== undefined && (
              <span
                className={`rounded-full px-1.5 py-0.2 font-mono-num text-[10px] ${
                  active
                    ? 'bg-white/20 text-current'
                    : 'bg-[var(--color-surf)] text-[var(--color-muted)]'
                }`}
              >
                {opt.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/**
 * 9. Plus-to-Cross — rotates smoothly 45deg between + (closed) and × (open).
 */
export function PlusToCrossIcon({
  open,
  size = 15,
  className = '',
}: {
  open: boolean;
  size?: number;
  className?: string;
}) {
  return (
    <span
      className={`mi-plus-to-cross ${className}`}
      data-open={open ? 'true' : 'false'}
      aria-hidden="true"
    >
      <AppIcon name="plus" size={size} />
    </span>
  );
}
