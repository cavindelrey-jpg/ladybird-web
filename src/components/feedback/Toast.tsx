import {
  createContext,
  useCallback,
  useContext,
  useState,
  type ReactNode,
} from "react";

interface ToastMessage {
  id: number;
  text: string;
  variant: "success" | "error" | "info";
}

interface ToastContextValue {
  show: (text: string, variant?: ToastMessage["variant"]) => void;
}

const ToastContext = createContext<ToastContextValue | undefined>(undefined);

const variantClass: Record<ToastMessage["variant"], string> = {
  success: "bg-green text-white",
  error: "bg-red text-white",
  info: "bg-navy text-white",
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const show = useCallback(
    (text: string, variant: ToastMessage["variant"] = "info") => {
      const id = Date.now();
      setToasts((current) => [...current, { id, text, variant }]);
      setTimeout(
        () => setToasts((current) => current.filter((t) => t.id !== id)),
        4000,
      );
    },
    [],
  );

  return (
    <ToastContext.Provider value={{ show }}>
      {children}
      <div className="fixed inset-x-0 bottom-4 z-50 flex flex-col items-center gap-2 px-4 md:bottom-6">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role="status"
            className={`w-full max-w-sm rounded-xl px-4 py-3 font-body text-[13px] font-medium shadow-md ${variantClass[toast.variant]}`}
          >
            {toast.text}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext);
  if (!context) throw new Error("useToast must be used within a ToastProvider");
  return context;
}
