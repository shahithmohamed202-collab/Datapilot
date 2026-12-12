import { createContext, useContext } from 'react';

export type ThemeMode = 'dark' | 'light' | 'system';

export interface ThemeContextValue {
  theme: ThemeMode;
  resolvedTheme: 'dark' | 'light';
  setTheme: (theme: ThemeMode) => void;
}

export const THEME_STORAGE_KEY = 'datapilot_theme';
export const SIDEBAR_STORAGE_KEY = 'datapilot_sidebar_collapsed';

export const ThemeContext = createContext<ThemeContextValue | null>(null);

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within ThemeProvider');
  }
  return ctx;
}
