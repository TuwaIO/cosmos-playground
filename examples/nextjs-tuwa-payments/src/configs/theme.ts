/** `localStorage` key of the theme picked with `ThemeToggle`; without it the page follows the system theme. */
export const THEME_STORAGE_KEY = 'theme';

/** `localStorage` key of the moment the picked theme is forgotten, in epoch milliseconds. */
export const THEME_EXPIRES_KEY = 'theme:expires';

/** How long the picked theme is kept: 30 days after it is picked, as the TUWA sites keep their interface settings. */
export const THEME_KEPT_MS = 30 * 86_400_000;

/**
 * Saves the picked theme with the moment it is forgotten, 30 days later. Throws when storage is blocked.
 *
 * @param theme - The theme picked with `ThemeToggle`.
 */
export function saveTheme(theme: 'light' | 'dark'): void {
  localStorage.setItem(THEME_STORAGE_KEY, theme);
  localStorage.setItem(THEME_EXPIRES_KEY, String(Date.now() + THEME_KEPT_MS));
}

/**
 * Inline script of the root layout: forgets a saved theme whose 30 days are over (or one saved before it had an
 * expiry), then adds the `dark` class of the Nova themes before the first paint, from the saved theme or the system
 * one, so a page load never flashes the other theme.
 */
export const themeScript = `try{var x=Number(localStorage.getItem('${THEME_EXPIRES_KEY}'));if(!x||x<=Date.now()){localStorage.removeItem('${THEME_STORAGE_KEY}');localStorage.removeItem('${THEME_EXPIRES_KEY}')}var t=localStorage.getItem('${THEME_STORAGE_KEY}');if(t==='dark'||(t!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches))document.documentElement.classList.add('dark')}catch(e){}`;
