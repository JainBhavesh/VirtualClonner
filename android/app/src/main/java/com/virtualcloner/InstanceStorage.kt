package com.virtualcloner

import android.content.Context
import org.json.JSONObject
import java.io.File
import java.util.UUID

/**
 * Private, app-owned directories for instance metadata:
 *   files/instances/<uuid>/instance.json
 *
 * This is VirtualCloner's own storage. It is not, and cannot be, a copy of a
 * third-party app's protected data directory.
 */
class InstanceStorage(context: Context) {

  val root: File = File(context.filesDir, "instances")
  private val trash: File = File(root, ".trash")

  fun dirFor(instanceId: String): File {
    requireUuid(instanceId)
    return File(root, instanceId)
  }

  fun create(record: InstanceRecord): File {
    val dir = dirFor(record.instanceId)
    if (!dir.isDirectory && !dir.mkdirs()) {
      throw CloneManagerException("E_STORAGE", "Could not create directory for instance ${record.instanceId}")
    }
    writeMetadata(dir, record)
    return dir
  }

  /** Atomic write: temp file then rename. Contains no credentials or user content. */
  fun writeMetadata(dir: File, record: InstanceRecord) {
    val json = JSONObject()
      .put("schema", 1)
      .put("instanceId", record.instanceId)
      .put("packageName", record.packageName)
      .put("appName", record.appName)
      .put("instanceName", record.instanceName)
      .put("createdAt", record.createdAt)
      .put("runtimeType", record.runtimeType)
    val tmp = File(dir, "$METADATA_FILE.tmp")
    tmp.writeText(json.toString(2))
    val target = File(dir, METADATA_FILE)
    if (!tmp.renameTo(target)) {
      tmp.delete()
      throw CloneManagerException("E_STORAGE", "Could not write metadata for instance ${record.instanceId}")
    }
  }

  /** Step 1 of a safe delete: move out of the live tree so a failure can be undone. */
  fun moveToTrash(instanceId: String): File? {
    val dir = dirFor(instanceId)
    if (!dir.exists()) return null
    if (!trash.isDirectory && !trash.mkdirs()) {
      throw CloneManagerException("E_STORAGE", "Could not prepare trash directory")
    }
    val target = File(trash, "$instanceId-${System.currentTimeMillis()}")
    if (!dir.renameTo(target)) {
      throw CloneManagerException("E_STORAGE", "Could not move instance directory for deletion")
    }
    return target
  }

  fun restoreFromTrash(trashed: File, instanceId: String) {
    trashed.renameTo(dirFor(instanceId))
  }

  fun emptyTrash() {
    if (trash.exists()) trash.deleteRecursively()
  }

  fun sizeOf(instanceId: String): Long =
    dirFor(instanceId).walkBottomUp().filter { it.isFile }.sumOf { it.length() }

  /** UUID-named directories currently on disk. */
  fun listInstanceIds(): List<String> =
    root.listFiles()?.filter { it.isDirectory && isUuid(it.name) }?.map { it.name } ?: emptyList()

  fun deleteDir(instanceId: String) {
    dirFor(instanceId).deleteRecursively()
  }

  fun wipe() {
    if (root.exists()) root.deleteRecursively()
  }

  companion object {
    const val METADATA_FILE = "instance.json"

    fun isUuid(value: String): Boolean =
      try {
        UUID.fromString(value).toString() == value
      } catch (e: IllegalArgumentException) {
        false
      }

    /** Guards against path traversal: only canonical lowercase UUIDs map to paths. */
    fun requireUuid(value: String) {
      if (!isUuid(value)) throw CloneManagerException("E_INVALID_ARGUMENT", "Invalid instance id")
    }
  }
}
