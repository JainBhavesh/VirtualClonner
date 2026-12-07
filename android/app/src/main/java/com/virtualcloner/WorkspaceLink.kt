package com.virtualcloner

import android.content.ComponentName
import android.content.Context
import android.content.pm.PackageManager
import android.graphics.Rect
import android.os.PersistableBundle
import android.util.Base64
import java.nio.ByteBuffer
import java.security.MessageDigest
import java.security.SecureRandom
import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec

/**
 * How the personal VirtualCloner app tells its copy in the work profile what
 * to do.
 *
 * Some Android builds (e.g. Xiaomi HyperOS) ignore cross-profile intent
 * filters, so intents with extras cannot cross. What does cross everywhere is
 * `LauncherApps.startMainActivity(component, profile, sourceBounds, ...)`: the
 * launched activity receives `intent.sourceBounds`, a Rect of four ints. A
 * command is packed into those four ints and signed with a secret that only the
 * two halves of VirtualCloner know, so other apps cannot drive the workspace.
 *
 *   left   = command (8 bits) | counter (24 bits, replay protection)
 *   top    = loopback port of the personal app's session ([WorkspaceSession])
 *   right, bottom = first 64 bits of HMAC-SHA256(secret, left, top)
 *
 * PAIR is the exception: it carries a new secret (96 bits in top/right/bottom)
 * and is only accepted after the user allows it on screen in the profile.
 *
 * Results do not travel back. The personal app observes them instead (is the
 * copy visible through LauncherApps? is the profile gone?), and the profile
 * enables [MARKER] once it is paired.
 */
object WorkspaceLink {
  const val CMD_PAIR = 1
  const val CMD_INSTALL = 2
  const val CMD_STOP = 3
  const val CMD_REMOVE = 4
  const val CMD_WIPE = 5

  /** Disabled activity that the profile enables once paired (visible via LauncherApps.isActivityEnabled). */
  const val MARKER = "com.virtualcloner.WorkspacePairedMarker"

  /** Admin-extras key: the secret handed to a new profile during provisioning. */
  const val EXTRA_SECRET = "com.virtualcloner.secret"

  private const val PREFS = "workspace_link"
  private const val KEY_SECRET = "secret"
  private const val KEY_COUNTER = "counter"
  private const val SECRET_BYTES = 12

  sealed interface Command {
    data class Pair(val secret: ByteArray) : Command

    /** A signed command; [verified] is false when the signature or counter is wrong. */
    data class Signed(val command: Int, val port: Int, val verified: Boolean) : Command
  }

  // --- secret --------------------------------------------------------------

  fun secret(context: Context): ByteArray? =
    prefs(context).getString(KEY_SECRET, null)?.let { Base64.decode(it, Base64.NO_WRAP) }

  fun hasSecret(context: Context) = secret(context) != null

  /** Personal side: the current secret, creating one if needed. */
  fun ensureSecret(context: Context): ByteArray = secret(context) ?: newSecret(context)

  /** Personal side: a fresh secret (for a new profile); resets the counter. */
  fun newSecret(context: Context): ByteArray {
    val bytes = ByteArray(SECRET_BYTES).also { SecureRandom().nextBytes(it) }
    saveSecret(context, bytes)
    return bytes
  }

  /** Stores [secret] and resets the counter (both sides). */
  fun saveSecret(context: Context, secret: ByteArray) {
    prefs(context).edit()
      .putString(KEY_SECRET, Base64.encodeToString(secret, Base64.NO_WRAP))
      .putInt(KEY_COUNTER, 0)
      .apply()
  }

  fun adminExtras(secret: ByteArray) = PersistableBundle().apply {
    putString(EXTRA_SECRET, Base64.encodeToString(secret, Base64.NO_WRAP))
  }

  /** Profile side: adopt the secret from provisioning admin extras, if present. */
  fun adoptFromAdminExtras(context: Context, extras: PersistableBundle?) {
    val encoded = extras?.getString(EXTRA_SECRET) ?: return
    val secret = Base64.decode(encoded, Base64.NO_WRAP)
    if (secret.size == SECRET_BYTES) markPaired(context, secret)
  }

  /** Profile side: remember the secret and show the personal app that we are paired. */
  fun markPaired(context: Context, secret: ByteArray) {
    saveSecret(context, secret)
    context.packageManager.setComponentEnabledSetting(
      ComponentName(context.packageName, MARKER),
      PackageManager.COMPONENT_ENABLED_STATE_ENABLED,
      PackageManager.DONT_KILL_APP,
    )
  }

  // --- encoding ------------------------------------------------------------

  fun pairRect(secret: ByteArray): Rect {
    val b = ByteBuffer.wrap(secret)
    return Rect(CMD_PAIR shl 24, b.int, b.int, b.int)
  }

  /** Personal side: a signed command. Consumes one counter value. */
  fun commandRect(context: Context, command: Int, port: Int): Rect {
    val secret = ensureSecret(context)
    val prefs = prefs(context)
    val counter = (prefs.getInt(KEY_COUNTER, 0) + 1) and 0xFFFFFF
    prefs.edit().putInt(KEY_COUNTER, counter).commit()
    val left = (command shl 24) or counter
    val top = port
    val mac = mac(secret, left, top)
    return Rect(left, top, mac.int, mac.int)
  }

  /** Profile side: parses and verifies; null if [rect] is not a command. */
  fun decode(context: Context, rect: Rect?): Command? {
    rect ?: return null
    val command = (rect.left ushr 24) and 0xFF
    if (command == CMD_PAIR) {
      return Command.Pair(ByteBuffer.allocate(SECRET_BYTES).putInt(rect.top).putInt(rect.right).putInt(rect.bottom).array())
    }
    if (command !in CMD_INSTALL..CMD_WIPE) return null
    val counter = rect.left and 0xFFFFFF
    val secret = secret(context)
    var verified = false
    if (secret != null) {
      val mac = mac(secret, rect.left, rect.top)
      val prefs = prefs(context)
      val macOk = MessageDigest.isEqual(
        ByteBuffer.allocate(8).putInt(rect.right).putInt(rect.bottom).array(),
        mac.array().copyOf(8),
      )
      if (macOk && counter > prefs.getInt(KEY_COUNTER, 0)) {
        prefs.edit().putInt(KEY_COUNTER, counter).commit()
        verified = true
      }
    }
    return Command.Signed(command, rect.top, verified)
  }

  private fun mac(secret: ByteArray, left: Int, top: Int): ByteBuffer {
    val hmac = Mac.getInstance("HmacSHA256")
    hmac.init(SecretKeySpec(secret, "HmacSHA256"))
    return ByteBuffer.wrap(hmac.doFinal(ByteBuffer.allocate(8).putInt(left).putInt(top).array()))
  }

  private fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
}
