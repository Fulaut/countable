import { useColorScheme, useWindowDimensions } from 'react-native';

/** Printed-label look: near-black ink on white, one strong main colour, other colours only where they mean something. */
const light = {
  bg: '#EDF1F8',
  surface: '#FFFFFF',
  sunken: '#DFE6F1',
  border: '#C6CFDE',
  text: '#0F1728',
  textMuted: '#56617A',
  accent: '#1F4FD8',
  onAccent: '#FFFFFF',
  /** The main colour where it is text or a thin icon, so it stays readable. */
  accentText: '#1F4FD8',
  accentSoft: '#DEE7FC',
  protein: '#0E8F80',
  carbs: '#B87206',
  fat: '#B0457F',
  warning: '#A64B12',
  warningSoft: '#FAE8DB',
  danger: '#B3261E',
};
export type Colors = typeof light;

const dark: Colors = {
  bg: '#10141E',
  surface: '#171C28',
  sunken: '#232A3A',
  border: '#354058',
  text: '#EDF1FA',
  textMuted: '#A3AEC4',
  accent: '#5B8CFF',
  onAccent: '#0A1533',
  accentText: '#85A9FF',
  accentSoft: '#212F54',
  protein: '#2A9A88',
  carbs: '#C08A22',
  fat: '#CF6FA0',
  warning: '#F0A273',
  warningSoft: '#3D2718',
  danger: '#F2938C',
};

/** Archivo, one family per weight because React Native does not pick weights itself. */
export const font = {
  regular: 'Archivo_400Regular',
  semibold: 'Archivo_600SemiBold',
  black: 'Archivo_800ExtraBold',
} as const;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 6, md: 8, pill: 999 } as const;

export function useColors(): Colors {
  return useColorScheme() === 'dark' ? dark : light;
}

/** Desktop layout starts here: side navigation and two-column screens. */
export const WIDE_BREAKPOINT = 900;
export function useIsWide(): boolean {
  return useWindowDimensions().width >= WIDE_BREAKPOINT;
}
