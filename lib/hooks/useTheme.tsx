'use client';

import { createContext, useContext, useEffect, useState, useCallback, ReactNode } from 'react';

type Theme = 'light' | 'dark' | 'system';

interface ThemeContextType {
  theme: Theme;
  resolvedTheme: 'light' | 'dark';
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextType | null>(null);

export function ThemeProvider({ children, defaultTheme = 'light', storageKey = 'angelika-theme' }: {
  children: ReactNode;
  defaultTheme?: Theme;
  storageKey?: string;
}) {
  const [theme] = useState<Theme>('light');
  const [resolvedTheme] = useState<'light' | 'dark'>('light');

  // Strictly enforce pure light luxury mode everywhere
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, 'light');
      document.documentElement.classList.remove('dark');
      document.documentElement.style.colorScheme = 'light';
    } catch {}
  }, [storageKey]);

  const setTheme = useCallback((_newTheme: Theme) => {
    // Locked to light mode per luxury design requirements
  }, []);

  const toggleTheme = useCallback(() => {
    // Locked to light mode per luxury design requirements
  }, []);

  return (
    <ThemeContext.Provider value={{ theme, resolvedTheme, setTheme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}