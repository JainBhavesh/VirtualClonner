package com.virtualcloner

import android.app.Activity
import android.app.admin.DevicePolicyManager
import android.content.Intent
import android.os.Build
import android.os.Bundle

/**
 * Android 10+ asks the DPC which provisioning mode it wants. VirtualCloner
 * only supports a work profile.
 */
class ProvisioningModeActivity : Activity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      setResult(
        RESULT_OK,
        Intent().putExtra(
          DevicePolicyManager.EXTRA_PROVISIONING_MODE,
          DevicePolicyManager.PROVISIONING_MODE_MANAGED_PROFILE,
        ),
      )
    } else {
      setResult(RESULT_CANCELED)
    }
    finish()
  }
}

/** Runs inside the new profile at the end of provisioning (Android 10+). */
class PolicyComplianceActivity : Activity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    WorkProfileSetup.finalizeProfile(this, intent)
    setResult(RESULT_OK)
    finish()
  }
}

/** Runs inside the new profile when provisioning succeeded (Android 8+). */
class ProvisioningSuccessActivity : Activity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    WorkProfileSetup.finalizeProfile(this, intent)
    finish()
  }
}
