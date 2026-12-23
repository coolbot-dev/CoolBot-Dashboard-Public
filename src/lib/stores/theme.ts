import { writable } from 'svelte/store';
import { browser } from '$app/environment';

export type Theme = 'dark' | 'light' | 'grey' | 'classic' | 'league' | 'custom';

export interface ThemeVariables {
  background: string;
  foreground: string;
  card: string;
  'card-foreground': string;
  popover: string;
  'popover-foreground': string;
  primary: string;
  'primary-foreground': string;
  secondary: string;
  'secondary-foreground': string;
  muted: string;
  'muted-foreground': string;
  accent: string;
  'accent-foreground': string;
  destructive: string;
  'destructive-foreground': string;
  border: string;
  input: string;
  ring: string;
  'chart-1': string;
  'chart-2': string;
  'chart-3': string;
  'chart-4': string;
  'chart-5': string;
  sidebar: string;
  'sidebar-foreground': string;
  'sidebar-primary': string;
  'sidebar-primary-foreground': string;
  'sidebar-accent': string;
  'sidebar-accent-foreground': string;
  'sidebar-border': string;
  'sidebar-ring': string;
  'font-size-xs': string;
  'font-size-sm': string;
  'font-size-base': string;
  'font-size-lg': string;
  'font-size-xl': string;
  'font-size-2xl': string;
  'font-size-3xl': string;
  'font-size-4xl': string;
  'font-size-5xl': string;
  'font-size-6xl': string;
  'font-size-7xl': string;
  'font-size-8xl': string;
  'font-size-9xl': string;
}

export interface CustomTheme {
  name: string;
  variables: ThemeVariables;
}

const THEME_STORAGE_KEY = 'dashboard-theme';
const CUSTOM_THEMES_KEY = 'dashboard-custom-themes';
const CUSTOM_THEME_VARIABLES_KEY = 'dashboard-custom-theme-variables';

function getInitialTheme(): Theme {
  if (!browser) return 'dark';
  
  const stored = localStorage.getItem(THEME_STORAGE_KEY);
  if (stored && ['dark', 'light', 'grey', 'classic', 'league', 'custom'].includes(stored)) {
    return stored as Theme;
  }
  
  // Check system preference
  if (window.matchMedia('(prefers-color-scheme: dark)').matches) {
    return 'dark';
  }
  
  return 'dark';
}

function getCustomThemeVariables(): ThemeVariables | null {
  if (!browser) return null;
  const stored = localStorage.getItem(CUSTOM_THEME_VARIABLES_KEY);
  if (stored) {
    try {
      return JSON.parse(stored);
    } catch {
      return null;
    }
  }
  return null;
}

function getCustomThemes(): CustomTheme[] {
  if (!browser) return [];
  const stored = localStorage.getItem(CUSTOM_THEMES_KEY);
  if (stored) {
    try {
      return JSON.parse(stored);
    } catch {
      return [];
    }
  }
  return [];
}

function saveCustomTheme(theme: CustomTheme) {
  if (!browser) return;
  const themes = getCustomThemes();
  const existingIndex = themes.findIndex(t => t.name === theme.name);
  if (existingIndex >= 0) {
    themes[existingIndex] = theme;
  } else {
    themes.push(theme);
  }
  localStorage.setItem(CUSTOM_THEMES_KEY, JSON.stringify(themes));
}

function deleteCustomTheme(name: string) {
  if (!browser) return;
  const themes = getCustomThemes().filter(t => t.name !== name);
  localStorage.setItem(CUSTOM_THEMES_KEY, JSON.stringify(themes));
}

function createThemeStore() {
  const { subscribe, set, update } = writable<Theme>(getInitialTheme());
  const customThemes = writable<CustomTheme[]>(getCustomThemes());
  const customVariables = writable<ThemeVariables | null>(getCustomThemeVariables());

  return {
    subscribe,
    customThemes: {
      subscribe: customThemes.subscribe,
      save: (theme: CustomTheme) => {
        saveCustomTheme(theme);
        customThemes.set(getCustomThemes());
      },
      delete: (name: string) => {
        deleteCustomTheme(name);
        customThemes.set(getCustomThemes());
      },
      load: () => {
        customThemes.set(getCustomThemes());
      }
    },
    customVariables: {
      subscribe: customVariables.subscribe,
      set: (vars: ThemeVariables | null) => {
        if (!browser) return;
        if (vars) {
          localStorage.setItem(CUSTOM_THEME_VARIABLES_KEY, JSON.stringify(vars));
          customVariables.set(vars);
        } else {
          localStorage.removeItem(CUSTOM_THEME_VARIABLES_KEY);
          customVariables.set(null);
        }
        applyTheme('custom');
      }
    },
    set: (theme: Theme) => {
      if (!browser) return;
      set(theme);
      localStorage.setItem(THEME_STORAGE_KEY, theme);
      applyTheme(theme);
    },
    init: () => {
      if (!browser) return;
      const theme = getInitialTheme();
      applyTheme(theme);
    }
  };
}

function applyTheme(theme: Theme) {
  if (!browser) return;
  
  const html = document.documentElement;
  const body = document.body;
  
  // Remove all theme classes
  html.classList.remove('dark', 'light', 'grey', 'classic', 'league', 'custom');
  body.classList.remove('dark', 'light', 'grey', 'classic', 'league', 'custom');
  
  if (theme === 'custom') {
    // Apply custom theme variables directly
    const customVars = getCustomThemeVariables();
    if (customVars) {
      html.classList.add('custom');
      body.classList.add('custom');
      
      // Apply all custom CSS variables
      Object.entries(customVars).forEach(([key, value]) => {
        html.style.setProperty(`--${key}`, value);
      });
    } else {
      // Fallback to dark if no custom theme
      html.classList.add('dark');
      body.classList.add('dark');
    }
  } else {
    // Add the selected theme class
    html.classList.add(theme);
    body.classList.add(theme);
    
    // Clear any custom variables
    Object.keys({
      background: '',
      foreground: '',
      card: '',
      'card-foreground': '',
      popover: '',
      'popover-foreground': '',
      primary: '',
      'primary-foreground': '',
      secondary: '',
      'secondary-foreground': '',
      muted: '',
      'muted-foreground': '',
      accent: '',
      'accent-foreground': '',
      destructive: '',
      'destructive-foreground': '',
      border: '',
      input: '',
      ring: '',
      'chart-1': '',
      'chart-2': '',
      'chart-3': '',
      'chart-4': '',
      'chart-5': '',
      sidebar: '',
      'sidebar-foreground': '',
      'sidebar-primary': '',
      'sidebar-primary-foreground': '',
      'sidebar-accent': '',
      'sidebar-accent-foreground': '',
      'sidebar-border': '',
      'sidebar-ring': '',
      'font-size-xs': '',
      'font-size-sm': '',
      'font-size-base': '',
      'font-size-lg': '',
      'font-size-xl': '',
      'font-size-2xl': '',
      'font-size-3xl': '',
      'font-size-4xl': '',
      'font-size-5xl': '',
      'font-size-6xl': '',
      'font-size-7xl': '',
      'font-size-8xl': '',
      'font-size-9xl': ''
    }).forEach(key => {
      html.style.removeProperty(`--${key}`);
    });
  }
}

// Helper function to convert HSL string to HSL values
export function hslStringToValues(hsl: string): { h: number; s: number; l: number } | null {
  const match = hsl.match(/(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)%\s+(\d+(?:\.\d+)?)%/);
  if (!match) return null;
  return {
    h: parseFloat(match[1]),
    s: parseFloat(match[2]),
    l: parseFloat(match[3])
  };
}

// Helper function to convert HSL values to HSL string
export function hslValuesToString(h: number, s: number, l: number): string {
  return `${h} ${s}% ${l}%`;
}

// Helper function to convert HSL string to hex (for color picker)
export function hslToHex(hsl: string): string {
  const values = hslStringToValues(hsl);
  if (!values) return '#000000';
  
  const { h, s, l } = values;
  const sNorm = s / 100;
  const lNorm = l / 100;
  
  const c = (1 - Math.abs(2 * lNorm - 1)) * sNorm;
  const x = c * (1 - Math.abs((h / 60) % 2 - 1));
  const m = lNorm - c / 2;
  
  let r = 0, g = 0, b = 0;
  
  if (h >= 0 && h < 60) {
    r = c; g = x; b = 0;
  } else if (h >= 60 && h < 120) {
    r = x; g = c; b = 0;
  } else if (h >= 120 && h < 180) {
    r = 0; g = c; b = x;
  } else if (h >= 180 && h < 240) {
    r = 0; g = x; b = c;
  } else if (h >= 240 && h < 300) {
    r = x; g = 0; b = c;
  } else if (h >= 300 && h < 360) {
    r = c; g = 0; b = x;
  }
  
  r = Math.round((r + m) * 255);
  g = Math.round((g + m) * 255);
  b = Math.round((b + m) * 255);
  
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

// Helper function to convert hex to HSL string
export function hexToHsl(hex: string): string {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;
  
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    
    switch (max) {
      case r: h = ((g - b) / d + (g < b ? 6 : 0)) / 6; break;
      case g: h = ((b - r) / d + 2) / 6; break;
      case b: h = ((r - g) / d + 4) / 6; break;
    }
  }
  
  h = Math.round(h * 360);
  s = Math.round(s * 100);
  const lNorm = Math.round(l * 100);
  
  return `${h} ${s}% ${lNorm}%`;
}

export const theme = createThemeStore();
