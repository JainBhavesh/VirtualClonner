/* eslint-env jest */
/* Test-only doubles for the Kotlin TurboModules (not used by the app). */
jest.mock('./src/specs/NativeCloneManager', () => ({
  __esModule: true,
  default: {
    initializeStore: jest.fn(),
    listInstances: jest.fn(),
    getInstance: jest.fn(),
    createInstance: jest.fn(),
    renameInstance: jest.fn(),
    deleteInstance: jest.fn(),
    refreshStorageUsage: jest.fn(),
    getSubscription: jest.fn(),
    getRuntimeInfo: jest.fn(),
    setUpRuntime: jest.fn(),
    removeRuntime: jest.fn(),
    prepareInstance: jest.fn(),
    launchInstance: jest.fn(),
    stopInstance: jest.fn(),
    deleteAllLocalData: jest.fn(),
  },
}));
jest.mock('./src/specs/NativeAppScanner', () => ({
  __esModule: true,
  default: { getInstalledApps: jest.fn(), isPackageLaunchable: jest.fn() },
}));

jest.mock('./src/specs/NativeDeviceTheme', () => ({
  __esModule: true,
  default: { getPaletteJson: jest.fn(() => '') },
}));
