import { createContext, useContext } from 'react';
import { useColorScheme, useWindowDimensions } from 'react-native';

/** Printed-label look: near-black ink on white, one strong main colour, other colours only where they mean something. */
const light = {
  bg: '#F6F2EC',
  surface: '#FFFFFF',
  sunken: '#EBE4DA',
  border: '#D8CEC1',
  text: '#1E1711',
  textMuted: '#655B50',
  accent: '#F2700F',
  onAccent: '#1D1006',
  /** The main colour where it is text or a thin icon, so it stays readable. */
  accentText: '#B4480A',
  accentSoft: '#FDE6D3',
  protein: '#2F6DB5',
  carbs: '#5E7F1E',
  fat: '#B0457F',
  warning: '#7A5200',
  warningSoft: '#FFF0C2',
  danger: '#B3261E',
};
export type Colors = typeof light;

const dark: Colors = {
  bg: '#171310',
  surface: '#211C18',
  sunken: '#2F2822',
  border: '#4A4037',
  text: '#F7F1EA',
  textMuted: '#BCAFA2',
  accent: '#F58238',
  onAccent: '#1D1006',
  accentText: '#FFA066',
  accentSoft: '#48290F',
  protein: '#5B97DE',
  carbs: '#8BA63C',
  fat: '#CF6FA0',
  warning: '#F0C75E',
  warningSoft: '#3A2F10',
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

export type ColorMode = 'system' | 'light' | 'dark';
/** What the person chose in Settings. 'system' follows the device. */
export const ColorModeContext = createContext<ColorMode>('system');

export function useIsDark(): boolean {
  const mode = useContext(ColorModeContext);
  const system = useColorScheme();
  return (mode === 'system' ? system : mode) === 'dark';
}

export function useColors(): Colors {
  return useIsDark() ? dark : light;
}

/** Desktop layout starts here: side navigation and two-column screens. */
export const WIDE_BREAKPOINT = 900;
export function useIsWide(): boolean {
  return useWindowDimensions().width >= WIDE_BREAKPOINT;
}
