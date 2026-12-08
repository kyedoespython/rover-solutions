// Theme persistence helpers shared by the provider and the app entry point.
export type Theme = "dark" | "light";

export const THEME_STORAGE_KEY = "festre:theme";

// Dark is the default, matching the app's original look.
export function readStoredTheme(): Theme {
  try {
    return localStorage.getItem(THEME_STORAGE_KEY) === "light" ? "light" : "dark";
  } catch {
    return "dark";
  }
}

export function applyTheme(theme: Theme) {
  // The light theme is entirely CSS-driven (see index.css), so swapping one
  // class on <html> repaints every page.
  document.documentElement.classList.toggle("light", theme === "light");
}
