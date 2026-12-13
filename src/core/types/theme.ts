/**
 * Pure TypeScript theme and appearance constants — 1:1 with Theme.kt & PreferenceKeys.kt.
 */

export type AppAppearance = 'system' | 'light' | 'dark';

export type ThemeColorMode = 'default' | 'dynamic' | 'custom';

export type DynamicFrameRateMode = 'power_save_30' | 'standard_60' | 'high_unlimited' | 'static';

export const DEFAULT_ACCENT_HEX = '#FF3B30';

export const DEFAULT_INTERFACE_LETTER_SPACING_PX = 0.4;

export interface GlassSurfaceTokens {
  /** Backdrop blur radius in CSS px — Glasmio uses light, crisp blur (4.5-5px capsule, 12px dialog, 0px lifted lens). */
  blurPx: number;
  /** Saturation multiplier for vibrancy. */
  saturate: number;
  /** Brightness multiplier for vibrancy. */
  brightness: number;
  /** Surface translucent tint fill. */
  tintFill: string;
  /** Outer specular border stroke. */
  rimStroke: string;
  /** Soft elevation shadow. */
  shadow: string;
}

export interface QoreColorScheme {
  isDark: boolean;
  primary: string;
  onPrimary: string;
  primaryContainer: string;
  background: string;
  onBackground: string;
  surface: string;
  onSurface: string;
  surfaceVariant: string;
  onSurfaceVariant: string;
  surfaceContainer: string;
  surfaceContainerHigh: string;
  outlineVariant: string;
  error: string;
}

export function createColorScheme(isDark: boolean, accentHex: string = DEFAULT_ACCENT_HEX): QoreColorScheme {
  if (isDark) {
    return {
      isDark: true,
      primary: accentHex,
      onPrimary: '#FFFFFF',
      primaryContainer: 'rgba(255, 59, 48, 0.26)',
      background: '#000000',
      onBackground: '#FFFFFF',
      surface: '#000000',
      onSurface: '#FFFFFF',
      surfaceVariant: '#1C1C1E',
      onSurfaceVariant: 'rgba(235, 235, 245, 0.70)',
      surfaceContainer: '#1C1C1E',
      surfaceContainerHigh: '#2C2C2E',
      outlineVariant: 'rgba(255, 255, 255, 0.17)',
      error: '#FF4245',
    };
  }
  return {
    isDark: false,
    primary: accentHex,
    onPrimary: '#FFFFFF',
    primaryContainer: 'rgba(255, 59, 48, 0.16)',
    background: '#F2F2F7',
    onBackground: '#000000',
    surface: '#FFFFFF',
    onSurface: '#000000',
    surfaceVariant: '#F2F2F7',
    onSurfaceVariant: 'rgba(60, 60, 67, 0.60)',
    surfaceContainer: '#FFFFFF',
    surfaceContainerHigh: '#F2F2F7',
    outlineVariant: '#E6E6E6',
    error: '#FF383C',
  };
}
