import NativeAppScanner from '../specs/NativeAppScanner';
import type { NativeInstalledApp } from '../specs/NativeAppScanner';
import type { AppScanner, InstalledApp } from '../types';
import { toAppError } from '../utils/errors';

function mapApp(app: NativeInstalledApp): InstalledApp {
  return {
    packageName: app.packageName,
    appName: app.appName,
    icon: app.icon ?? undefined,
    versionName: app.versionName ?? undefined,
    isSystemApp: app.isSystemApp,
  };
}

/** Real device scan through the Kotlin AppScannerModule. No hardcoded apps. */
export const AppScannerService: AppScanner & {
  isPackageLaunchable(packageName: string): Promise<boolean>;
} = {
  async getInstalledApps(): Promise<InstalledApp[]> {
    try {
      const apps = await NativeAppScanner.getInstalledApps(true);
      return apps.map(mapApp);
    } catch (error) {
      throw toAppError(error);
    }
  },

  async isPackageLaunchable(packageName: string): Promise<boolean> {
    try {
      return await NativeAppScanner.isPackageLaunchable(packageName);
    } catch (error) {
      throw toAppError(error);
    }
  },
};
