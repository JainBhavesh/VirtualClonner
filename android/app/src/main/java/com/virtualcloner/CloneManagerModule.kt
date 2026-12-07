package com.virtualcloner

import android.database.sqlite.SQLiteException
import android.util.Log
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReadableArray
import com.facebook.react.bridge.WritableMap
import com.virtualcloner.specs.NativeCloneManagerSpec
import java.io.File
import java.util.UUID
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors

/**
 * Instance registration (UUIDs, SQLite rows, private directories) plus
 * delegation to the RuntimeProvider that runs app copies.
 *
 * Database and filesystem work runs on one worker thread so changes for an
 * instance never interleave. Runtime calls are asynchronous; their results
 * are applied back on that worker.
 */
class CloneManagerModule(reactContext: ReactApplicationContext) :
  NativeCloneManagerSpec(reactContext) {

  private val executor: ExecutorService = Executors.newSingleThreadExecutor()
  private val runtime: RuntimeProvider =
    RuntimeProviders.create(reactContext.applicationContext) { reactApplicationContext.currentActivity }
  private val storage = InstanceStorage(reactContext)
  private var database: InstanceDatabase? = null

  override fun getName(): String = NAME

  override fun initializeStore(migrations: ReadableArray, promise: Promise) = run(promise) {
    val db = database ?: InstanceDatabase(reactApplicationContext).also { database = it }
    val version = db.migrate(parseMigrations(migrations))
    val (recovered, removed) = reconcile(db)
    releaseStaleBindings(db)
    Arguments.createMap().apply {
      putInt("schemaVersion", version)
      putInt("recoveredDirectories", recovered)
      putInt("removedOrphans", removed)
    }
  }

  override fun listInstances(promise: Promise) = run(promise) {
    val array = Arguments.createArray()
    requireDb().listInstances().forEach { array.pushMap(it.toMap()) }
    array
  }

  override fun getInstance(instanceId: String, promise: Promise) = run(promise) {
    InstanceStorage.requireUuid(instanceId)
    requireDb().getInstance(instanceId)?.toMap()
  }

  override fun createInstance(
    packageName: String,
    appName: String,
    instanceName: String,
    promise: Promise,
  ) = run(promise) {
    val db = requireDb()
    val name = validateName(instanceName)
    val label = appName.trim().ifEmpty { packageName }
    if (!AppScannerModule.isLaunchable(reactApplicationContext.packageManager, packageName)) {
      throw CloneManagerException("E_APP_NOT_LAUNCHABLE", "$packageName is not installed or has no launcher activity.")
    }

    val instanceId = UUID.randomUUID().toString()
    val dir = storage.dirFor(instanceId)
    val record = InstanceRecord(
      instanceId = instanceId,
      packageName = packageName,
      appName = label,
      instanceName = name,
      createdAt = System.currentTimeMillis(),
      status = STATUS_CREATED,
      // Not bound to any runtime until prepareInstance succeeds.
      runtimeType = UnsupportedRuntimeProvider.RUNTIME_TYPE,
      storagePath = dir.absolutePath,
      storageSize = 0L,
    )

    try {
      db.transaction {
        val limit = db.getSubscription().instanceLimit
        if (db.countInstances() >= limit) {
          throw CloneManagerException(
            "E_QUOTA_EXCEEDED",
            "Your plan allows $limit instance${if (limit == 1) "" else "s"}. Delete one or upgrade to add more.",
          )
        }
        db.insertInstance(record)
        storage.create(record)
        db.updateStorage(instanceId, dir.absolutePath, storage.sizeOf(instanceId))
      }
    } catch (e: Exception) {
      if (dir.exists()) storage.deleteDir(instanceId)
      throw e
    }
    (db.getInstance(instanceId) ?: record).toMap()
  }

  override fun renameInstance(instanceId: String, instanceName: String, promise: Promise) = run(promise) {
    InstanceStorage.requireUuid(instanceId)
    val db = requireDb()
    val name = validateName(instanceName)
    db.transaction {
      if (db.renameInstance(instanceId, name) == 0) throw notFound(instanceId)
      val updated = db.getInstance(instanceId) ?: throw notFound(instanceId)
      val dir = storage.dirFor(instanceId)
      if (!dir.isDirectory) storage.create(updated) else storage.writeMetadata(dir, updated)
      updated
    }.toMap()
  }

  /** A bound instance first has its isolated copy (and that copy's data) removed. */
  override fun deleteInstance(instanceId: String, promise: Promise) {
    executor.execute {
      try {
        InstanceStorage.requireUuid(instanceId)
        val instance = requireDb().getInstance(instanceId) ?: throw notFound(instanceId)
        if (!isBound(instance)) {
          deleteRecord(instanceId)
          promise.resolve(null)
          return@execute
        }
        runtime.remove(RuntimeTarget(instanceId, instance.packageName)) { result ->
          executor.execute {
            if (!result.success) {
              promise.reject("E_RUNTIME", "Could not remove the isolated copy: ${result.message}")
              return@execute
            }
            settle(promise) { deleteRecord(instanceId); null }
          }
        }
      } catch (e: Exception) {
        rejectWith(promise, e)
      }
    }
  }

  override fun refreshStorageUsage(promise: Promise) = run(promise) {
    val db = requireDb()
    var total = 0L
    val instances = db.listInstances()
    db.transaction {
      for (instance in instances) {
        val size = storage.sizeOf(instance.instanceId)
        total += size
        db.updateStorage(instance.instanceId, storage.dirFor(instance.instanceId).absolutePath, size)
      }
    }
    Arguments.createMap().apply {
      putDouble("totalBytes", total.toDouble())
      putInt("instanceCount", instances.size)
    }
  }

  override fun getSubscription(promise: Promise) = run(promise) {
    val sub = requireDb().getSubscription()
    Arguments.createMap().apply {
      putString("planName", sub.planName)
      putInt("instanceLimit", sub.instanceLimit)
      if (sub.expiresAt != null) putDouble("expiresAt", sub.expiresAt.toDouble()) else putNull("expiresAt")
      putString("userId", sub.userId)
      // No server-side entitlement verification exists yet (Phase 5).
      putBoolean("verified", false)
    }
  }

  override fun getRuntimeInfo(promise: Promise) = run(promise) {
    val status = runtime.status()
    database?.let { releaseStaleBindings(it) }
    Arguments.createMap().apply {
      putString("runtimeType", runtime.runtimeType)
      putString("state", status.state.name)
      putBoolean("available", status.state == RuntimeState.READY)
      putBoolean("canSetUp", status.state == RuntimeState.NOT_SET_UP || status.state == RuntimeState.NEEDS_REPAIR)
      putString("description", status.message)
    }
  }

  override fun setUpRuntime(promise: Promise) {
    runtime.setUp { result -> executor.execute { promise.resolve(result.toMap()) } }
  }

  /** Removes the whole workspace; every bound instance goes back to record-only. */
  override fun removeRuntime(promise: Promise) {
    runtime.tearDown { result ->
      executor.execute {
        if (result.success) database?.let { releaseStaleBindings(it, force = true) }
        promise.resolve(result.toMap())
      }
    }
  }

  override fun prepareInstance(instanceId: String, promise: Promise) {
    withInstance(promise, instanceId) { db, instance ->
      if (runtime.status().state != RuntimeState.READY) {
        return@withInstance promise.resolve(failure(runtime.status().message, "E_NOT_AVAILABLE"))
      }
      val holder = db.listInstances().firstOrNull {
        it.packageName == instance.packageName && it.instanceId != instanceId && isBound(it)
      }
      if (holder != null) {
        return@withInstance promise.resolve(
          failure(
            "\"${holder.instanceName}\" already uses the isolated copy of ${instance.appName}. " +
              "A work profile can hold one copy per app.",
            "E_RUNTIME_LIMIT",
          ),
        )
      }
      runtime.prepare(RuntimeTarget(instanceId, instance.packageName)) { result ->
        applyResult(promise, instanceId, result, STATUS_PREPARED)
      }
    }
  }

  override fun launchInstance(instanceId: String, promise: Promise) {
    withBoundInstance(promise, instanceId) { instance ->
      runtime.launch(RuntimeTarget(instanceId, instance.packageName)) { result ->
        applyResult(promise, instanceId, result, STATUS_RUNNING)
      }
    }
  }

  override fun stopInstance(instanceId: String, promise: Promise) {
    withBoundInstance(promise, instanceId) { instance ->
      runtime.stop(RuntimeTarget(instanceId, instance.packageName)) { result ->
        applyResult(promise, instanceId, result, STATUS_STOPPED)
      }
    }
  }

  /**
   * Local data only. Isolated copies live in the work profile; the UI asks the
   * user to remove the workspace separately (removeRuntime).
   */
  override fun deleteAllLocalData(promise: Promise) = run(promise) {
    val db = requireDb()
    db.deleteAll()
    storage.wipe()
    null
  }

  override fun invalidate() {
    executor.execute {
      database?.close()
      database = null
    }
    executor.shutdown()
    super.invalidate()
  }

  // --- runtime helpers -----------------------------------------------------

  private fun isBound(instance: InstanceRecord) =
    instance.runtimeType == runtime.runtimeType && instance.runtimeType != UnsupportedRuntimeProvider.RUNTIME_TYPE

  private fun withInstance(promise: Promise, instanceId: String, block: (InstanceDatabase, InstanceRecord) -> Unit) {
    executor.execute {
      try {
        InstanceStorage.requireUuid(instanceId)
        val db = requireDb()
        val instance = db.getInstance(instanceId) ?: throw notFound(instanceId)
        block(db, instance)
      } catch (e: Exception) {
        rejectWith(promise, e)
      }
    }
  }

  private fun withBoundInstance(promise: Promise, instanceId: String, block: (InstanceRecord) -> Unit) =
    withInstance(promise, instanceId) { _, instance ->
      if (!isBound(instance)) {
        promise.resolve(failure("Create the isolated copy for this instance first.", "E_NOT_PREPARED"))
      } else {
        block(instance)
      }
    }

  /** Status only changes when the provider reports real success. */
  private fun applyResult(promise: Promise, instanceId: String, result: RuntimeResult, successStatus: String) {
    executor.execute {
      settle(promise) {
        val db = requireDb()
        when {
          result.success -> db.updateStatus(instanceId, successStatus, runtime.runtimeType)
          result.code == "E_NOT_INSTALLED" ->
            db.updateStatus(instanceId, STATUS_CREATED, UnsupportedRuntimeProvider.RUNTIME_TYPE)
        }
        result.toMap()
      }
    }
  }

  /**
   * If the workspace no longer exists (removed in Android settings, or by us),
   * bound instances fall back to record-only.
   */
  private fun releaseStaleBindings(db: InstanceDatabase, force: Boolean = false) {
    // NEEDS_REPAIR: the workspace (and its copies) still exists, keep bindings.
    val state = runtime.status().state
    if (!force && (state == RuntimeState.READY || state == RuntimeState.NEEDS_REPAIR)) return
    db.transaction {
      db.listInstances()
        .filter { it.runtimeType != UnsupportedRuntimeProvider.RUNTIME_TYPE }
        .forEach { db.updateStatus(it.instanceId, STATUS_CREATED, UnsupportedRuntimeProvider.RUNTIME_TYPE) }
    }
  }

  private fun failure(message: String, code: String): WritableMap =
    RuntimeResult(false, message, runtime.runtimeType, code).toMap()

  // --- storage helpers -----------------------------------------------------

  private fun deleteRecord(instanceId: String) {
    val db = requireDb()
    val trashed: File? = storage.moveToTrash(instanceId)
    try {
      db.transaction { db.deleteInstance(instanceId) }
    } catch (e: Exception) {
      trashed?.let { storage.restoreFromTrash(it, instanceId) }
      throw e
    }
    // Best effort; leftovers are removed by reconcile() on next start.
    storage.emptyTrash()
  }

  /**
   * Startup consistency pass between SQLite and the filesystem:
   *  - leftover trash from interrupted deletes is removed,
   *  - rows whose directory vanished get it recreated,
   *  - UUID directories with no row (interrupted create) are removed.
   */
  private fun reconcile(db: InstanceDatabase): Pair<Int, Int> {
    storage.emptyTrash()
    val instances = db.listInstances()
    val known = instances.map { it.instanceId }.toHashSet()
    var recovered = 0
    for (instance in instances) {
      if (!storage.dirFor(instance.instanceId).isDirectory) {
        storage.create(instance)
        recovered++
      }
    }
    var removed = 0
    for (id in storage.listInstanceIds()) {
      if (id !in known) {
        storage.deleteDir(id)
        removed++
      }
    }
    if (recovered > 0 || removed > 0) {
      Log.w(TAG, "Reconciled storage: recovered=$recovered removedOrphans=$removed")
    }
    return recovered to removed
  }

  private fun parseMigrations(array: ReadableArray): List<Migration> =
    (0 until array.size()).map { i ->
      val map = array.getMap(i) ?: throw CloneManagerException("E_INVALID_ARGUMENT", "Migration $i is empty")
      val statements = map.getArray("statements")
        ?: throw CloneManagerException("E_INVALID_ARGUMENT", "Migration $i has no statements")
      Migration(
        version = map.getDouble("version").toInt(),
        statements = (0 until statements.size()).mapNotNull { statements.getString(it) },
      )
    }

  private fun validateName(raw: String): String {
    val name = raw.trim()
    if (name.isEmpty()) throw CloneManagerException("E_INVALID_ARGUMENT", "Instance name cannot be empty.")
    if (name.length > MAX_NAME_LENGTH) {
      throw CloneManagerException("E_INVALID_ARGUMENT", "Instance name must be at most $MAX_NAME_LENGTH characters.")
    }
    return name
  }

  private fun requireDb(): InstanceDatabase =
    database ?: throw CloneManagerException("E_NOT_INITIALIZED", "Storage has not been initialized.")

  private fun notFound(instanceId: String) =
    CloneManagerException("E_NOT_FOUND", "Instance $instanceId does not exist.")

  private fun run(promise: Promise, block: () -> Any?) {
    executor.execute { settle(promise, block) }
  }

  /** Must be called on the worker thread. */
  private fun settle(promise: Promise, block: () -> Any?) {
    try {
      promise.resolve(block())
    } catch (e: Exception) {
      rejectWith(promise, e)
    }
  }

  private fun rejectWith(promise: Promise, e: Exception) {
    when (e) {
      is CloneManagerException -> promise.reject(e.code, e.message, e)
      is SQLiteException -> {
        Log.e(TAG, "Database error", e)
        promise.reject("E_DATABASE", "Database error: ${e.message}", e)
      }
      is SecurityException -> promise.reject("E_STORAGE", "Access denied: ${e.message}", e)
      else -> {
        Log.e(TAG, "Unexpected error", e)
        promise.reject("E_UNKNOWN", e.message ?: e.javaClass.simpleName, e)
      }
    }
  }

  private fun RuntimeResult.toMap(): WritableMap = Arguments.createMap().apply {
    putBoolean("success", success)
    putString("message", message)
    putString("runtimeType", runtimeType)
    putString("code", code)
  }

  private fun InstanceRecord.toMap(): WritableMap = Arguments.createMap().apply {
    putString("instanceId", instanceId)
    putString("packageName", packageName)
    putString("appName", appName)
    putString("instanceName", instanceName)
    putDouble("createdAt", createdAt.toDouble())
    putString("status", status)
    putString("runtimeType", runtimeType)
    putString("storagePath", storagePath)
    putDouble("storageSize", storageSize.toDouble())
  }

  companion object {
    const val NAME = "CloneManager"
    private const val TAG = "CloneManager"
    private const val MAX_NAME_LENGTH = 60
    const val STATUS_CREATED = "CREATED"
    const val STATUS_PREPARED = "PREPARED"
    const val STATUS_RUNNING = "RUNNING"
    const val STATUS_STOPPED = "STOPPED"
  }
}
