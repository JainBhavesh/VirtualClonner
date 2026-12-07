/**
 * Codegen spec for the Kotlin DeviceThemeModule.
 * Implementation: android/app/src/main/java/com/virtualcloner/DeviceThemeModule.kt
 */
import type { TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

export interface Spec extends TurboModule {
  /**
   * Android 12+ dynamic tonal palettes as JSON
   * ({ accent1: { "0": "#rrggbb", ..., "1000": ... }, accent2, accent3, neutral1, neutral2 }),
   * or "" when the device has none.
   */
  getPaletteJson(): string;
}

export default TurboModuleRegistry.get<Spec>('DeviceTheme');
