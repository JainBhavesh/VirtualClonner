import NativeCloneManager from '../specs/NativeCloneManager';
import type {
  NativeInstance,
  NativeRuntimeResult,
} from '../specs/NativeCloneManager';
import type {
  AppInstance,
  InstalledApp,
  InstanceStatus,
  RuntimeInfo,
  RuntimeProvider,
  RuntimeResult,
  RuntimeState,
} from '../types';
import { AppError } from '../types';
import { toAppError } from '../utils/errors';

export const MAX_INSTANCE_NAME_LENGTH = 60;

const STATUSES: readonly InstanceStatus[] = [
  'CREATED',
  'PREPARED',
  'RUNNING',
  'STOPPED',
  'ERROR',
];

function mapInstance(n: NativeInstance): AppInstance {
  const status = STATUSES.find(s => s === n.status) ?? 'ERROR';
  return { ...n, status };
}

function mapResult(r: NativeRuntimeResult): RuntimeResult {
  return {
    success: r.success,
    message: r.message,
    runtimeType: r.runtimeType ?? undefined,
    code: r.code ?? undefined,
  };
}

const RUNTIME_STATES: readonly RuntimeState[] = [
  'UNSUPPORTED',
  'NOT_SET_UP',
  'READY',
  'NEEDS_REPAIR',
  'BLOCKED',
];

/** True when the instance owns an isolated copy in the work profile. */
export function isBound(instance: Pick<AppInstance, 'runtimeType'>): boolean {
  return instance.runtimeType !== 'UNCONFIGURED';
}

async function call<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    throw toAppError(error);
  }
}

export function validateInstanceName(name: string): string {
  const trimmed = name.trim();
  if (trimmed.length === 0) {
    throw new AppError('E_INVALID_ARGUMENT', 'Instance name cannot be empty.');
  }
  if (trimmed.length > MAX_INSTANCE_NAME_LENGTH) {
    throw new AppError(
      'E_INVALID_ARGUMENT',
      `Instance name must be at most ${MAX_INSTANCE_NAME_LENGTH} characters.`,
    );
  }
  return trimmed;
}

/** "WhatsApp 1", "WhatsApp 2", ... picking the first free number. */
export function suggestInstanceName(
  app: Pick<InstalledApp, 'appName' | 'packageName'>,
  existing: readonly Pick<AppInstance, 'instanceName'>[],
): string {
  const base = app.appName.trim() || app.packageName;
  const taken = new Set(existing.map(i => i.instanceName));
  let n = 1;
  while (taken.has(`${base} ${n}`)) {
    n += 1;
  }
  return `${base} ${n}`.slice(0, MAX_INSTANCE_NAME_LENGTH);
}

/**
 * Instance *registration*. Creating an instance stores metadata and a private
 * directory; it does not create a runnable clone.
 */
export const CloneManagerService = {
  listInstances: () =>
    call(async () =>
      (await NativeCloneManager.listInstances()).map(mapInstance),
    ),

  getInstance: (instanceId: string) =>
    call(async () => {
      const n = await NativeCloneManager.getInstance(instanceId);
      return n ? mapInstance(n) : null;
    }),

  createInstance: (app: InstalledApp, instanceName: string) =>
    call(async () =>
      mapInstance(
        await NativeCloneManager.createInstance(
          app.packageName,
          app.appName,
          validateInstanceName(instanceName),
        ),
      ),
    ),

  renameInstance: (instanceId: string, instanceName: string) =>
    call(async () =>
      mapInstance(
        await NativeCloneManager.renameInstance(
          instanceId,
          validateInstanceName(instanceName),
        ),
      ),
    ),

  deleteInstance: (instanceId: string) =>
    call(() => NativeCloneManager.deleteInstance(instanceId)),

  getRuntimeInfo: (): Promise<RuntimeInfo> =>
    call(async () => {
      const info = await NativeCloneManager.getRuntimeInfo();
      return {
        ...info,
        state: RUNTIME_STATES.find(s => s === info.state) ?? 'UNSUPPORTED',
      };
    }),

  setUpRuntime: () =>
    call(async () => mapResult(await NativeCloneManager.setUpRuntime())),

  removeRuntime: () =>
    call(async () => mapResult(await NativeCloneManager.removeRuntime())),
};

/**
 * TypeScript face of the native RuntimeProvider (WorkProfileRuntimeProvider).
 * prepare = create the isolated copy; remove happens inside deleteInstance.
 */
export const NativeRuntimeProvider: RuntimeProvider = {
  prepare: id =>
    call(async () => mapResult(await NativeCloneManager.prepareInstance(id))),
  launch: id =>
    call(async () => mapResult(await NativeCloneManager.launchInstance(id))),
  stop: id =>
    call(async () => mapResult(await NativeCloneManager.stopInstance(id))),
  remove: async () => ({
    success: true,
    message: 'The isolated copy is removed as part of instance deletion.',
  }),
};
