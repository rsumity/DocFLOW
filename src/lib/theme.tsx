import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';

export type Theme = 'light' | 'dark';

interface ThemeContextValue {
  theme: Theme;
  toggleTheme: () => void;
  resetToSystem: () => void;
}

const STORAGE_KEY = 'docflow-theme';

function getSystemTheme(): Theme {
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return 'dark';
}

function getInitialTheme(): { theme: Theme; hasOverride: boolean } {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') {
      return { theme: saved, hasOverride: true };
    }
  } catch {
    // Ignore storage access errors
  }
  return { theme: getSystemTheme(), hasOverride: false };
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<{ theme: Theme; hasOverride: boolean }>(getInitialTheme);

  // Apply theme class to <html> without overwriting system preference on first launch
  useEffect(() => {
    const html = document.documentElement;
    html.classList.remove('theme-light', 'theme-dark');
    html.classList.add(`theme-${state.theme}`);
  }, [state.theme]);

  // Follow macOS appearance changes automatically unless user set a manual override
  useEffect(() => {
    if (state.hasOverride || typeof window === 'undefined' || !window.matchMedia) {
      return;
    }
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (e: MediaQueryListEvent) => {
      setState({ theme: e.matches ? 'dark' : 'light', hasOverride: false });
    };
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, [state.hasOverride]);

  const toggleTheme = useCallback(() => {
    setState((prev) => {
      const next: Theme = prev.theme === 'light' ? 'dark' : 'light';
      try {
        localStorage.setItem(STORAGE_KEY, next);
      } catch {
        // Ignore storage errors
      }
      return { theme: next, hasOverride: true };
    });
  }, []);

  const resetToSystem = useCallback(() => {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    setState({ theme: getSystemTheme(), hasOverride: false });
  }, []);

  return (
    <ThemeContext.Provider value={{ theme: state.theme, toggleTheme, resetToSystem }}>
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = (): ThemeContextValue => {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within ThemeProvider');
  }
  return ctx;
};
