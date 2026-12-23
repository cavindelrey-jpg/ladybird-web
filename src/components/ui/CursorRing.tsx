import { useEffect, useRef } from 'react';

/**
 * 11. Cursor Ring — refined precision pointer ring for desktop fine pointers.
 * Smoothly trails cursor with requestAnimationFrame lerp, highlights over interactive
 * elements, and disables automatically on touch devices or reduced motion.
 */
export function CursorRing() {
  const ringRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const finePointer = window.matchMedia?.('(pointer: fine)')?.matches;
    const reducedMotion = window.matchMedia?.(
      '(prefers-reduced-motion: reduce)',
    )?.matches;
    if (!finePointer || reducedMotion) return;

    const el = ringRef.current;
    if (!el) return;

    let targetX = -100;
    let targetY = -100;
    let currentX = -100;
    let currentY = -100;
    let visible = false;
    let rafId = 0;

    const animate = () => {
      currentX += (targetX - currentX) * 0.24;
      currentY += (targetY - currentY) * 0.24;
      el.style.transform = `translate3d(${currentX.toFixed(1)}px, ${currentY.toFixed(1)}px, 0)`;
      if (
        visible &&
        (Math.abs(targetX - currentX) > 0.25 ||
          Math.abs(targetY - currentY) > 0.25)
      ) {
        rafId = window.requestAnimationFrame(animate);
      } else {
        rafId = 0;
      }
    };

    const scheduleFrame = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(animate);
      }
    };

    const isInteractiveTarget = (node: EventTarget | null): boolean => {
      if (!(node instanceof Element)) return false;
      return Boolean(
        node.closest(
          'a, button, input[type="range"], select, [role="button"], [role="tab"], [data-cursor="interactive"]',
        ),
      );
    };

    const onMove = (e: MouseEvent) => {
      targetX = e.clientX;
      targetY = e.clientY;
      if (!visible) {
        visible = true;
        currentX = targetX;
        currentY = targetY;
        el.dataset.visible = 'true';
      }
      el.dataset.interactive = isInteractiveTarget(e.target) ? 'true' : 'false';
      scheduleFrame();
    };

    const onLeave = () => {
      visible = false;
      el.dataset.visible = 'false';
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const onDown = () => {
      el.dataset.pressed = 'true';
    };

    const onUp = () => {
      el.dataset.pressed = 'false';
    };

    window.addEventListener('mousemove', onMove, { passive: true });
    document.addEventListener('mouseleave', onLeave);
    window.addEventListener('mousedown', onDown);
    window.addEventListener('mouseup', onUp);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseleave', onLeave);
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('mouseup', onUp);
    };
  }, []);

  return <div ref={ringRef} className="mi-cursor-ring" aria-hidden="true" />;
}
