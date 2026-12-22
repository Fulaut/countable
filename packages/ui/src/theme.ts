import { useColorScheme, useWindowDimensions } from 'react-native';

/** Printed-label look: near-black ink on white, produce colours only where they mean something. */
const light = {
  bg: '#EEF1EC',
  surface: '#FFFFFF',
  sunken: '#E3E8E1',
  border: '#CBD3C9',
  text: '#121A15',
  textMuted: '#56645B',
  accent: '#1F6B45',
  onAccent: '#FFFFFF',
  accentSoft: '#DCEBE0',
  protein: '#2F6DB5',
  carbs: '#B97A0A',
  fat: '#A8487B',
  warning: '#A64B12',
  warningSoft: '#FAE8DB',
  danger: '#B3261E',
};
export type Colors = typeof light;

const dark: Colors = {
  bg: '#101613',
  surface: '#19211D',
  sunken: '#232D27',
  border: '#344139',
  text: '#EDF3EE',
  textMuted: '#A3B2A8',
  accent: '#7CCB9C',
  onAccent: '#0B2416',
  accentSoft: '#21392B',
  protein: '#5B97DE',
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
