import {
  createContext,
  useCallback,
  useContext,
  useRef,
  useState,
  type ReactNode,
} from "react";

/** How long a toast stays on screen before auto-dismissing. */
export const TOAST_TTL_MS = 5_000;

interface Toast {
  id: number;
  message: string;
}

interface ToastContextValue {
  /** Shows a transient error toast. */
  showError: (message: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used within a ToastProvider");
  return ctx;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextIdRef = useRef(0);

  const dismiss = useCallback((id: number) => {
    setToasts((current) => current.filter((t) => t.id !== id));
  }, []);

  const showError = useCallback(
    (message: string) => {
      const id = nextIdRef.current++;
      setToasts((current) => [...current, { id, message }]);
      setTimeout(() => dismiss(id), TOAST_TTL_MS);
    },
    [dismiss],
  );

  return (
    <ToastContext.Provider value={{ showError }}>
      {children}
      {toasts.length > 0 && (
        <div className="toasts" role="alert" aria-live="assertive">
          {toasts.map((toast) => (
            <div key={toast.id} className="toast toast--error">
              <span className="toast__message">{toast.message}</span>
              <button
                className="toast__dismiss"
                aria-label="Dismiss"
                onClick={() => dismiss(toast.id)}
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}
    </ToastContext.Provider>
  );
}
