/**
 * Codegen spec for the Kotlin CloneManagerModule.
 * Implementation: android/app/src/main/java/com/virtualcloner/CloneManagerModule.kt
 *
 * The native side owns the SQLite database and the private instance
 * directories so that database rows and filesystem state can be kept
 * consistent inside a single serialized worker.
 */
import type { TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

export type NativeMigration = {
  version: number;
  statements: Array<string>;
};

export type NativeInitResult = {
  schemaVersion: number;
  recoveredDirectories: number;
  removedOrphans: number;
};

export type NativeInstance = {
  instanceId: string;
  packageName: string;
  appName: string;
  instanceName: string;
  createdAt: number;
  status: string;
  runtimeType: string;
  storagePath: string;
  storageSize: number;
};

export type NativeSubscription = {
  planName: string;
  instanceLimit: number;
  expiresAt?: number | null;
  userId?: string | null;
  /** True only once a server-side entitlement check has succeeded. */
  verified: boolean;
};

export type NativeStorageSummary = {
  totalBytes: number;
  instanceCount: number;
};

export type NativeRuntimeInfo = {
  runtimeType: string;
  /** UNSUPPORTED | NOT_SET_UP | READY | BLOCKED */
  state: string;
  available: boolean;
  canSetUp: boolean;
  description: string;
};

export type NativeRuntimeResult = {
  success: boolean;
  message: string;
  runtimeType?: string | null;
  code?: string | null;
};

export interface Spec extends TurboModule {
  initializeStore(
    migrations: Array<NativeMigration>,
  ): Promise<NativeInitResult>;
  listInstances(): Promise<Array<NativeInstance>>;
  getInstance(instanceId: string): Promise<NativeInstance | null>;
  createInstance(
    packageName: string,
    appName: string,
    instanceName: string,
  ): Promise<NativeInstance>;
  renameInstance(
    instanceId: string,
    instanceName: string,
  ): Promise<NativeInstance>;
  deleteInstance(instanceId: string): Promise<void>;
  refreshStorageUsage(): Promise<NativeStorageSummary>;
  getSubscription(): Promise<NativeSubscription>;
  getRuntimeInfo(): Promise<NativeRuntimeInfo>;
  /** Runs the system work-profile setup flow. */
  setUpRuntime(): Promise<NativeRuntimeResult>;
  /** Deletes the work profile and every isolated copy in it. */
  removeRuntime(): Promise<NativeRuntimeResult>;
  prepareInstance(instanceId: string): Promise<NativeRuntimeResult>;
  launchInstance(instanceId: string): Promise<NativeRuntimeResult>;
  stopInstance(instanceId: string): Promise<NativeRuntimeResult>;
  deleteAllLocalData(): Promise<void>;
}

export default TurboModuleRegistry.getEnforcing<Spec>('CloneManager');
