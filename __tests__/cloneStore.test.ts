const uuid = '123e4567-e89b-42d3-a456-426614174000';

const nativeInstance = {
  instanceId: uuid,
  packageName: 'org.example.chat',
  appName: 'Chat',
  instanceName: 'Chat 1',
  createdAt: 1700000000000,
  status: 'CREATED',
  runtimeType: 'UNCONFIGURED',
  storagePath: `/data/files/instances/${uuid}`,
  storageSize: 210,
};

import NativeCloneManager from '../src/specs/NativeCloneManager';
import NativeAppScanner from '../src/specs/NativeAppScanner';
import { useCloneStore } from '../src/store/cloneStore';
import {
  isBound,
  suggestInstanceName,
  validateInstanceName,
} from '../src/services/CloneManagerService';
import { statusLabel } from '../src/components/StatusChip';

const app = {
  packageName: 'org.example.chat',
  appName: 'Chat',
  isSystemApp: false,
};

const mockClone = jest.mocked(NativeCloneManager);

beforeEach(() => {
  jest.clearAllMocks();
  mockClone.initializeStore.mockResolvedValue({
    schemaVersion: 1,
    recoveredDirectories: 0,
    removedOrphans: 0,
  });
  mockClone.listInstances.mockResolvedValue([]);
  mockClone.createInstance.mockResolvedValue(nativeInstance);
  mockClone.renameInstance.mockImplementation(async (_id, name) => ({
    ...nativeInstance,
    instanceName: name,
  }));
  mockClone.deleteInstance.mockResolvedValue(undefined);
  mockClone.refreshStorageUsage.mockResolvedValue({
    totalBytes: 0,
    instanceCount: 0,
  });
  mockClone.getSubscription.mockResolvedValue({
    planName: 'Free',
    instanceLimit: 2,
    expiresAt: null,
    userId: null,
    verified: false,
  });
  mockClone.getRuntimeInfo.mockResolvedValue({
    runtimeType: 'WORK_PROFILE',
    state: 'NOT_SET_UP',
    available: false,
    canSetUp: true,
    description: 'Set up an isolated workspace',
  });
  mockClone.launchInstance.mockResolvedValue({
    success: false,
    message: 'Create the isolated copy for this instance first.',
    runtimeType: 'WORK_PROFILE',
    code: 'E_NOT_PREPARED',
  });
  jest.mocked(NativeAppScanner.getInstalledApps).mockResolvedValue([
    {
      packageName: 'org.example.chat',
      appName: 'Chat',
      icon: null,
      versionName: '1.0',
      isSystemApp: false,
    },
  ]);
});

describe('instance naming', () => {
  it('suggests the first free number', () => {
    expect(suggestInstanceName(app, [])).toBe('Chat 1');
    expect(
      suggestInstanceName(app, [
        { instanceName: 'Chat 1' },
        { instanceName: 'Chat 3' },
      ]),
    ).toBe('Chat 2');
  });
  it('validates names', () => {
    expect(validateInstanceName('  Work  ')).toBe('Work');
    expect(() => validateInstanceName('   ')).toThrow('cannot be empty');
    expect(() => validateInstanceName('x'.repeat(61))).toThrow('at most 60');
  });
});

describe('cloneStore', () => {
  it('initializes the database with migrations and loads state', async () => {
    await useCloneStore.getState().init();
    const s = useCloneStore.getState();
    expect(s.initStatus).toBe('ready');
    expect(mockClone.initializeStore).toHaveBeenCalledWith([
      expect.objectContaining({ version: 1 }),
    ]);
    expect(s.subscription?.instanceLimit).toBe(2);
    expect(s.runtimeInfo?.available).toBe(false);
    expect(s.runtimeInfo?.state).toBe('NOT_SET_UP');
  });

  it('loads real scanner results', async () => {
    await useCloneStore.getState().loadApps();
    expect(useCloneStore.getState().apps).toEqual([
      {
        packageName: 'org.example.chat',
        appName: 'Chat',
        icon: undefined,
        versionName: '1.0',
        isSystemApp: false,
      },
    ]);
  });

  it('creates, renames and deletes an instance', async () => {
    mockClone.listInstances.mockResolvedValue([nativeInstance]);
    const created = await useCloneStore
      .getState()
      .createInstance(app, ' Chat 1 ');
    expect(mockClone.createInstance).toHaveBeenCalledWith(
      'org.example.chat',
      'Chat',
      'Chat 1',
    );
    expect(created.instanceId).toBe(uuid);
    expect(useCloneStore.getState().instances[0]?.instanceId).toBe(uuid);

    const renamed = await useCloneStore.getState().renameInstance(uuid, 'Work');
    expect(renamed.instanceName).toBe('Work');
    expect(useCloneStore.getState().instances[0]?.instanceName).toBe('Work');

    mockClone.listInstances.mockResolvedValue([]);
    await useCloneStore.getState().deleteInstance(uuid);
    expect(mockClone.deleteInstance).toHaveBeenCalledWith(uuid);
    expect(useCloneStore.getState().instances).toHaveLength(0);
  });

  it('surfaces quota errors with their native code', async () => {
    mockClone.createInstance.mockRejectedValueOnce(
      Object.assign(new Error('Your plan allows 2 instances.'), {
        code: 'E_QUOTA_EXCEEDED',
      }),
    );
    await expect(
      useCloneStore.getState().createInstance(app, 'Chat 3'),
    ).rejects.toMatchObject({
      code: 'E_QUOTA_EXCEEDED',
    });
  });

  it('passes launch failures through without claiming success', async () => {
    const result = await useCloneStore.getState().launchInstance(uuid);
    expect(result).toMatchObject({ success: false, code: 'E_NOT_PREPARED' });
    // Instances are reloaded because a failure can drop a stale binding.
    expect(mockClone.listInstances).toHaveBeenCalled();
  });

  it('binds an instance after a successful prepare', async () => {
    const bound = {
      ...nativeInstance,
      status: 'PREPARED',
      runtimeType: 'WORK_PROFILE',
    };
    mockClone.prepareInstance.mockResolvedValue({
      success: true,
      message: 'The isolated copy is ready.',
      runtimeType: 'WORK_PROFILE',
      code: null,
    });
    mockClone.listInstances.mockResolvedValue([bound]);
    const result = await useCloneStore.getState().prepareInstance(uuid);
    expect(result).toEqual({
      success: true,
      message: 'The isolated copy is ready.',
      runtimeType: 'WORK_PROFILE',
      code: undefined,
    });
    const stored = useCloneStore.getState().instances[0];
    expect(stored && isBound(stored)).toBe(true);
    expect(stored && statusLabel(stored)).toBe('Copy ready');
  });

  it('sets up the runtime and refreshes its state', async () => {
    mockClone.setUpRuntime.mockResolvedValue({
      success: true,
      message: 'Isolated workspace is ready.',
      runtimeType: 'WORK_PROFILE',
    });
    mockClone.getRuntimeInfo.mockResolvedValue({
      runtimeType: 'WORK_PROFILE',
      state: 'READY',
      available: true,
      canSetUp: false,
      description: 'ready',
    });
    const result = await useCloneStore.getState().setUpRuntime();
    expect(result.success).toBe(true);
    expect(useCloneStore.getState().runtimeInfo?.state).toBe('READY');
  });

  it('maps unknown runtime states to UNSUPPORTED', async () => {
    mockClone.getRuntimeInfo.mockResolvedValue({
      runtimeType: 'WORK_PROFILE',
      state: 'SOMETHING_NEW',
      available: false,
      canSetUp: false,
      description: '?',
    });
    await useCloneStore.getState().refreshRuntime();
    expect(useCloneStore.getState().runtimeInfo?.state).toBe('UNSUPPORTED');
  });
});
