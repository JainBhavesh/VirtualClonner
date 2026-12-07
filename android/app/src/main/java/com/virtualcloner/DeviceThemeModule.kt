package com.virtualcloner

import android.os.Build
import com.facebook.react.BaseReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.module.model.ReactModuleInfo
import com.facebook.react.module.model.ReactModuleInfoProvider
import com.virtualcloner.specs.NativeDeviceThemeSpec
import org.json.JSONObject

/**
 * Exposes Android 12+ dynamic ("Material You") tonal palettes, derived by the
 * system from the user's wallpaper, so the app can match the device's colors.
 */
class DeviceThemeModule(reactContext: ReactApplicationContext) : NativeDeviceThemeSpec(reactContext) {

  override fun getName(): String = NAME

  /** JSON {"accent1": {"0": "#rrggbb", "10": ..., "1000": ...}, ...}, or "" before Android 12. */
  override fun getPaletteJson(): String {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return ""
    val res = reactApplicationContext.resources
    val json = JSONObject()
    for ((name, ids) in PALETTES) {
      val tones = JSONObject()
      TONES.forEachIndexed { i, tone ->
        tones.put(tone.toString(), String.format("#%06X", 0xFFFFFF and res.getColor(ids[i], null)))
      }
      json.put(name, tones)
    }
    return json.toString()
  }

  companion object {
    const val NAME = "DeviceTheme"
    private val TONES = intArrayOf(0, 10, 50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 1000)

    private val PALETTES: Map<String, IntArray> =
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) {
        emptyMap()
      } else {
        mapOf(
          "accent1" to intArrayOf(
            android.R.color.system_accent1_0, android.R.color.system_accent1_10, android.R.color.system_accent1_50,
            android.R.color.system_accent1_100, android.R.color.system_accent1_200, android.R.color.system_accent1_300,
            android.R.color.system_accent1_400, android.R.color.system_accent1_500, android.R.color.system_accent1_600,
            android.R.color.system_accent1_700, android.R.color.system_accent1_800, android.R.color.system_accent1_900,
            android.R.color.system_accent1_1000,
          ),
          "accent2" to intArrayOf(
            android.R.color.system_accent2_0, android.R.color.system_accent2_10, android.R.color.system_accent2_50,
            android.R.color.system_accent2_100, android.R.color.system_accent2_200, android.R.color.system_accent2_300,
            android.R.color.system_accent2_400, android.R.color.system_accent2_500, android.R.color.system_accent2_600,
            android.R.color.system_accent2_700, android.R.color.system_accent2_800, android.R.color.system_accent2_900,
            android.R.color.system_accent2_1000,
          ),
          "accent3" to intArrayOf(
            android.R.color.system_accent3_0, android.R.color.system_accent3_10, android.R.color.system_accent3_50,
            android.R.color.system_accent3_100, android.R.color.system_accent3_200, android.R.color.system_accent3_300,
            android.R.color.system_accent3_400, android.R.color.system_accent3_500, android.R.color.system_accent3_600,
            android.R.color.system_accent3_700, android.R.color.system_accent3_800, android.R.color.system_accent3_900,
            android.R.color.system_accent3_1000,
          ),
          "neutral1" to intArrayOf(
            android.R.color.system_neutral1_0, android.R.color.system_neutral1_10, android.R.color.system_neutral1_50,
            android.R.color.system_neutral1_100, android.R.color.system_neutral1_200, android.R.color.system_neutral1_300,
            android.R.color.system_neutral1_400, android.R.color.system_neutral1_500, android.R.color.system_neutral1_600,
            android.R.color.system_neutral1_700, android.R.color.system_neutral1_800, android.R.color.system_neutral1_900,
            android.R.color.system_neutral1_1000,
          ),
          "neutral2" to intArrayOf(
            android.R.color.system_neutral2_0, android.R.color.system_neutral2_10, android.R.color.system_neutral2_50,
            android.R.color.system_neutral2_100, android.R.color.system_neutral2_200, android.R.color.system_neutral2_300,
            android.R.color.system_neutral2_400, android.R.color.system_neutral2_500, android.R.color.system_neutral2_600,
            android.R.color.system_neutral2_700, android.R.color.system_neutral2_800, android.R.color.system_neutral2_900,
            android.R.color.system_neutral2_1000,
          ),
        )
      }
  }
}

class DeviceThemePackage : BaseReactPackage() {
  override fun getModule(name: String, reactContext: ReactApplicationContext): NativeModule? =
    if (name == DeviceThemeModule.NAME) DeviceThemeModule(reactContext) else null

  override fun getReactModuleInfoProvider(): ReactModuleInfoProvider = ReactModuleInfoProvider {
    mapOf(
      DeviceThemeModule.NAME to ReactModuleInfo(
        DeviceThemeModule.NAME,
        DeviceThemeModule::class.java.name,
        false,
        false,
        false,
        true,
      ),
    )
  }
}
