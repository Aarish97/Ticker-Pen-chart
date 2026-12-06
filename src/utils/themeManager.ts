/**
 * Chrome Theme Manager (Top Panel & Side Tool Panel Only)
 * Allows user to toggle between Light, Dark, and System Default themes
 * strictly for UI toolbars without altering chart colors, candles, or canvas.
 */

export type ChromeThemeMode = 'light' | 'dark' | 'system';

export const STORAGE_KEY_CHROME_THEME = '__chrome_theme_mode__';

export function getSavedChromeThemeMode(): ChromeThemeMode {
  try {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem(STORAGE_KEY_CHROME_THEME) as ChromeThemeMode;
      if (saved === 'light' || saved === 'dark' || saved === 'system') {
        return saved;
      }
    }
  } catch (e) {
    console.warn('Failed to read chrome theme mode:', e);
  }
  return 'dark'; // default to Dark mode
}

export function getEffectiveChromeTheme(mode: ChromeThemeMode): 'light' | 'dark' {
  if (mode === 'system') {
    if (typeof window !== 'undefined' && window.matchMedia) {
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    return 'dark';
  }
  return mode;
}

/** Returns true when the active chrome UI theme is Light. */
export function isLightChrome(): boolean {
  if (typeof document === 'undefined') return false;
  return (
    document.body?.getAttribute('data-chrome-theme') === 'light' ||
    document.documentElement?.getAttribute('data-chrome-theme') === 'light'
  );
}

/**
 * Subscribe to chrome theme changes triggered either via `chrome-theme-changed`
 * or direct DOM `data-chrome-theme` attribute updates.
 */
export function subscribeChromeTheme(
  onChange: (effective: 'light' | 'dark', mode: ChromeThemeMode) => void
): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return () => {};

  const notify = (detailMode?: ChromeThemeMode, detailEffective?: 'light' | 'dark') => {
    const mode = detailMode ?? getSavedChromeThemeMode();
    const effective = detailEffective ?? (isLightChrome() ? 'light' : 'dark');
    onChange(effective, mode);
  };

  const handleEvent = (event: Event) => {
    const detail = (event as CustomEvent<{ mode?: ChromeThemeMode; effective?: 'light' | 'dark' }>).detail;
    notify(detail?.mode, detail?.effective);
  };

  const observer = new MutationObserver(() => notify());
  if (document.body) {
    observer.observe(document.body, { attributes: true, attributeFilter: ['data-chrome-theme'] });
  }
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-chrome-theme'] });
  window.addEventListener('chrome-theme-changed', handleEvent);

  return () => {
    window.removeEventListener('chrome-theme-changed', handleEvent);
    observer.disconnect();
  };
}

export function applyChromeTheme(mode: ChromeThemeMode): void {
  if (typeof document === 'undefined') return;
  const effective = getEffectiveChromeTheme(mode);
  
  document.documentElement.setAttribute('data-chrome-theme', effective);
  document.body.setAttribute('data-chrome-theme', effective);
  
  if (effective === 'light') {
    document.documentElement.classList.add('chrome-theme-light');
    document.documentElement.classList.remove('chrome-theme-dark');
    document.body.classList.add('chrome-theme-light');
    document.body.classList.remove('chrome-theme-dark');
  } else {
    document.documentElement.classList.add('chrome-theme-dark');
    document.documentElement.classList.remove('chrome-theme-light');
    document.body.classList.add('chrome-theme-dark');
    document.body.classList.remove('chrome-theme-light');
  }

  // Dispatch event for UI reactivity
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('chrome-theme-changed', {
      detail: { mode, effective }
    }));
  }
}

export function setChromeThemeMode(mode: ChromeThemeMode): void {
  try {
    if (typeof window !== 'undefined') {
      localStorage.setItem(STORAGE_KEY_CHROME_THEME, mode);
    }
  } catch (e) {
    console.warn('Failed to save chrome theme mode:', e);
  }
  applyChromeTheme(mode);
}

// Global system preference change listener
if (typeof window !== 'undefined' && window.matchMedia) {
  const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
  mediaQuery.addEventListener('change', () => {
    const currentMode = getSavedChromeThemeMode();
    if (currentMode === 'system') {
      applyChromeTheme('system');
    }
  });
}
