import tokensJson from '../tokens.json';

export const tokens = tokensJson;

export const COLORS = tokens.colors;
export const RADII = tokens.radii;
export const LAYOUT = tokens.layout;

export const SHELL_THEME = {
  shellBg: '#09090B',
  paneBg: '#0D0D10',
  surfaceBg: '#131317',
  hoverBg: '#1A1A20',
  hairline: '#1A1A20',
  borderStrong: '#272730',
  sidebarMin: 200,
  sidebarMax: 380,
  sidebarDefault: tokens.layout.sidebar_width,
  inspectorMin: 320,
  inspectorMax: 760,
  inspectorDefault: tokens.layout.right_panel_width,
  titlebarHeight: tokens.layout.titlebar_height,
} as const;
