import { Icon } from "@slayply/ui";
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

const SHOWN_MS = 3500;
type Say = (words: string) => void;
type Toasts = { say: Say; clear: () => void };
const nothing = () => undefined;
const ToastContext = createContext<Toasts>({ say: nothing, clear: nothing });

/** Says that something worked, wherever the person has gone since. Problems stay in the page. */
export const useToast = (): Say => useContext(ToastContext).say;

/** For moving to another tab, where the last thing done no longer matters. */
export const useClearToast = (): (() => void) => useContext(ToastContext).clear;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ words: string; id: number } | null>(null);
  const count = useRef(0);
  const toasts = useMemo<Toasts>(
    () => ({
      say(words) {
        count.current += 1;
        setToast({ words, id: count.current });
      },
      clear: () => setToast(null),
    }),
    [],
  );
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), SHOWN_MS);
    return () => clearTimeout(timer);
  }, [toast]);
  return (
    <ToastContext.Provider value={toasts}>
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
