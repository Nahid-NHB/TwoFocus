import { useEffect } from 'react';
import type { ThemeMode } from '@/lib/types';

/** Applies the chosen theme (or the OS preference) to the document. */
export function useTheme(theme: ThemeMode) {
  useEffect(() => {
    const media = matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'system' && media.matches);
      document.documentElement.classList.toggle('dark', dark);
    };
    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [theme]);
}
