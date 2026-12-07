package com.virtualcloner

/**
 * Execution abstraction for app instances.
 *
 * An instance record (database row + private directory) is not a functional
 * clone. Only a provider whose operations were validated on real devices may
 * report success. See docs/RUNTIME_LIMITATIONS.md.
 *
 * Operations are asynchronous because real runtimes (e.g. a work profile)
 * need user-facing system flows and cross-profile round trips. Callbacks may
 * arrive on any thread.
 */
data class RuntimeResult(
  val success: Boolean,
  val message: String,
  val runtimeType: String? = null,
  /** Machine-readable failure reason, e.g. E_NOT_INSTALLED. */
  val code: String? = null,
)

enum class RuntimeState {
  /** The device or OS version cannot host this runtime. */
  UNSUPPORTED,

  /** Supported, but the user has not set it up yet. */
  NOT_SET_UP,

  /** Set up and reachable. */
  READY,

  /** Our environment exists but its command channel is missing; can be reconnected. */
  NEEDS_REPAIR,

  /** Supported in principle but blocked (e.g. another app owns the work profile). */
  BLOCKED,
}

data class RuntimeStatus(val state: RuntimeState, val message: String)

/** What a runtime operation acts on. */
data class RuntimeTarget(val instanceId: String, val packageName: String)

typealias RuntimeCallback = (RuntimeResult) -> Unit

interface RuntimeProvider {
  /** Stored in app_instances.runtime_type for instances bound to this runtime. */
  val runtimeType: String

  /** Cheap, synchronous status check. */
  fun status(): RuntimeStatus

  /** Creates the execution environment (may show system UI). */
  fun setUp(callback: RuntimeCallback)

  /** Destroys the execution environment and everything inside it. */
  fun tearDown(callback: RuntimeCallback)

  /** Makes the target app runnable in the environment. */
  fun prepare(target: RuntimeTarget, callback: RuntimeCallback)

  fun launch(target: RuntimeTarget, callback: RuntimeCallback)

  fun stop(target: RuntimeTarget, callback: RuntimeCallback)

  /** Removes the target app and its data from the environment. */
  fun remove(target: RuntimeTarget, callback: RuntimeCallback)
}

/** Used where no real runtime can work. Never claims to run anything. */
class UnsupportedRuntimeProvider(private val reason: String) : RuntimeProvider {
  override val runtimeType: String = RUNTIME_TYPE

  override fun status() = RuntimeStatus(RuntimeState.UNSUPPORTED, reason)

  override fun setUp(callback: RuntimeCallback) = callback(fail("set up"))

  override fun tearDown(callback: RuntimeCallback) =
    callback(RuntimeResult(true, "Nothing to remove.", runtimeType))

  override fun prepare(target: RuntimeTarget, callback: RuntimeCallback) = callback(fail("prepare"))

  override fun launch(target: RuntimeTarget, callback: RuntimeCallback) = callback(fail("launch"))

  override fun stop(target: RuntimeTarget, callback: RuntimeCallback) = callback(fail("stop"))

  override fun remove(target: RuntimeTarget, callback: RuntimeCallback) =
    callback(RuntimeResult(true, "No runtime state to remove.", runtimeType))

  private fun fail(action: String) =
    RuntimeResult(false, "Cannot $action: $reason", runtimeType, "E_NOT_AVAILABLE")

  companion object {
    const val RUNTIME_TYPE = "UNCONFIGURED"
  }
}
