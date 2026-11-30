import { useEffect, useState } from 'react';

export function useTheme() {
  const [theme, setTheme] = useState(() => localStorage.getItem('bloodbank_theme') === 'dark' ? 'dark' : 'light');

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('bloodbank_theme', theme);
  }, [theme]);

  return [theme, () => setTheme((previous) => previous === 'light' ? 'dark' : 'light')];
}
