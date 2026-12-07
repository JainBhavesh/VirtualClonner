import { create } from 'zustand';
import { initializeDatabase } from '../database/database';
import { AppScannerService } from '../services/AppScannerService';
import {
  CloneManagerService,
  NativeRuntimeProvider,
} from '../services/CloneManagerService';
import { StorageService } from '../services/StorageService';
import { SubscriptionService } from '../services/SubscriptionService';
import type {
  AppInstance,
  InstalledApp,
  LoadStatus,
  RuntimeInfo,
  RuntimeResult,
  StorageSummary,
  Subscription,
} from '../types';
import { errorMessage } from '../utils/errors';

interface CloneState {
  initStatus: LoadStatus;
  initError?: string;

  apps: InstalledApp[];
  appsStatus: LoadStatus;
  appsError?: string;

  instances: AppInstance[];
  instancesStatus: LoadStatus;
  instancesError?: string;

  subscription: Subscription | null;
  storage: StorageSummary | null;
  runtimeInfo: RuntimeInfo | null;

  init(): Promise<void>;
  loadApps(): Promise<void>;
  loadInstances(): Promise<void>;
  refreshMeta(): Promise<void>;
  createInstance(app: InstalledApp, name: string): Promise<AppInstance>;
  renameInstance(instanceId: string, name: string): Promise<AppInstance>;
  deleteInstance(instanceId: string): Promise<void>;
  prepareInstance(instanceId: string): Promise<RuntimeResult>;
  launchInstance(instanceId: string): Promise<RuntimeResult>;
  stopInstance(instanceId: string): Promise<RuntimeResult>;
  refreshRuntime(): Promise<void>;
  setUpRuntime(): Promise<RuntimeResult>;
  removeRuntime(): Promise<RuntimeResult>;
  deleteAllLocalData(): Promise<void>;
}

export const useCloneStore = create<CloneState>((set, get) => ({
  initStatus: 'idle',
  apps: [],
  appsStatus: 'idle',
  instances: [],
  instancesStatus: 'idle',
  subscription: null,
  storage: null,
  runtimeInfo: null,

  async init() {
    if (get().initStatus === 'loading' || get().initStatus === 'ready') {
      return;
    }
    set({ initStatus: 'loading', initError: undefined });
    try {
      await initializeDatabase();
      set({ initStatus: 'ready' });
      // App scan only supplies names/icons; it must not block startup.
      get()
        .loadApps()
        .catch(() => undefined);
      await Promise.all([get().loadInstances(), get().refreshMeta()]);
    } catch (error) {
      set({ initStatus: 'error', initError: errorMessage(error) });
    }
  },

  async loadApps() {
    set({ appsStatus: 'loading', appsError: undefined });
    try {
      const apps = await AppScannerService.getInstalledApps();
      set({ apps, appsStatus: 'ready' });
    } catch (error) {
      set({ appsStatus: 'error', appsError: errorMessage(error) });
    }
  },

  async loadInstances() {
    set({ instancesStatus: 'loading', instancesError: undefined });
    try {
      const instances = await CloneManagerService.listInstances();
      set({ instances, instancesStatus: 'ready' });
    } catch (error) {
      set({ instancesStatus: 'error', instancesError: errorMessage(error) });
    }
  },

  async refreshMeta() {
    const [subscription, storage, runtimeInfo] = await Promise.all([
      SubscriptionService.getCurrentSubscription(),
      StorageService.refreshStorageUsage(),
      CloneManagerService.getRuntimeInfo(),
    ]);
    set({ subscription, storage, runtimeInfo });
    // Sizes were just recomputed natively.
    await get().loadInstances();
  },

  async createInstance(app, name) {
    const instance = await CloneManagerService.createInstance(app, name);
    set(state => ({ instances: [instance, ...state.instances] }));
    get()
      .refreshMeta()
      .catch(() => undefined);
    return instance;
  },

  async renameInstance(instanceId, name) {
    const updated = await CloneManagerService.renameInstance(instanceId, name);
    set(state => ({
      instances: state.instances.map(i =>
        i.instanceId === instanceId ? updated : i,
      ),
    }));
    return updated;
  },

  async deleteInstance(instanceId) {
    await CloneManagerService.deleteInstance(instanceId);
    set(state => ({
      instances: state.instances.filter(i => i.instanceId !== instanceId),
    }));
    get()
      .refreshMeta()
      .catch(() => undefined);
  },

  // Runtime results can change status or drop a stale binding even on
  // failure, so instances are always reloaded afterwards.
  async prepareInstance(instanceId) {
    const result = await NativeRuntimeProvider.prepare(instanceId);
    await get().loadInstances();
    return result;
  },

  async launchInstance(instanceId) {
    const result = await NativeRuntimeProvider.launch(instanceId);
    await get().loadInstances();
    return result;
  },

  async stopInstance(instanceId) {
    const result = await NativeRuntimeProvider.stop(instanceId);
    await get().loadInstances();
    return result;
  },

  async refreshRuntime() {
    const runtimeInfo = await CloneManagerService.getRuntimeInfo();
    set({ runtimeInfo });
    await get().loadInstances();
  },

  async setUpRuntime() {
    const result = await CloneManagerService.setUpRuntime();
    await get().refreshRuntime();
    return result;
  },

  async removeRuntime() {
    const result = await CloneManagerService.removeRuntime();
    await get().refreshRuntime();
    return result;
  },

  async deleteAllLocalData() {
    await StorageService.deleteAllLocalData();
    set({ instances: [] });
    await get().refreshMeta();
  },
}));
