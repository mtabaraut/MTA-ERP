import {getStorageItem,setStorageItem} from "../utils/storage.js";
import { createContext, useContext, useEffect, useState } from "react";
import { STORAGE_KEYS } from "../constants/storageKeys.js";

const ThemeContext = createContext(null);

export const useTheme = () => useContext(ThemeContext);

function resolveSystemTheme() {
  if (typeof window === "undefined" || !window.matchMedia) return "light";
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(
    () => getStorageItem(STORAGE_KEYS.THEME) || "light",
  );
  const [systemTheme, setSystemTheme] = useState(() => resolveSystemTheme());

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mql = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => setSystemTheme(mql.matches ? "dark" : "light");
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    const sync = (e) => {
      if (e.key === STORAGE_KEYS.THEME) setTheme(e.newValue || "light");
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);

  const resolvedTheme = theme === "system" ? systemTheme : theme;

  useEffect(() => {
    document.documentElement.dataset.theme = resolvedTheme;
    setStorageItem(STORAGE_KEYS.THEME, theme);
  }, [theme, resolvedTheme]);

  return (
    <ThemeContext.Provider value={{ theme, resolvedTheme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}
