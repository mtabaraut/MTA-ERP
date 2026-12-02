import { createContext, useCallback, useContext, useEffect, useState } from "react";

const ToastContext = createContext(null);

export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }) {
  const [toast, setToast] = useState(null);

  useEffect(() => {
    if (toast) {
      const id = setTimeout(() => setToast(null), 3800);
      return () => clearTimeout(id);
    }
  }, [toast]);

  const notify = useCallback(
    (msg, bad = false) => setToast({ msg, bad, id: Date.now() }),
    [],
  );

  return (
    <ToastContext.Provider value={{ toast, setToast, notify }}>
      {children}
    </ToastContext.Provider>
  );
}
