import type { ReactNode } from "react";
import { useIsDesktop } from "../../hooks/useMediaQuery";
import { AppIcon } from "../icons/NavIcons";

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
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 md:items-center"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
        className={`w-full border border-border bg-surf shadow-lg transition-transform duration-200 ${
          isDesktop ? "max-w-md rounded-[16px] p-6" : "rounded-t-[16px] p-5"
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 id="modal-title" className="text-[18px] font-medium text-txt">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-8 w-8 items-center justify-center rounded-[8px] text-muted transition-colors hover:bg-surf-2 hover:text-txt"
          >
            <AppIcon name="x" size={16} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
