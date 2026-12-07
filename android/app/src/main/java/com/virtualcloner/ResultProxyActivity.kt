package com.virtualcloner

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Bundle
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicInteger

/**
 * Invisible personal-profile activity that runs startActivityForResult for
 * native code that has no Activity of its own (provisioning, cross-profile
 * commands) and hands the result to a callback.
 */
class ResultProxyActivity : Activity() {

  private var requestId = 0

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    requestId = intent.getIntExtra(EXTRA_ID, 0)
    if (savedInstanceState != null) return // target already started

    val target: Intent? =
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        intent.getParcelableExtra(EXTRA_TARGET, Intent::class.java)
      } else {
        @Suppress("DEPRECATION")
        intent.getParcelableExtra(EXTRA_TARGET)
      }
    if (target == null) {
      deliver(RESULT_CANCELED, null)
      finish()
      return
    }
    try {
      @Suppress("DEPRECATION")
      startActivityForResult(target, REQUEST_CODE)
    } catch (e: ActivityNotFoundException) {
      deliver(RESULT_CANCELED, null)
      finish()
    } catch (e: SecurityException) {
      deliver(RESULT_CANCELED, null)
      finish()
    }
  }

  @Deprecated("Deprecated in Java")
  override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
    @Suppress("DEPRECATION")
    super.onActivityResult(requestCode, resultCode, data)
    if (requestCode == REQUEST_CODE) {
      deliver(resultCode, data)
      finish()
    }
  }

  override fun onDestroy() {
    // Destroyed without a result (e.g. process death of the target): unblock the caller.
    if (isFinishing) deliver(RESULT_CANCELED, null)
    super.onDestroy()
  }

  private fun deliver(resultCode: Int, data: Intent?) {
    pending.remove(requestId)?.invoke(resultCode, data)
  }

  companion object {
    private const val EXTRA_TARGET = "com.virtualcloner.proxy.TARGET"
    private const val EXTRA_ID = "com.virtualcloner.proxy.ID"
    private const val REQUEST_CODE = 0x5643

    private val pending = ConcurrentHashMap<Int, (Int, Intent?) -> Unit>()
    private val nextId = AtomicInteger(1)

    /** [host] should be the foreground activity when available. */
    fun start(host: Context, target: Intent, callback: (resultCode: Int, data: Intent?) -> Unit) {
      val id = nextId.getAndIncrement()
      pending[id] = callback
      val intent = Intent(host, ResultProxyActivity::class.java)
        .putExtra(EXTRA_TARGET, target)
        .putExtra(EXTRA_ID, id)
      if (host !is Activity) intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      try {
        host.startActivity(intent)
      } catch (e: Exception) {
        pending.remove(id)
        callback(RESULT_CANCELED, null)
      }
    }
  }
}
