package com.virtualcloner

import android.app.admin.DeviceAdminReceiver
import android.app.admin.DevicePolicyManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.PersistableBundle
import android.os.UserManager
import android.util.Log

/**
 * Device-admin receiver. VirtualCloner only ever becomes *profile owner of a
 * work profile it created*; it never asks to be device owner or to manage the
 * personal profile.
 */
class WorkProfileAdminReceiver : DeviceAdminReceiver() {
  override fun onProfileProvisioningComplete(context: Context, intent: Intent) {
    WorkProfileSetup.finalizeProfile(context, intent)
  }

  companion object {
    fun component(context: Context) = ComponentName(context, WorkProfileAdminReceiver::class.java)
  }
}

/** Work done inside the work profile. Idempotent; safe to run any time. */
object WorkProfileSetup {
  private const val TAG = "WorkProfileSetup"
  const val PROFILE_NAME = "VirtualCloner"
  const val LAUNCHER_ALIAS = "com.virtualcloner.LauncherAlias"
  const val WORKSPACE_ALIAS = "com.virtualcloner.WorkspaceLauncherAlias"

  /** [provisioningIntent] carries the pairing secret during provisioning. */
  fun finalizeProfile(context: Context, provisioningIntent: Intent? = null) {
    val dpm = context.getSystemService(DevicePolicyManager::class.java)
    if (!dpm.isProfileOwnerApp(context.packageName)) return
    val admin = WorkProfileAdminReceiver.component(context)

    dpm.setProfileName(admin, PROFILE_NAME)

    if (provisioningIntent != null) {
      val extras: PersistableBundle? =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
          provisioningIntent.getParcelableExtra(
            DevicePolicyManager.EXTRA_PROVISIONING_ADMIN_EXTRAS_BUNDLE,
            PersistableBundle::class.java,
          )
        } else {
          @Suppress("DEPRECATION")
          provisioningIntent.getParcelableExtra(DevicePolicyManager.EXTRA_PROVISIONING_ADMIN_EXTRAS_BUNDLE)
        }
      WorkspaceLink.adoptFromAdminExtras(context, extras)
    }

    // Managed profiles block sideloading by default; copying a non-system app
    // into the profile is an install by VirtualCloner (the user still confirms).
    try {
      dpm.clearUserRestriction(admin, UserManager.DISALLOW_INSTALL_UNKNOWN_SOURCES)
    } catch (e: SecurityException) {
      Log.w(TAG, "Could not clear install restriction", e)
    }

    // In the profile, the full app is replaced by the workspace entry
    // (ProfileHomeActivity), which the personal app opens with commands.
    setEnabled(context, LAUNCHER_ALIAS, false)
    setEnabled(context, WORKSPACE_ALIAS, true)

    dpm.setProfileEnabled(admin)
    Log.i(TAG, "Work profile finalized")
  }

  private fun setEnabled(context: Context, component: String, enabled: Boolean) {
    context.packageManager.setComponentEnabledSetting(
      ComponentName(context.packageName, component),
      if (enabled) PackageManager.COMPONENT_ENABLED_STATE_ENABLED else PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
      PackageManager.DONT_KILL_APP,
    )
  }
}

/** Re-applies profile setup after an app update or when the profile starts. */
class ProfileMaintenanceReceiver : android.content.BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    WorkProfileSetup.finalizeProfile(context)
  }
}
