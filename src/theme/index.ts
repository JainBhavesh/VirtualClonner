import { useEffect, useMemo, useState } from 'react';
import { AppState, useColorScheme } from 'react-native';
import {
  DarkTheme as NavDarkTheme,
  DefaultTheme as NavLightTheme,
  type Theme as NavTheme,
} from '@react-navigation/native';
import { MD3DarkTheme, MD3LightTheme, type MD3Theme } from 'react-native-paper';
import NativeDeviceTheme from '../specs/NativeDeviceTheme';

type Tone =
  | '0'
  | '10'
  | '50'
  | '100'
  | '200'
  | '300'
  | '400'
  | '500'
  | '600'
  | '700'
  | '800'
  | '900'
  | '1000';
type TonalPalette = Record<Tone, string>;
export interface DevicePalette {
  accent1: TonalPalette;
  accent2: TonalPalette;
  accent3: TonalPalette;
  neutral1: TonalPalette;
  neutral2: TonalPalette;
}

const PALETTE_KEYS: (keyof DevicePalette)[] = [
  'accent1',
  'accent2',
  'accent3',
  'neutral1',
  'neutral2',
];

function readPaletteJson(): string {
  try {
    return NativeDeviceTheme?.getPaletteJson() ?? '';
  } catch {
    return '';
  }
}

/** Parses the Android 12+ wallpaper palette; null if absent or incomplete. */
export function parsePalette(json: string): DevicePalette | null {
  if (!json) {
    return null;
  }
  try {
    const parsed = JSON.parse(json) as Partial<DevicePalette>;
    return PALETTE_KEYS.every(k => parsed[k]?.['600'])
      ? (parsed as DevicePalette)
      : null;
  } catch {
    return null;
  }
}

function hexToRgb(hex: string): [number, number, number] {
  return [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
  ];
}

/** [overlay] at [amount] over [base], as rgb(). */
export function blend(base: string, overlay: string, amount: number): string {
  const b = hexToRgb(base);
  const o = hexToRgb(overlay);
  const mix = b.map((c, i) => Math.round(c + ((o[i] ?? c) - c) * amount));
  return `rgb(${mix[0]}, ${mix[1]}, ${mix[2]})`;
}

const ROUNDNESS = 4;

/**
 * Material 3 colour roles from the device's tonal palettes (the same tones
 * Android uses for its own dynamic colour), falling back to the Material
 * baseline when there is no wallpaper palette.
 */
export function buildTheme(palette: DevicePalette | null, dark: boolean): MD3Theme {
  const base = dark ? MD3DarkTheme : MD3LightTheme;
  if (!palette) {
    return { ...base, roundness: ROUNDNESS };
  }
  const { accent1: a1, accent2: a2, accent3: a3, neutral1: n1, neutral2: n2 } =
    palette;
  const surface = dark ? n1['900'] : n1['10'];
  const primary = dark ? a1['200'] : a1['600'];
  const level = (amount: number) => blend(surface, primary, amount);

  const colors: MD3Theme['colors'] = dark
    ? {
        ...base.colors,
        primary,
        onPrimary: a1['800'],
        primaryContainer: a1['700'],
        onPrimaryContainer: a1['100'],
        secondary: a2['200'],
        onSecondary: a2['800'],
        secondaryContainer: a2['700'],
        onSecondaryContainer: a2['100'],
        tertiary: a3['200'],
        onTertiary: a3['800'],
        tertiaryContainer: a3['700'],
        onTertiaryContainer: a3['100'],
        background: surface,
        onBackground: n1['100'],
        surface,
        onSurface: n1['100'],
        surfaceVariant: n2['700'],
        onSurfaceVariant: n2['200'],
        outline: n2['400'],
        outlineVariant: n2['700'],
        inverseSurface: n1['100'],
        inverseOnSurface: n1['800'],
        inversePrimary: a1['600'],
        elevation: {
          level0: 'transparent',
          level1: level(0.05),
          level2: level(0.08),
          level3: level(0.11),
          level4: level(0.12),
          level5: level(0.14),
        },
      }
    : {
        ...base.colors,
        primary,
        onPrimary: a1['0'],
        primaryContainer: a1['100'],
        onPrimaryContainer: a1['900'],
        secondary: a2['600'],
        onSecondary: a2['0'],
        secondaryContainer: a2['100'],
        onSecondaryContainer: a2['900'],
        tertiary: a3['600'],
        onTertiary: a3['0'],
        tertiaryContainer: a3['100'],
        onTertiaryContainer: a3['900'],
        background: surface,
        onBackground: n1['900'],
        surface,
        onSurface: n1['900'],
        surfaceVariant: n2['100'],
        onSurfaceVariant: n2['700'],
        outline: n2['500'],
        outlineVariant: n2['200'],
        inverseSurface: n1['800'],
        inverseOnSurface: n1['50'],
        inversePrimary: a1['200'],
        elevation: {
          level0: 'transparent',
          level1: level(0.05),
          level2: level(0.08),
          level3: level(0.11),
          level4: level(0.12),
          level5: level(0.14),
        },
      };
  return { ...base, roundness: ROUNDNESS, colors };
}

export function navigationTheme(theme: MD3Theme): NavTheme {
  const base = theme.dark ? NavDarkTheme : NavLightTheme;
  return {
    ...base,
    colors: {
      ...base.colors,
      primary: theme.colors.primary,
      background: theme.colors.background,
      card: theme.colors.surface,
      text: theme.colors.onSurface,
      border: theme.colors.outlineVariant,
      notification: theme.colors.error,
    },
  };
}

/** Theme following the system light/dark setting and wallpaper colours. */
export function useAppTheme(): MD3Theme {
  const dark = useColorScheme() === 'dark';
  const [json, setJson] = useState(readPaletteJson);

  // The wallpaper (and so the palette) can change while the app is in the background.
  useEffect(() => {
    const sub = AppState.addEventListener('change', next => {
      if (next === 'active') {
        setJson(readPaletteJson()); // same string -> no re-render
      }
    });
    return () => sub.remove();
  }, []);

  return useMemo(() => buildTheme(parsePalette(json), dark), [json, dark]);
}
