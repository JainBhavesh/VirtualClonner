# Android permissions and visibility

| Declaration | Why | Notes |
| --- | --- | --- |
| `INTERNET` | Metro dev server (debug); HTTPS to Supabase (future) | Normal permission, no prompt. Cleartext only in debug builds. |
| `<queries>` `MAIN` + `LAUNCHER` intent | Lets `AppScannerModule` see apps with a launcher icon on Android 11+ | No Play declaration needed. |
| `REQUEST_INSTALL_PACKAGES` | Copy a non-system app into the VirtualCloner work profile | Used only inside that profile; Android asks the user to confirm. **Play-restricted: needs a policy declaration.** |
| `REQUEST_DELETE_PACKAGES` | Remove a copy from the work profile | User confirms. |
| Device admin receiver (`BIND_DEVICE_ADMIN`, `res/xml/device_admin.xml`) | Required to be profile owner of the work profile VirtualCloner creates | Never device owner; no policies over the personal profile. |
| `uses-feature android.software.managed_users` (not required) | Work-profile runtime | App still installs on devices without it; the runtime reports `UNSUPPORTED`. |

## Debug builds only

React Native's debug library (`react-android-*-debug`) merges two extra
permissions into **debug** builds: `ACCESS_LOCAL_NETWORK` (Android 17 shows
a "nearby devices" prompt; needed to reach Metro) and `SYSTEM_ALERT_WINDOW`
(dev overlays). Release builds do not include them. Allow the prompt when
developing; never add them to `src/main/AndroidManifest.xml`.

## Inside the work profile

When the profile is created, VirtualCloner (as profile owner):

* names the profile "VirtualCloner",
* stores a pairing secret (from provisioning, or after the user taps Allow in the workspace) and only acts on commands signed with it,
* clears `DISALLOW_INSTALL_UNKNOWN_SOURCES` in that profile only, so copies can be installed,
* replaces its own launcher icon in that profile with a small "workspace" entry.

## What the user is asked, and when

All prompts appear over VirtualCloner and return to it; the user never has to
find a Settings page on their own.

| When | Prompt | If declined |
| --- | --- | --- |
| Set up | Android's work-profile setup screens | "Not completed" dialog with Try again |
| Existing workspace not paired | VirtualCloner "Connect VirtualCloner?" (Allow / Deny) | "Permission needed" dialog with Try again |
| First copy of a non-system app | VirtualCloner explains, then opens Android's "Install unknown apps" toggle for VirtualCloner (work) | Workspace explains and offers Try again; app shows "Permission needed" with Try again |
| Each copy | Android's install confirmation | Workspace offers Try again; app shows "Not completed" with Try again |
| Removing a copy | Android's uninstall confirmation | Same as above |

The loopback session (`127.0.0.1`, random port, per command) uses the
`INTERNET` permission already declared; no data leaves the device.

## Deliberately not requested

* **`QUERY_ALL_PACKAGES`**: restricted by Google Play. The launcher-intent
  query is enough to list apps a user can open.
* Storage, accounts, accessibility, usage stats: not needed.

## Data handling

* `android:allowBackup="false"`: instance metadata is excluded from backups.
* Instance directories live in app-private internal storage.
* Data of isolated copies lives in the work profile and belongs to those apps;
  VirtualCloner does not read it.
