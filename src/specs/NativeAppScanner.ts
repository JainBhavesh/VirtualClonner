/**
 * Codegen spec for the Kotlin AppScannerModule.
 * Implementation: android/app/src/main/java/com/virtualcloner/AppScannerModule.kt
 */
import type { TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

export type NativeInstalledApp = {
  packageName: string;
  appName: string;
  /** PNG data URI (data:image/png;base64,...) or null if the icon could not be rendered. */
  icon?: string | null;
  versionName?: string | null;
  isSystemApp: boolean;
};

export interface Spec extends TurboModule {
  /** Launchable apps visible to VirtualCloner under Android package visibility rules. */
  getInstalledApps(includeIcons: boolean): Promise<Array<NativeInstalledApp>>;
  /** True if the package is installed, visible and has a launcher activity. */
  isPackageLaunchable(packageName: string): Promise<boolean>;
}

export default TurboModuleRegistry.getEnforcing<Spec>('AppScanner');
