import { Icon } from "@slayply/ui";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";

const SHOWN_MS = 3500;
type Say = (words: string) => void;
const ToastContext = createContext<Say>(() => undefined);

/** Says that something worked, wherever the person has gone since. Problems stay in the page. */
export const useToast = (): Say => useContext(ToastContext);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ words: string; id: number } | null>(null);
  const count = useRef(0);
  const say = useCallback<Say>((words) => {
    count.current += 1;
    setToast({ words, id: count.current });
  }, []);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), SHOWN_MS);
    return () => clearTimeout(timer);
  }, [toast]);
  return (
    <ToastContext.Provider value={say}>
      {children}
      {/* Always in the page, because screen readers only announce changes to a region they know. */}
      <div className="toasts" role="status">
        {toast && (
          <p key={toast.id} className="toast">
            <Icon name="check" />
            {toast.words}
          </p>
        )}
      </div>
    </ToastContext.Provider>
  );
}
