package com.virtualcloner

import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.content.pm.ResolveInfo
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.drawable.BitmapDrawable
import android.graphics.drawable.Drawable
import android.os.Build
import android.util.Base64
import android.util.Log
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.WritableMap
import com.virtualcloner.specs.NativeAppScannerSpec
import java.io.ByteArrayOutputStream
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors

/**
 * Discovers launchable apps visible to VirtualCloner.
 *
 * Visibility on Android 11+ is limited to what the manifest <queries> element
 * declares (MAIN/LAUNCHER intent). QUERY_ALL_PACKAGES is deliberately not used.
 */
class AppScannerModule(reactContext: ReactApplicationContext) :
  NativeAppScannerSpec(reactContext) {

  private val executor: ExecutorService = Executors.newSingleThreadExecutor()

  override fun getName(): String = NAME

  override fun getInstalledApps(includeIcons: Boolean, promise: Promise) {
    executor.execute {
      try {
        val pm = reactApplicationContext.packageManager
        val ownPackage = reactApplicationContext.packageName
        val seen = HashSet<String>()
        val apps = queryLauncherActivities(pm)
          .filter { it.activityInfo != null }
          .filter { it.activityInfo.packageName != ownPackage }
          .filter { seen.add(it.activityInfo.packageName) }
          .map { ri -> AppEntry(ri, ri.loadLabel(pm)?.toString()?.trim().orEmpty()) }
          .sortedBy { it.label.lowercase() }

        val result = Arguments.createArray()
        for (entry in apps) {
          result.pushMap(toMap(pm, entry, includeIcons))
        }
        promise.resolve(result)
      } catch (e: Exception) {
        Log.e(TAG, "App scan failed", e)
        promise.reject("E_SCAN_FAILED", "Could not read installed applications: ${e.message}", e)
      }
    }
  }

  override fun isPackageLaunchable(packageName: String, promise: Promise) {
    executor.execute {
      try {
        promise.resolve(isLaunchable(reactApplicationContext.packageManager, packageName))
      } catch (e: Exception) {
        promise.reject("E_SCAN_FAILED", e.message, e)
      }
    }
  }

  override fun invalidate() {
    executor.shutdownNow()
    super.invalidate()
  }

  private data class AppEntry(val info: ResolveInfo, val label: String)

  private fun toMap(pm: PackageManager, entry: AppEntry, includeIcons: Boolean): WritableMap {
    val activity = entry.info.activityInfo
    val appInfo = activity.applicationInfo
    val map = Arguments.createMap()
    map.putString("packageName", activity.packageName)
    map.putString("appName", entry.label.ifEmpty { activity.packageName })
    map.putBoolean(
      "isSystemApp",
      appInfo != null && (appInfo.flags and ApplicationInfo.FLAG_SYSTEM) != 0,
    )
    map.putString("versionName", versionNameOf(pm, activity.packageName))
    if (includeIcons) {
      map.putString("icon", iconDataUri(pm, entry.info))
    } else {
      map.putNull("icon")
    }
    return map
  }

  private fun versionNameOf(pm: PackageManager, packageName: String): String? =
    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        pm.getPackageInfo(packageName, PackageManager.PackageInfoFlags.of(0)).versionName
      } else {
        @Suppress("DEPRECATION")
        pm.getPackageInfo(packageName, 0).versionName
      }
    } catch (e: PackageManager.NameNotFoundException) {
      null
    }

  private fun iconDataUri(pm: PackageManager, info: ResolveInfo): String? =
    try {
      val bitmap = drawableToBitmap(info.loadIcon(pm), ICON_SIZE_PX)
      val out = ByteArrayOutputStream()
      bitmap.compress(Bitmap.CompressFormat.PNG, 100, out)
      bitmap.recycle()
      "data:image/png;base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
    } catch (e: Exception) {
      Log.w(TAG, "Icon render failed for ${info.activityInfo?.packageName}", e)
      null
    }

  private fun drawableToBitmap(drawable: Drawable, size: Int): Bitmap {
    if (drawable is BitmapDrawable && drawable.bitmap != null) {
      return Bitmap.createScaledBitmap(drawable.bitmap, size, size, true)
    }
    val bitmap = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(bitmap)
    drawable.setBounds(0, 0, size, size)
    drawable.draw(canvas)
    return bitmap
  }

  companion object {
    const val NAME = "AppScanner"
    private const val TAG = "AppScanner"
    private const val ICON_SIZE_PX = 96

    private fun launcherIntent(): Intent =
      Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)

    fun queryLauncherActivities(pm: PackageManager): List<ResolveInfo> =
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        pm.queryIntentActivities(launcherIntent(), PackageManager.ResolveInfoFlags.of(0))
      } else {
        @Suppress("DEPRECATION")
        pm.queryIntentActivities(launcherIntent(), 0)
      }

    fun isLaunchable(pm: PackageManager, packageName: String): Boolean =
      packageName.isNotBlank() && pm.getLaunchIntentForPackage(packageName) != null
  }
}
