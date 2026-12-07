# VirtualCloner

VirtualCloner is an Android app that makes a **separate copy of an installed
app**, with its own data and signed-in accounts. You can open that copy right
from VirtualCloner. For example, you can be signed in to Blinkit with one
account in the normal app and with another account in "Blinkit 1".

Copies live in an **Android work profile** that VirtualCloner creates and
manages: a separate space for apps that Android provides. It uses only public
Android APIs: no root, no code injection, no modified APKs.

Built with React Native (CLI, New Architecture) and TypeScript for the UI, and
Kotlin for the native parts.

## Screenshots

| Dashboard | Your copies | Installed apps |
| :---: | :---: | :---: |
| <img src="docs/screenshots/dashboard.png" width="240" alt="Dashboard"> | <img src="docs/screenshots/dashboard-copies.png" width="240" alt="Dashboard with app copies"> | <img src="docs/screenshots/apps.png" width="240" alt="Installed apps"> |

| Instances | Instance details | Settings | Plans |
| :---: | :---: | :---: | :---: |
| <img src="docs/screenshots/instances.png" width="180" alt="Instances"> | <img src="docs/screenshots/instance-details.png" width="180" alt="Instance details"> | <img src="docs/screenshots/settings.png" width="180" alt="Settings"> | <img src="docs/screenshots/plans.png" width="180" alt="Plans"> |

The colours follow the phone's wallpaper (Material You, Android 12+) and its
light or dark setting.

## Features

* **Add an app, get a copy.** Pick an installed app. VirtualCloner sets up its
  workspace if needed and creates the copy straight away.
* **Open copies from VirtualCloner.** An **Open** button on the dashboard,
  the instance list and the detail screen.
* **Stop, remove, rename** copies; remove the whole workspace from Settings.
* **Permission prompts in place.** Every Android permission is explained
  first. If you decline, the app says why it is needed and offers **Try
  again**; you never have to find a Settings page yourself.
* Instance records, storage usage and plan limits, stored on the device in
  SQLite.
* Material 3 design with dynamic colour and dark mode.

> **One copy per app.** Android allows a single work profile per phone, so
> each app can have one extra copy. See
> [docs/RUNTIME_LIMITATIONS.md](docs/RUNTIME_LIMITATIONS.md).

## Requirements

| Tool | Version |
| --- | --- |
| Node.js | 22.11 or newer (tested with 26) |
| JDK | 17 |
| Android SDK | Platform 37 and Build-Tools 37 (via Android Studio's SDK Manager) |
| Device | Android 8.0+ (API 26) to run the app; **Android 9+ with work-profile support** for app copies |

macOS, Linux and Windows all work for Android development; the commands below
use a macOS/Linux shell.

## Project setup

1. **Install Node.js, JDK 17 and Android Studio.** In Android Studio open
   *SDK Manager* and install *Android SDK Platform 37*, *Android SDK
   Build-Tools 37* and *Android SDK Platform-Tools*.

2. **Point your shell at the Android SDK** (add to `~/.zshrc` or `~/.bashrc`):

   ```sh
   export ANDROID_HOME="$HOME/Library/Android/sdk"   # Linux: $HOME/Android/Sdk
   export PATH="$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$PATH"
   ```

3. **Get the code and install dependencies:**

   ```sh
   git clone <repo-url> VirtualCloner
   cd VirtualCloner
   npm install
   ```

4. **Check the setup** (optional):

   ```sh
   npx react-native doctor
   ```

## Run the app

### 1. Connect a device or start an emulator

* **Physical phone (recommended for app copies):** enable *Developer options*
  → *USB debugging*, connect it by USB and accept the prompt on the phone.
  On **Xiaomi / Redmi / POCO** also enable *Install via USB* and *USB
  debugging (Security settings)*.
* **Emulator:** create one in Android Studio's *Device Manager* using a
  *Google APIs* system image (API 28 or newer).

Check that it is listed:

```sh
adb devices
```

### 2. Start Metro and install the app

In one terminal:

```sh
npm start
```

In a second terminal:

```sh
npm run android
```

This builds the debug app, installs it and opens it. Code changes in `src/`
reload instantly while Metro is running.

**Port 8081 already in use** (for example by another React Native project)?
Run both on another port:

```sh
npx react-native start --port 8088
npx react-native run-android --port 8088
```

**Faster builds while developing:** build only your phone's CPU architecture:

```sh
npx react-native run-android --port 8088 --extra-params "-PreactNativeArchitectures=arm64-v8a"
```

### 3. First use on the phone

1. On Android 17 debug builds, allow the **"nearby devices"** prompt. React
   Native's dev tools need it to reach Metro; release builds don't ask.
2. **Dashboard → Set up**, or just add an app: VirtualCloner explains the
   workspace, then Android shows its own work-profile setup screens.
3. **Apps → Add** next to an app (e.g. Blinkit). The copy is created
   immediately:
   * the first time, VirtualCloner asks you to allow it to install apps in its
     workspace (one switch, then press back);
   * Android asks you to confirm the install.
4. Tap **Open** on the dashboard to use the copy.

## Tests and checks

```sh
npm run typecheck   # TypeScript, strict mode
npm run lint        # ESLint
npm test            # Jest (native modules are mocked in tests)
```

## Build an APK / AAB

```sh
npm run build:android:debug     # android/app/build/outputs/apk/debug/app-debug.apk
npm run build:android:release   # APK in .../apk/release/, AAB in .../bundle/release/
```

Install a built APK on a connected phone with
`adb install -r android/app/build/outputs/apk/debug/app-debug.apk`.

Release builds are currently signed with the **debug keystore**
(`android/app/build.gradle`). Before publishing, create an upload key, add a
`release` signing config that reads it from `~/.gradle/gradle.properties`
(never commit it), and enroll in Play App Signing.

## How it works

```
VirtualCloner (personal profile)              VirtualCloner workspace (work profile)
  Open ───────── LauncherApps ──────────────▶ the copy (e.g. Blinkit)
  Create / Stop / Remove ── signed command ─▶ workspace screen: asks the user,
  ◀── app files + result over 127.0.0.1 ────  installs / stops / removes the copy
```

* VirtualCloner becomes the owner of a work profile that it creates, and of
  nothing else.
* Copies are opened directly with `LauncherApps`.
* Other actions open VirtualCloner's own workspace screen with a command
  signed by a secret only VirtualCloner holds. The app's install files and the
  result travel over a local socket on the phone; nothing leaves the device.

Details: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Project layout

```
App.tsx                          Providers, theme, storage init gate
src/
  screens/                       Dashboard, InstalledApps, InstanceList,
                                 InstanceDetails, Subscription, Settings
  components/                    Tile, StatusChip, InstanceCard, AppCard,
                                 RuntimeCard, Feedback (snackbar + dialogs),
                                 useRuntimeAction / useInstanceActions, ...
  theme/                         Material 3 theme from the wallpaper palette
  navigation/                    Stack + Material 3 bottom navigation
  services/                      AppScanner, CloneManager, Storage, Subscription
  database/                      Schema migrations and init
  store/cloneStore.ts            Zustand store
  specs/                         TurboModule codegen specs
android/app/src/main/java/com/virtualcloner/
  AppScannerModule.kt            Installed, launchable apps and icons
  CloneManagerModule.kt          Instances (SQLite) and runtime actions
  DeviceThemeModule.kt           Wallpaper colour palette
  WorkProfileRuntimeProvider.kt  Personal side: set up, open, create, stop, remove
  ProfileHomeActivity.kt         Workspace side: does the work, asks the user
  WorkspaceLink.kt               Signed commands
  WorkspaceSession.kt            Local session: app files and results
  WorkProfileAdminReceiver.kt, ProvisioningActivities.kt
docs/                            ARCHITECTURE, PERMISSIONS, RUNTIME_LIMITATIONS,
                                 screenshots/
```

## Troubleshooting

| Problem | Fix |
| --- | --- |
| App shows another project's screens, or "Unable to load script" | Another Metro is on port 8081. Use `--port 8088` for both `start` and `run-android`; for a phone on USB also run `adb reverse tcp:8088 tcp:8088`. |
| `INSTALL_FAILED_USER_RESTRICTED` on Xiaomi | Enable *Install via USB* in Developer options. |
| "This device already has a work profile…" | Another app (an employer's, Island, Shelter) owns the work profile. Remove it in Settings → Accounts → Work profile, or for one made by VirtualCloner: Settings → Remove workspace. |
| Copy won't open: "work apps are paused" | Turn work apps back on (quick-settings tile or the work tab in your launcher). |
| "Not completed" / "Permission needed" | A step was declined. Tap **Try again** and allow it. |

## Permissions

`INTERNET` (also used for the on-device session), a `<queries>` element for
launcher activities, a device-admin receiver for the work profile, and
`REQUEST_INSTALL_PACKAGES` / `REQUEST_DELETE_PACKAGES` for copies. No
`QUERY_ALL_PACKAGES`. Every prompt the user sees, and when:
[docs/PERMISSIONS.md](docs/PERMISSIONS.md).

## Not implemented yet

Sign-in and account deletion, Google Play Billing and server-side plan checks,
analytics and crash reporting, a hosted privacy policy, release signing, and
more than one copy per app (Android allows one work profile).
