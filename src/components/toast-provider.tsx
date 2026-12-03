"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { X } from "lucide-react";

type Tone = "error" | "success" | "warning";
type Toast = { id: number; message: string; tone: Tone };
type Feedback = { notify: (message: string, tone?: Tone) => void; dismiss: () => void };
const ToastContext = createContext<Feedback | null>(null);

export function useToast() {
  const feedback = useContext(ToastContext);
  if (!feedback) throw new Error("ToastProvider is required.");
  return feedback;
}

export default function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null);
  const sequence = useRef(0);
  const notify = useCallback((message: string, tone: Tone = "error") => {
    setToast({ id: ++sequence.current, message, tone });
  }, []);
  const dismiss = useCallback(() => setToast(null), []);
  const feedback = useMemo(() => ({ notify, dismiss }), [notify, dismiss]);

  useEffect(() => {
    if (toast?.tone !== "success") return;
    const timer = setTimeout(dismiss, 6000);
    return () => clearTimeout(timer);
  }, [toast, dismiss]);

  return (
    <ToastContext.Provider value={feedback}>
      {children}
      <div className="feedback-toasts">
        {toast && (
          <div key={toast.id} className={`feedback-toast is-${toast.tone}`} role={toast.tone === "error" ? "alert" : "status"} aria-atomic="true">
            <p>{toast.message}</p>
            <button type="button" onClick={dismiss} aria-label="Dismiss notification"><X size={18} aria-hidden="true" /></button>
          </div>
        )}
      </div>
    </ToastContext.Provider>
  );
}
