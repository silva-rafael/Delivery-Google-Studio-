export type StoreTheme = 'light' | 'dark';

const THEME_STORAGE_KEY = 'brasa_pao_theme_v1';

export function loadStoreTheme(): StoreTheme {
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (raw === 'dark' || raw === 'light') {
      return raw;
    }
    return 'light';
  } catch {
    return 'light';
  }
}

export function saveStoreTheme(theme: StoreTheme): void {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
}
