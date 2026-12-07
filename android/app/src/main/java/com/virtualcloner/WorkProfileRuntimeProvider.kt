package com.virtualcloner

import android.app.Activity
import android.app.Application
import android.app.admin.DevicePolicyManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.CrossProfileApps
import android.content.pm.LauncherApps
import android.content.pm.PackageManager
import android.graphics.Rect
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.os.UserHandle
import android.util.Log
import java.io.File

/**
 * Runs app copies in an Android work profile owned by VirtualCloner.
 *
 * Public Android Enterprise APIs only. Each app can have at most ONE copy (one
 * work profile per device).
 *
 * - Launch: the personal app starts the copy itself with LauncherApps.
 * - Create / stop / remove / wipe: the personal app opens VirtualCloner's
 *   workspace entry in the profile with a signed command ([WorkspaceLink]).
 *   The workspace does the work, asks the user for anything Android requires,
 *   and comes back. The outcome is then observed here (copy visible or not,
 *   profile present or not), because no data can travel back on every OEM.
 */
class WorkProfileRuntimeProvider(
  private val context: Context,
  private val foregroundActivity: () -> Activity?,
) : RuntimeProvider {

  override val runtimeType: String = RUNTIME_TYPE

  private val pm: PackageManager = context.packageManager
  private val dpm: DevicePolicyManager = context.getSystemService(DevicePolicyManager::class.java)
  private val launcherApps: LauncherApps = context.getSystemService(LauncherApps::class.java)
  private val main = Handler(Looper.getMainLooper())

  override fun status(): RuntimeStatus {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) {
      return RuntimeStatus(RuntimeState.UNSUPPORTED, "Isolated copies need Android 9 or newer.")
    }
    if (!pm.hasSystemFeature(PackageManager.FEATURE_MANAGED_USERS)) {
      return RuntimeStatus(RuntimeState.UNSUPPORTED, "This device does not support work profiles.")
    }
    val profile = ourProfile()
    if (profile != null) {
      return if (isPaired(profile)) {
        RuntimeStatus(
          RuntimeState.READY,
          "Isolated workspace is ready. Each app can have one isolated copy with its own data and accounts.",
        )
      } else {
        RuntimeStatus(
          RuntimeState.NEEDS_REPAIR,
          "Your isolated workspace exists but is not connected to VirtualCloner yet. Tap Connect and allow it. " +
            "Your copies are not affected.",
        )
      }
    }
    if (dpm.isProvisioningAllowed(DevicePolicyManager.ACTION_PROVISION_MANAGED_PROFILE)) {
      return RuntimeStatus(
        RuntimeState.NOT_SET_UP,
        "Set up an isolated workspace (an Android work profile) to run a second, independent copy of an app.",
      )
    }
    return RuntimeStatus(
      RuntimeState.BLOCKED,
      "This device already has a work profile managed by another app, or new work profiles are not allowed. " +
        "Android allows only one work profile.",
    )
  }

  override fun setUp(callback: RuntimeCallback) {
    when (status().state) {
      RuntimeState.NEEDS_REPAIR -> return pair(callback)
      RuntimeState.NOT_SET_UP -> Unit
      else -> return callback(stateResult())
    }
    // A new profile gets a new secret through provisioning, so it is paired without a prompt.
    val secret = WorkspaceLink.newSecret(context)
    val intent = Intent(DevicePolicyManager.ACTION_PROVISION_MANAGED_PROFILE)
      .putExtra(
        DevicePolicyManager.EXTRA_PROVISIONING_DEVICE_ADMIN_COMPONENT_NAME,
        WorkProfileAdminReceiver.component(context),
      )
      .putExtra(DevicePolicyManager.EXTRA_PROVISIONING_ADMIN_EXTRAS_BUNDLE, WorkspaceLink.adminExtras(secret))
    @Suppress("DEPRECATION")
    intent.putExtra(DevicePolicyManager.EXTRA_PROVISIONING_SKIP_ENCRYPTION, true)

    main.post {
      ResultProxyActivity.start(foregroundActivity() ?: context, intent) { resultCode, _ ->
        if (resultCode != Activity.RESULT_OK && ourProfile() == null) {
          callback(
            RuntimeResult(
              false,
              "Workspace setup was cancelled. VirtualCloner needs the workspace to keep app copies separate.",
              runtimeType,
              "E_CANCELLED",
            ),
          )
        } else {
          waitFor(SETUP_TIMEOUT_MS, { status().state == RuntimeState.READY }) { ready ->
            when {
              ready -> callback(RuntimeResult(true, "Isolated workspace is ready.", runtimeType))
              ourProfile() != null -> pair(callback)
              else -> callback(RuntimeResult(false, "The workspace was not created.", runtimeType, "E_RUNTIME"))
            }
          }
        }
      }
    }
  }

  /** Asks the workspace to accept our secret; the user allows it there. */
  private fun pair(callback: RuntimeCallback) {
    val profile = ourProfile() ?: return callback(stateResult())
    hop(profile, WorkspaceLink.CMD_PAIR, null, PAIR_TIMEOUT_MS, { isPaired(profile) }) { out ->
      callback(
        when {
          out.conditionMet -> RuntimeResult(true, "Connected to the isolated workspace.", runtimeType)
          !out.opened -> notOpened()
          else -> RuntimeResult(
            false,
            "VirtualCloner was not allowed to connect to its workspace. It needs this to create and manage app copies.",
            runtimeType,
            "E_DENIED",
          )
        },
      )
    }
  }

  override fun tearDown(callback: RuntimeCallback) {
    val profile = ourProfile()
      ?: return callback(RuntimeResult(true, "There is no VirtualCloner workspace to remove.", runtimeType))
    hop(profile, WorkspaceLink.CMD_WIPE, request(""), WIPE_TIMEOUT_MS, { ourProfile() == null }, waitForCondition = true) { out ->
      callback(
        when {
          out.conditionMet -> RuntimeResult(true, "Removed the isolated workspace and every copy in it.", runtimeType)
          !out.opened -> notOpened()
          else -> RuntimeResult(false, "The workspace was not removed.", runtimeType, "E_DENIED")
        },
      )
    }
  }

  override fun prepare(target: RuntimeTarget, callback: RuntimeCallback) {
    val profile = readyProfile() ?: return callback(stateResult())
    val name = label(target.packageName)
      ?: return callback(RuntimeResult(false, "${target.packageName} is not installed.", runtimeType, "E_APP_NOT_LAUNCHABLE"))
    if (copyActivity(target.packageName, profile) != null) {
      return callback(RuntimeResult(true, "The isolated copy of $name is ready.", runtimeType))
    }
    val req = request(target.packageName)
      ?: return callback(RuntimeResult(false, "${target.packageName} is not installed.", runtimeType, "E_APP_NOT_LAUNCHABLE"))
    hop(profile, WorkspaceLink.CMD_INSTALL, req, INSTALL_TIMEOUT_MS, { copyActivity(target.packageName, profile) != null }) { out ->
      callback(
        out.session?.toRuntime() ?: when {
          out.conditionMet -> RuntimeResult(true, "The isolated copy of $name is ready.", runtimeType)
          !out.opened -> notOpened()
          else -> RuntimeResult(false, "The copy of $name was not created.", runtimeType, "E_CANCELLED")
        },
      )
    }
  }

  override fun launch(target: RuntimeTarget, callback: RuntimeCallback) {
    val profile = readyProfile() ?: return callback(stateResult())
    val component = copyActivity(target.packageName, profile)
      ?: return callback(notInstalled())
    main.post {
      try {
        launcherApps.startMainActivity(component, profile, null, null)
        callback(RuntimeResult(true, "Opened the isolated copy.", runtimeType))
      } catch (e: Exception) {
        Log.w(TAG, "Launch failed", e)
        callback(
          RuntimeResult(
            false,
            "Android did not open the copy. If work apps are paused, turn them on and try again.",
            runtimeType,
            "E_RUNTIME",
          ),
        )
      }
    }
  }

  override fun stop(target: RuntimeTarget, callback: RuntimeCallback) {
    val profile = readyProfile() ?: return callback(stateResult())
    if (copyActivity(target.packageName, profile) == null) return callback(notInstalled())
    val req = request(target.packageName) ?: request("")!!.copy(packageName = target.packageName)
    hop(profile, WorkspaceLink.CMD_STOP, req, STOP_TIMEOUT_MS, null) { out ->
      callback(
        out.session?.toRuntime()
          ?: if (out.opened) RuntimeResult(false, "The workspace did not confirm that the copy stopped.", runtimeType, "E_RUNTIME") else notOpened(),
      )
    }
  }

  override fun remove(target: RuntimeTarget, callback: RuntimeCallback) {
    val profile = ourProfile()
    if (profile == null || copyActivity(target.packageName, profile) == null) {
      // Workspace or copy already gone.
      return callback(RuntimeResult(true, "No isolated copy to remove.", runtimeType))
    }
    if (!isPaired(profile)) return callback(stateResult())
    // The original app may already be uninstalled; the copy can still be removed by name.
    val req = request(target.packageName) ?: request("")!!.copy(packageName = target.packageName, label = "the app")
    hop(profile, WorkspaceLink.CMD_REMOVE, req, INSTALL_TIMEOUT_MS, { copyActivity(target.packageName, profile) == null }) { out ->
      callback(
        out.session?.toRuntime() ?: when {
          out.conditionMet -> RuntimeResult(true, "Removed the isolated copy and its data.", runtimeType)
          !out.opened -> notOpened()
          else -> RuntimeResult(false, "The isolated copy was not removed.", runtimeType, "E_CANCELLED")
        },
      )
    }
  }

  // --- workspace round trip ------------------------------------------------

  private class HopOutcome(
    /** The workspace actually opened. */
    val opened: Boolean,
    /** The observable condition held when the round trip ended. */
    val conditionMet: Boolean,
    /** What the workspace reported over the session, if it got that far. */
    val session: WorkspaceSession.Result?,
  )

  /**
   * Opens the workspace with a signed [command] (and a session serving
   * [request]), then waits for the workspace's report, for [condition] to hold,
   * for the user to be back in VirtualCloner, or for time to run out.
   * Call off the main thread (it binds a socket).
   */
  private fun hop(
    profile: UserHandle,
    command: Int,
    request: WorkspaceSession.Request?,
    timeoutMs: Long,
    condition: (() -> Boolean)?,
    waitForCondition: Boolean = false,
    onResult: (HopOutcome) -> Unit,
  ) {
    val secret = WorkspaceLink.ensureSecret(context)
    val reportedRef = java.util.concurrent.atomic.AtomicReference<WorkspaceSession.Result?>(null)
    val server = request?.let { WorkspaceSession.Server(secret, it) { result -> if (result != null) reportedRef.set(result) } }
    val rect: Rect =
      if (command == WorkspaceLink.CMD_PAIR) WorkspaceLink.pairRect(secret)
      else WorkspaceLink.commandRect(context, command, server?.port ?: 0)
    server?.start()

    main.post {
      val app = context.applicationContext as Application
      var left = false
      var returnedAt = 0L
      val watcher = object : Application.ActivityLifecycleCallbacks {
        override fun onActivityPaused(activity: Activity) {
          left = true
        }

        override fun onActivityResumed(activity: Activity) {
          if (left && activity !is ResultProxyActivity) returnedAt = SystemClock.uptimeMillis()
        }

        override fun onActivityCreated(activity: Activity, savedInstanceState: Bundle?) = Unit
        override fun onActivityStarted(activity: Activity) = Unit
        override fun onActivityStopped(activity: Activity) = Unit
        override fun onActivitySaveInstanceState(activity: Activity, outState: Bundle) = Unit
        override fun onActivityDestroyed(activity: Activity) = Unit
      }
      app.registerActivityLifecycleCallbacks(watcher)
      val startedAt = SystemClock.uptimeMillis()
      var finished = false
      fun finish(opened: Boolean) {
        if (finished) return
        finished = true
        app.unregisterActivityLifecycleCallbacks(watcher)
        server?.close()
        onResult(HopOutcome(opened, condition?.invoke() ?: false, reportedRef.get()))
      }

      try {
        launcherApps.startMainActivity(
          ComponentName(context.packageName, WorkProfileSetup.WORKSPACE_ALIAS),
          profile,
          rect,
          null,
        )
      } catch (e: Exception) {
        Log.w(TAG, "Could not open the workspace", e)
        return@post finish(false)
      }

      fun poll() {
        if (finished) return
        val now = SystemClock.uptimeMillis()
        val conditionMet = condition?.invoke() ?: false
        when {
          reportedRef.get() != null && (!waitForCondition || conditionMet) -> finish(true)
          conditionMet -> finish(true)
          !left && now - startedAt > OPEN_TIMEOUT_MS -> finish(false)
          returnedAt > 0 && now - returnedAt > RETURN_GRACE_MS && !waitForCondition -> finish(true)
          now - startedAt > timeoutMs -> finish(left)
          else -> main.postDelayed(::poll, POLL_MS)
        }
      }
      main.postDelayed(::poll, POLL_MS)
    }
  }

  /** Session payload for [packageName]: its label and installed files. Null if not installed here. */
  private fun request(packageName: String): WorkspaceSession.Request? {
    if (packageName.isEmpty()) return WorkspaceSession.Request("", "", false, emptyList())
    val info = try {
      pm.getApplicationInfo(packageName, 0)
    } catch (e: PackageManager.NameNotFoundException) {
      return null
    }
    val files = buildList {
      info.sourceDir?.let { add(File(it)) }
      info.splitSourceDirs?.forEach { add(File(it)) }
    }
    return WorkspaceSession.Request(
      packageName,
      pm.getApplicationLabel(info).toString(),
      (info.flags and ApplicationInfo.FLAG_SYSTEM) != 0,
      files,
    )
  }

  private fun WorkspaceSession.Result.toRuntime() = RuntimeResult(success, message, runtimeType, code)

  private fun waitFor(remainingMs: Long, condition: () -> Boolean, onDone: (Boolean) -> Unit) {
    if (condition()) return onDone(true)
    if (remainingMs <= 0) return onDone(false)
    main.postDelayed({ waitFor(remainingMs - POLL_MS, condition, onDone) }, POLL_MS)
  }

  // --- state -----------------------------------------------------------------

  /** The work profile in which VirtualCloner is installed (the one it owns). */
  private fun ourProfile(): UserHandle? =
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      context.getSystemService(CrossProfileApps::class.java).targetUserProfiles.firstOrNull()
    } else {
      null
    }

  private fun readyProfile(): UserHandle? = ourProfile()?.takeIf { isPaired(it) }

  private fun isPaired(profile: UserHandle): Boolean =
    WorkspaceLink.hasSecret(context) &&
      try {
        launcherApps.isActivityEnabled(ComponentName(context.packageName, WorkspaceLink.MARKER), profile)
      } catch (e: Exception) {
        Log.w(TAG, "Pairing check failed", e)
        false
      }

  /** The copy's launcher activity in the profile, or null if there is no (visible) copy. */
  private fun copyActivity(packageName: String, profile: UserHandle): ComponentName? =
    try {
      launcherApps.getActivityList(packageName, profile).firstOrNull()?.componentName
    } catch (e: Exception) {
      null
    }

  private fun label(packageName: String): String? =
    try {
      pm.getApplicationLabel(pm.getApplicationInfo(packageName, 0)).toString()
    } catch (e: PackageManager.NameNotFoundException) {
      null
    }

  private fun stateResult(): RuntimeResult {
    val s = status()
    return RuntimeResult(s.state == RuntimeState.READY, s.message, runtimeType, if (s.state == RuntimeState.READY) null else "E_NOT_AVAILABLE")
  }

  private fun notInstalled() =
    RuntimeResult(false, "The isolated copy is no longer installed in the workspace.", runtimeType, "E_NOT_INSTALLED")

  private fun notOpened() =
    RuntimeResult(
      false,
      "Android did not open the workspace. If work apps are paused, turn them on and try again.",
      runtimeType,
      "E_RUNTIME",
    )

  companion object {
    const val RUNTIME_TYPE = "WORK_PROFILE"
    private const val TAG = "WorkProfileRuntime"
    private const val SETUP_TIMEOUT_MS = 30_000L
    private const val PAIR_TIMEOUT_MS = 120_000L
    private const val INSTALL_TIMEOUT_MS = 300_000L
    private const val STOP_TIMEOUT_MS = 15_000L
    private const val WIPE_TIMEOUT_MS = 60_000L
    private const val OPEN_TIMEOUT_MS = 6_000L
    private const val RETURN_GRACE_MS = 1_500L
    private const val POLL_MS = 400L
  }
}

object RuntimeProviders {
  fun create(context: Context, foregroundActivity: () -> Activity?): RuntimeProvider =
    WorkProfileRuntimeProvider(context, foregroundActivity)
}
