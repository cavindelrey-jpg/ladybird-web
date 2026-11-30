import type { ReactNode } from 'react';
import { useIsDesktop } from '../../hooks/useMediaQuery';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}

export function Modal({ open, onClose, title, children }: ModalProps) {
  const isDesktop = useIsDesktop();
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 md:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
        className={`w-full bg-surf shadow-lg transition-transform duration-[280ms] ${
          isDesktop ? 'max-w-md rounded-2xl p-6' : 'rounded-t-2xl p-5'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 id="modal-title" className="font-display text-[18px] font-bold text-txt">
            {title}
          </h2>
          <button
            onClick={onClose}
            aria-label="Close"
            className="rounded-full p-1.5 text-muted outline-none hover:bg-surf-3 focus-visible:ring-2 focus-visible:ring-primary"
          >
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
