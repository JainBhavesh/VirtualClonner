export interface InstalledApp {
  packageName: string;
  appName: string;
  /** PNG data URI. */
  icon?: string;
  versionName?: string;
  isSystemApp: boolean;
}

export interface AppScanner {
  getInstalledApps(): Promise<InstalledApp[]>;
}

/**
 * Lifecycle of an instance *record*. CREATED means only metadata and a
 * private directory exist; it does not mean the app can run independently.
 */
export type InstanceStatus =
  | 'CREATED'
  | 'PREPARED'
  | 'RUNNING'
  | 'STOPPED'
  | 'ERROR';

/** UNCONFIGURED = record only; WORK_PROFILE = bound to an isolated copy. */
export type RuntimeType = 'UNCONFIGURED' | 'WORK_PROFILE' | string;

export type RuntimeState =
  | 'UNSUPPORTED'
  | 'NOT_SET_UP'
  | 'READY'
  | 'NEEDS_REPAIR'
  | 'BLOCKED';

export interface AppInstance {
  instanceId: string;
  packageName: string;
  appName: string;
  instanceName: string;
  createdAt: number;
  status: InstanceStatus;
  runtimeType: RuntimeType;
  storagePath: string;
  storageSize: number;
}

export interface RuntimeResult {
  success: boolean;
  message: string;
  runtimeType?: string;
  code?: string;
}

export interface RuntimeProvider {
  prepare(instanceId: string): Promise<RuntimeResult>;
  launch(instanceId: string): Promise<RuntimeResult>;
  stop(instanceId: string): Promise<RuntimeResult>;
  remove(instanceId: string): Promise<RuntimeResult>;
}

export interface RuntimeInfo {
  runtimeType: RuntimeType;
  state: RuntimeState;
  available: boolean;
  canSetUp: boolean;
  description: string;
}

export type PlanId = 'FREE' | 'BASIC' | 'PRO' | 'BUSINESS';

export interface PlanDefinition {
  id: PlanId;
  name: string;
  /** null = set per contract (Business). */
  instanceLimit: number | null;
  description: string;
  features: string[];
}

export interface Subscription {
  planName: string;
  instanceLimit: number;
  expiresAt?: number;
  userId?: string;
  verified: boolean;
}

export interface StorageSummary {
  totalBytes: number;
  instanceCount: number;
}

export type LoadStatus = 'idle' | 'loading' | 'ready' | 'error';

export type ErrorCode =
  | 'E_NOT_FOUND'
  | 'E_INVALID_ARGUMENT'
  | 'E_APP_NOT_LAUNCHABLE'
  | 'E_QUOTA_EXCEEDED'
  | 'E_STORAGE'
  | 'E_DATABASE'
  | 'E_NOT_INITIALIZED'
  | 'E_SCAN_FAILED'
  | 'E_NOT_AVAILABLE'
  | 'E_UNKNOWN';

export class AppError extends Error {
  readonly code: ErrorCode;

  constructor(code: ErrorCode, message: string) {
    super(message);
    this.name = 'AppError';
    this.code = code;
  }
}
