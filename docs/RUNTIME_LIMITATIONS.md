# Runtime: isolated copies in an Android work profile

## What it does

VirtualCloner runs a second, independent copy of an installed app inside an
**Android work profile** that VirtualCloner creates and owns. The copy has its
own app data, its own signed-in accounts and its own launcher icon (with a
briefcase badge). This uses only public Android Enterprise APIs: the system
provisioning flow, profile-owner policies and `LauncherApps`.

| Operation | How |
| --- | --- |
| Set up | `ACTION_PROVISION_MANAGED_PROFILE`; Android shows its own consent screens. VirtualCloner becomes profile owner of that profile only. |
| Prepare (create copy) | System app: `enableSystemApp`. Other apps: `installExistingPackage` where Android allows it, otherwise a `PackageInstaller` session in the profile using the app's installed APKs. Android asks the user to confirm. |
| Launch | `LauncherApps.startMainActivity` on the copy, from the VirtualCloner app. |
| Stop | Hide + unhide the package, which makes Android kill its processes. |
| Remove copy | Uninstall from the profile (user confirms), or for system apps clear its data and hide it. |
| Remove workspace | `wipeData` from inside the profile deletes the profile and every copy. |

Copies are opened directly from VirtualCloner with `LauncherApps`. Other
commands open VirtualCloner's workspace entry in the profile with a command
signed by a shared secret; the app's files and the result travel over a
loopback socket authenticated with the same secret (see ARCHITECTURE.md).
The workspace refuses unsigned commands, except removing the workspace after
the user confirms it on screen.

## Hard limits (by Android design)

* **One copy per app.** Android allows one work profile per device. An app
  can have a second copy, not a third. Extra instance records of the same app
  stay "Record only".
* **Android 9+ and work-profile support required.** Some devices (and many
  Android Go devices) lack `FEATURE_MANAGED_USERS`.
* **Only one work profile.** If an employer or another app (Shelter, Island,
  ...) already has one, VirtualCloner cannot create its own (state `BLOCKED`).
* **User confirmation.** Installing a non-system app into the profile and
  removing it show Android's install/uninstall dialogs. The first install may
  also ask to allow "Install unknown apps" for VirtualCloner (work).
* **Updates.** Copies installed from APK are not updated by the Play Store
  unless Play is available in the work profile. Prepare the copy again after
  updating the original app.
* **Xiaomi / HyperOS Autostart.** Background broadcasts to VirtualCloner are
  blocked unless the user enables Autostart for it. VirtualCloner therefore
  re-applies its profile setup only from activities (Reconnect, the work
  "VirtualCloner" icon), never relying on broadcasts alone.
* **"Work apps" pause.** If the user pauses work apps, copies cannot run until
  resumed; Android shows its own prompt.
* **App compatibility is per app.** Apps that bind accounts to the device,
  check Play Integrity, or refuse to run in work profiles may fail. This must
  be measured, not assumed.

## Not used, on purpose

Process injection, hooking, virtual app containers that run other apps' code
inside VirtualCloner, signature spoofing and any security bypass. These are
prohibited by the project spec and by Google Play policy.

## Compatibility report

Record real results here. Do not claim support for an app until it has a
**Pass** on a physical device.

| Device / Android | App | Prepare | Launch | Separate data | Notes |
| --- | --- | --- | --- | --- | --- |
| Emulator arm64, Android 17 (API 37) | (workspace) | n/a | n/a | n/a | Runtime detected as `NOT_SET_UP`; Android provisioning flow starts and reaches its consent screen. Rest pending. |
| Xiaomi 2406ERN9CI, HyperOS / Android 16 (API 36) | (workspace) | n/a | n/a | n/a | **Fail: no command channel.** Provisioning succeeds (VirtualCloner is profile owner, setup runs in the profile), but the profile owner's cross-profile intent filter never takes effect: `am start` of the command action from the personal side is "unable to resolve". The default work→personal dial forwarding doesn't resolve either. `CrossProfileApps` consent is not offered to a profile-owner app (`canRequestInteractAcrossProfiles=false`). Reaching the profile with `CrossProfileApps.startMainActivity` works, but that call cannot carry a command. Prepare/Launch cannot run on this device with the current design. |
| Xiaomi 2406ERN9CI, HyperOS / Android 16 (API 36), LauncherApps + loopback design | (workspace) | pending | pending | pending | Pairing works (Allow dialog, marker visible to the personal app). Signed command reaches the workspace and verifies; the session connects and the workspace asks for the install permission. Install, launch, stop and remove not yet confirmed. |

## Release checklist for this runtime

* Google Play: review the Device Policy / Android Enterprise and
  `REQUEST_INSTALL_PACKAGES` policies and complete any declarations.
* Test set up, prepare, launch, stop, remove and workspace removal on at least
  one Pixel and one Samsung device on Android 12, 14 and the latest version.
