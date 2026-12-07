package com.virtualcloner

import android.app.Activity
import android.app.AlertDialog
import android.app.PendingIntent
import android.app.admin.DevicePolicyManager
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.CrossProfileApps
import android.content.pm.PackageInstaller
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.util.Log
import android.view.Gravity
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import java.util.concurrent.Executors

/**
 * VirtualCloner inside its work profile ("VirtualCloner" with a briefcase badge).
 *
 * The personal app opens it through LauncherApps with a signed command in the
 * launch's source bounds ([WorkspaceLink]); details, the app's files and the
 * result travel over a loopback session ([WorkspaceSession]). It performs the
 * profile-owner operation, asks the user for anything Android requires (with
 * an explanation, and a retry if they decline), reports the outcome and
 * returns to the personal app. Opened without a command (launcher icon), it
 * re-applies profile setup and returns.
 */
class ProfileHomeActivity : Activity() {

  private lateinit var dpm: DevicePolicyManager
  private lateinit var admin: ComponentName
  private val io = Executors.newSingleThreadExecutor()
  private var statusReceiver: BroadcastReceiver? = null
  private var dialog: AlertDialog? = null
  @Volatile private var client: WorkspaceSession.Client? = null
  private var finished = false

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    if (savedInstanceState != null) return finish()
    dpm = getSystemService(DevicePolicyManager::class.java)
    admin = WorkProfileAdminReceiver.component(this)
    if (!dpm.isProfileOwnerApp(packageName)) return done()
    WorkProfileSetup.finalizeProfile(this)

    when (val command = WorkspaceLink.decode(this, intent.sourceBounds)) {
      null -> done()
      is WorkspaceLink.Command.Pair -> askPair(command.secret)
      is WorkspaceLink.Command.Signed -> start(command)
    }
  }

  // --- commands ------------------------------------------------------------

  private fun askPair(secret: ByteArray) {
    ask(
      title = "Connect VirtualCloner?",
      message = "Allow VirtualCloner to create, open and remove app copies in this workspace. " +
        "It can only manage this workspace, not your personal apps or data.",
      positive = "Allow",
      negative = "Deny",
      onNegative = { done() },
    ) {
      WorkspaceLink.markPaired(this, secret)
      done()
    }
  }

  private fun start(command: WorkspaceLink.Command.Signed) {
    Log.d(TAG, "command=${command.command} verified=${command.verified}")
    if (!command.verified) {
      if (command.command == WorkspaceLink.CMD_WIPE) {
        // A user who cannot reconnect must still be able to remove the workspace.
        return ask(
          "Remove the workspace?",
          "This deletes the VirtualCloner workspace and every app copy in it, including their data.",
          "Remove",
          onNegative = { done() },
        ) { wipe() }
      }
      return alert(
        "Not connected",
        "This request was not verified. Go back to VirtualCloner and tap Connect, then try again.",
      ) { done() }
    }
    val secret = WorkspaceLink.secret(this) ?: return done()
    showProgress("Connecting to VirtualCloner…")
    io.execute {
      val session = try {
        WorkspaceSession.Client.connect(command.port, secret)
      } catch (e: Exception) {
        Log.w(TAG, "Session failed", e)
        return@execute alert("Could not connect", "VirtualCloner did not answer. Open it and try again.") { done() }
      }
      client = session
      runOnUiThread {
        try {
          when (command.command) {
            WorkspaceLink.CMD_INSTALL -> install()
            WorkspaceLink.CMD_STOP -> stop()
            WorkspaceLink.CMD_REMOVE -> remove()
            WorkspaceLink.CMD_WIPE -> {
              client = null
              io.execute {
                session.reply(true, "Removing the workspace.")
                runOnUiThread { wipe() }
              }
            }
            else -> finishWith(false, "Unknown request.", "E_INVALID_ARGUMENT")
          }
        } catch (e: Exception) {
          Log.e(TAG, "Command failed", e)
          finishWith(false, e.message ?: e.javaClass.simpleName, "E_RUNTIME")
        }
      }
    }
  }

  private fun install() {
    val c = client ?: return
    val pkg = c.packageName
    val ready = "The isolated copy of ${c.label} is ready."
    if (isInstalledHere(pkg)) {
      if (dpm.isApplicationHidden(admin, pkg)) dpm.setApplicationHidden(admin, pkg, false)
      return finishWith(true, ready)
    }
    if (c.isSystem) {
      runCatching { dpm.enableSystemApp(admin, pkg) }
      if (isInstalledHere(pkg)) return finishWith(true, ready)
    }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      // Silent, but Android only allows it for profiles affiliated with a device owner.
      val ok = runCatching { dpm.installExistingPackage(admin, pkg) }.getOrDefault(false)
      if (ok && isInstalledHere(pkg)) return finishWith(true, ready)
    }
    if (!packageManager.canRequestPackageInstalls()) return askInstallPermission()
    sessionInstall()
  }

  /** Android requires the user to allow installs by VirtualCloner in the workspace (once). */
  private fun askInstallPermission() {
    val label = client?.label ?: return
    ask(
      title = "Allow VirtualCloner to create copies",
      message = "To create a separate copy of $label, Android needs your permission for VirtualCloner " +
        "to install apps in its workspace.\n\nOn the next screen, turn on \"Allow from this source\", " +
        "then press back. You only need to do this once.",
      positive = "Continue",
      negative = "Not now",
      onNegative = { installPermissionDenied() },
    ) {
      val settings = Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:$packageName"))
      try {
        @Suppress("DEPRECATION")
        startActivityForResult(settings, REQUEST_INSTALL_PERMISSION)
      } catch (e: Exception) {
        finishWith(false, "This phone does not let VirtualCloner request permission to install apps.", "E_NOT_AVAILABLE")
      }
    }
  }

  private fun installPermissionDenied() {
    val label = client?.label ?: return
    ask(
      title = "Permission needed",
      message = "Without permission to install apps, VirtualCloner cannot create a copy of $label.",
      positive = "Try again",
      negative = "Cancel",
      onNegative = {
        finishWith(false, "Permission to install apps was not allowed, so the copy of $label was not created.", "E_PERMISSION_DENIED")
      },
    ) { askInstallPermission() }
  }

  @Deprecated("Deprecated in Java")
  override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
    @Suppress("DEPRECATION")
    super.onActivityResult(requestCode, resultCode, data)
    if (requestCode == REQUEST_INSTALL_PERMISSION) {
      if (packageManager.canRequestPackageInstalls()) sessionInstall() else installPermissionDenied()
    }
  }

  private fun sessionInstall() {
    val c = client ?: return
    showProgress("Creating a copy of ${c.label}…")
    val installer = packageManager.packageInstaller
    io.execute {
      try {
        val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL)
        params.setAppPackageName(c.packageName)
        val sessionId = installer.createSession(params)
        installer.openSession(sessionId).use { session ->
          c.fetchFiles { name, size, stream ->
            session.openWrite(name, 0, size).use { out ->
              stream.copyTo(out)
              session.fsync(out)
            }
            stream.close()
          }
          session.commit(
            statusSender { status, message ->
              when (status) {
                PackageInstaller.STATUS_SUCCESS -> finishWith(true, "The isolated copy of ${c.label} is ready.")
                PackageInstaller.STATUS_FAILURE_ABORTED -> ask(
                  "Copy not created",
                  "Android needs your OK to install the copy of ${c.label} in the workspace.",
                  "Try again",
                  onNegative = { finishWith(false, "You cancelled creating the copy of ${c.label}.", "E_CANCELLED") },
                ) { sessionInstall() }
                else -> alert("Copy not created", message) { finishWith(false, message, "E_RUNTIME") }
              }
            },
          )
        }
      } catch (e: Exception) {
        Log.e(TAG, "Install failed for ${c.packageName}", e)
        val message = "Could not copy ${c.label}: ${e.message ?: e.javaClass.simpleName}"
        alert("Copy not created", message) { finishWith(false, message, "E_RUNTIME") }
      }
    }
  }

  /** Hiding a package makes Android kill its processes; unhiding restores it. */
  private fun stop() {
    val c = client ?: return
    if (!isInstalledHere(c.packageName)) {
      return finishWith(false, "The isolated copy is no longer installed in the workspace.", "E_NOT_INSTALLED")
    }
    dpm.setApplicationHidden(admin, c.packageName, true)
    dpm.setApplicationHidden(admin, c.packageName, false)
    finishWith(true, "Stopped the isolated copy of ${c.label}.")
  }

  private fun remove() {
    val c = client ?: return
    val pkg = c.packageName
    val hidden = dpm.isApplicationHidden(admin, pkg)
    if (!isInstalledHere(pkg) && !hidden) return finishWith(true, "No isolated copy to remove.")
    if (hidden) dpm.setApplicationHidden(admin, pkg, false)
    val removed = "Removed the isolated copy of ${c.label} and its data."
    if (c.isSystem) {
      // System apps cannot be uninstalled from a profile: erase data, then hide.
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
        dpm.clearApplicationUserData(admin, pkg, mainExecutor) { _, _ ->
          dpm.setApplicationHidden(admin, pkg, true)
          finishWith(true, removed)
        }
      } else {
        dpm.setApplicationHidden(admin, pkg, true)
        finishWith(true, removed)
      }
      return
    }
    showProgress("Removing the copy of ${c.label}…")
    packageManager.packageInstaller.uninstall(
      pkg,
      statusSender { status, message ->
        when (status) {
          PackageInstaller.STATUS_SUCCESS -> finishWith(true, removed)
          PackageInstaller.STATUS_FAILURE_ABORTED -> ask(
            "Copy not removed",
            "Android needs your OK to remove the copy of ${c.label} and its data.",
            "Try again",
            onNegative = { finishWith(false, "You cancelled removing the copy of ${c.label}.", "E_CANCELLED") },
          ) { remove() }
          else -> alert("Copy not removed", message) { finishWith(false, message, "E_RUNTIME") }
        }
      },
    )
  }

  private fun wipe() {
    finished = true
    @Suppress("DEPRECATION")
    dpm.wipeData(0)
    finish()
  }

  // --- helpers -------------------------------------------------------------

  private fun isInstalledHere(pkg: String): Boolean =
    try {
      packageManager.getPackageInfo(pkg, 0)
      true
    } catch (e: PackageManager.NameNotFoundException) {
      false
    }

  /** PackageInstaller result; shows Android's confirmation when it asks for one. */
  private fun statusSender(onDone: (status: Int, message: String) -> Unit): android.content.IntentSender {
    val action = "$packageName.INSTALL_STATUS.${System.nanoTime()}"
    val receiver = object : BroadcastReceiver() {
      override fun onReceive(context: Context, intent: Intent) {
        val status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)
        if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
          val confirm: Intent? =
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
              intent.getParcelableExtra(Intent.EXTRA_INTENT, Intent::class.java)
            } else {
              @Suppress("DEPRECATION")
              intent.getParcelableExtra(Intent.EXTRA_INTENT)
            }
          if (confirm != null) {
            startActivity(confirm)
          } else {
            onDone(PackageInstaller.STATUS_FAILURE, "Android did not show a confirmation.")
          }
          return
        }
        unregisterStatusReceiver()
        onDone(status, intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE) ?: "Android reported an error ($status).")
      }
    }
    unregisterStatusReceiver()
    statusReceiver = receiver
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      registerReceiver(receiver, IntentFilter(action), RECEIVER_NOT_EXPORTED)
    } else {
      @Suppress("UnspecifiedRegisterReceiverFlag")
      registerReceiver(receiver, IntentFilter(action))
    }
    val flags = PendingIntent.FLAG_UPDATE_CURRENT or
      (if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) PendingIntent.FLAG_MUTABLE else 0)
    return PendingIntent.getBroadcast(this, 0, Intent(action).setPackage(packageName), flags).intentSender
  }

  private fun unregisterStatusReceiver() {
    statusReceiver?.let { runCatching { unregisterReceiver(it) } }
    statusReceiver = null
  }

  private fun ask(
    title: String,
    message: String,
    positive: String,
    negative: String = "Cancel",
    onNegative: () -> Unit,
    onPositive: () -> Unit,
  ) = showDialog {
    it.setTitle(title)
      .setMessage(message)
      .setPositiveButton(positive) { _, _ -> onPositive() }
      .setNegativeButton(negative) { _, _ -> onNegative() }
  }

  private fun alert(title: String, message: String, onOk: () -> Unit) = showDialog {
    it.setTitle(title).setMessage(message).setPositiveButton("OK") { _, _ -> onOk() }
  }

  private fun showProgress(text: String) = showDialog {
    val pad = (24 * resources.displayMetrics.density).toInt()
    it.setView(
      LinearLayout(this).apply {
        orientation = LinearLayout.HORIZONTAL
        gravity = Gravity.CENTER_VERTICAL
        setPadding(pad, pad, pad, pad)
        addView(ProgressBar(context))
        addView(
          TextView(context).apply {
            this.text = text
            setPadding(pad, 0, 0, 0)
          },
        )
      },
    )
  }

  private fun showDialog(build: (AlertDialog.Builder) -> AlertDialog.Builder) {
    runOnUiThread {
      if (isFinishing || finished) return@runOnUiThread
      dialog?.dismiss()
      dialog = build(AlertDialog.Builder(this, dialogTheme()).setCancelable(false)).show()
    }
  }

  private fun dialogTheme(): Int {
    val night = (resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES
    return if (night) android.R.style.Theme_DeviceDefault_Dialog_Alert else android.R.style.Theme_DeviceDefault_Light_Dialog_Alert
  }

  /** Reports the outcome to the personal app, then returns there. */
  private fun finishWith(success: Boolean, message: String, code: String? = null) {
    val c = client
    client = null
    if (c != null) io.execute { c.reply(success, message, code) }
    done()
  }

  /** Returns to the personal VirtualCloner app. */
  private fun done() {
    runOnUiThread {
      if (finished) return@runOnUiThread
      finished = true
      dialog?.dismiss()
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
        val cpa = getSystemService(CrossProfileApps::class.java)
        cpa.targetUserProfiles.firstOrNull()?.let { personal ->
          try {
            cpa.startMainActivity(ComponentName(packageName, WorkProfileSetup.LAUNCHER_ALIAS), personal)
          } catch (e: SecurityException) {
            Log.w(TAG, "Could not return to personal app", e)
          }
        }
      }
      finish()
    }
  }

  override fun onDestroy() {
    dialog?.dismiss()
    unregisterStatusReceiver()
    client?.let { c -> io.execute { c.reply(false, "The workspace closed before finishing.", "E_CANCELLED") } }
    client = null
    io.shutdown()
    super.onDestroy()
  }

  companion object {
    private const val TAG = "Workspace"
    private const val REQUEST_INSTALL_PERMISSION = 0x5701
  }
}
