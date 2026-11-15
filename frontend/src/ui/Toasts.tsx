import { X } from "lucide-react";
import { Toast } from "radix-ui";
import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { Link } from "react-router";
import styles from "./Toasts.module.css";

type ToastMessage = {
  id: number;
  message: string;
  link?: { to: string; label: string; name: string };
  tone?: "info" | "error";
};

type ShowToast = (toast: Omit<ToastMessage, "id">) => void;

const ToastContext = createContext<ShowToast>(() => {});

/** Messages at the bottom right, announced to screen readers (Radix Toast). */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const show = useCallback<ShowToast>((toast) => {
    setToasts((list) => [...list, { ...toast, id: Date.now() + Math.random() }]);
  }, []);
  const remove = (id: number) => setToasts((list) => list.filter((t) => t.id !== id));

  return (
    <ToastContext.Provider value={show}>
      <Toast.Provider duration={8000} label="Messages">
        {children}
        {toasts.map((t) => (
          <Toast.Root
            key={t.id}
            className={[styles.toast, t.tone === "error" ? styles.error : ""].join(" ")}
            type={t.tone === "error" ? "foreground" : "background"}
            onOpenChange={(open) => !open && remove(t.id)}
          >
            <Toast.Title className={styles.title}>{t.message}</Toast.Title>
            {t.link ? (
              <Toast.Action asChild altText={`${t.link.label} ${t.link.name}`}>
                <Link className={styles.link} to={t.link.to} aria-label={`${t.link.label} ${t.link.name}`}>
                  {t.link.label}
                </Link>
              </Toast.Action>
            ) : null}
            <Toast.Close className={styles.close} aria-label="Dismiss message">
              <X aria-hidden="true" />
            </Toast.Close>
          </Toast.Root>
        ))}
        <Toast.Viewport className={styles.viewport} />
      </Toast.Provider>
    </ToastContext.Provider>
  );
}

export function useToast(): ShowToast {
  return useContext(ToastContext);
}
