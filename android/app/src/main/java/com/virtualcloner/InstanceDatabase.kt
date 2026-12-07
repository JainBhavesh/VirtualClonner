package com.virtualcloner

import android.content.ContentValues
import android.content.Context
import android.database.Cursor
import android.database.sqlite.SQLiteDatabase

class CloneManagerException(val code: String, message: String, cause: Throwable? = null) :
  Exception(message, cause)

data class Migration(val version: Int, val statements: List<String>)

data class InstanceRecord(
  val instanceId: String,
  val packageName: String,
  val appName: String,
  val instanceName: String,
  val createdAt: Long,
  val status: String,
  val runtimeType: String,
  val storagePath: String,
  val storageSize: Long,
)

data class SubscriptionRecord(
  val planName: String,
  val instanceLimit: Int,
  val expiresAt: Long?,
  val userId: String?,
)

/**
 * SQLite access for VirtualCloner. Schema migrations are defined in
 * src/database/migrations.ts and applied here, tracked with PRAGMA user_version.
 *
 * All calls must happen on CloneManagerModule's single worker thread.
 */
class InstanceDatabase(context: Context) {

  private val db: SQLiteDatabase =
    context.openOrCreateDatabase(DB_NAME, Context.MODE_PRIVATE, null).apply {
      setForeignKeyConstraintsEnabled(true)
    }

  val schemaVersion: Int
    get() = db.version

  fun migrate(migrations: List<Migration>): Int {
    val ordered = migrations.sortedBy { it.version }
    require(ordered.map { it.version }.distinct().size == ordered.size) { "Duplicate migration versions" }
    for (migration in ordered.filter { it.version > db.version }) {
      transaction {
        migration.statements.forEach { db.execSQL(it) }
        db.version = migration.version
      }
    }
    return db.version
  }

  fun <T> transaction(block: () -> T): T {
    db.beginTransaction()
    try {
      val result = block()
      db.setTransactionSuccessful()
      return result
    } finally {
      db.endTransaction()
    }
  }

  fun listInstances(): List<InstanceRecord> =
    db.rawQuery("$SELECT_INSTANCE ORDER BY i.created_at DESC", null).use { c ->
      buildList { while (c.moveToNext()) add(c.toInstance()) }
    }

  fun getInstance(instanceId: String): InstanceRecord? =
    db.rawQuery("$SELECT_INSTANCE WHERE i.instance_id = ?", arrayOf(instanceId)).use { c ->
      if (c.moveToFirst()) c.toInstance() else null
    }

  fun countInstances(): Int =
    db.rawQuery("SELECT COUNT(*) FROM app_instances", null).use { c ->
      if (c.moveToFirst()) c.getInt(0) else 0
    }

  fun insertInstance(record: InstanceRecord) {
    db.insertOrThrow(
      "app_instances",
      null,
      ContentValues().apply {
        put("instance_id", record.instanceId)
        put("package_name", record.packageName)
        put("app_name", record.appName)
        put("instance_name", record.instanceName)
        put("created_at", record.createdAt)
        put("status", record.status)
        put("runtime_type", record.runtimeType)
      },
    )
    db.insertOrThrow(
      "instance_storage",
      null,
      ContentValues().apply {
        put("instance_id", record.instanceId)
        put("storage_path", record.storagePath)
        put("storage_size", record.storageSize)
      },
    )
  }

  fun renameInstance(instanceId: String, instanceName: String): Int =
    db.update(
      "app_instances",
      ContentValues().apply { put("instance_name", instanceName) },
      "instance_id = ?",
      arrayOf(instanceId),
    )

  fun updateStatus(instanceId: String, status: String, runtimeType: String?) {
    db.update(
      "app_instances",
      ContentValues().apply {
        put("status", status)
        if (runtimeType != null) put("runtime_type", runtimeType)
      },
      "instance_id = ?",
      arrayOf(instanceId),
    )
  }

  fun updateStorage(instanceId: String, path: String, size: Long) {
    val values = ContentValues().apply {
      put("storage_path", path)
      put("storage_size", size)
    }
    val updated = db.update("instance_storage", values, "instance_id = ?", arrayOf(instanceId))
    if (updated == 0) {
      values.put("instance_id", instanceId)
      db.insertOrThrow("instance_storage", null, values)
    }
  }

  /** instance_storage rows go with it through ON DELETE CASCADE. */
  fun deleteInstance(instanceId: String): Int =
    db.delete("app_instances", "instance_id = ?", arrayOf(instanceId))

  fun getSubscription(): SubscriptionRecord =
    db.rawQuery(
      "SELECT plan_name, instance_limit, expires_at, user_id FROM subscription ORDER BY id LIMIT 1",
      null,
    ).use { c ->
      if (c.moveToFirst()) {
        SubscriptionRecord(
          planName = c.getString(0),
          instanceLimit = c.getInt(1),
          expiresAt = if (c.isNull(2)) null else c.getLong(2),
          userId = if (c.isNull(3)) null else c.getString(3),
        )
      } else {
        FREE_PLAN
      }
    }

  fun deleteAll() {
    transaction {
      db.delete("app_instances", null, null)
      db.delete("instance_storage", null, null)
      db.delete("subscription", null, null)
      db.execSQL(
        "INSERT INTO subscription (id, plan_name, instance_limit) VALUES (1, ?, ?)",
        arrayOf<Any>(FREE_PLAN.planName, FREE_PLAN.instanceLimit),
      )
    }
  }

  fun close() = db.close()

  private fun Cursor.toInstance() = InstanceRecord(
    instanceId = getString(0),
    packageName = getString(1),
    appName = getString(2),
    instanceName = getString(3),
    createdAt = getLong(4),
    status = getString(5),
    runtimeType = getString(6),
    storagePath = if (isNull(7)) "" else getString(7),
    storageSize = if (isNull(8)) 0L else getLong(8),
  )

  companion object {
    const val DB_NAME = "virtualcloner.db"
    val FREE_PLAN = SubscriptionRecord("Free", 2, null, null)

    private const val SELECT_INSTANCE =
      "SELECT i.instance_id, i.package_name, i.app_name, i.instance_name, i.created_at, " +
        "i.status, i.runtime_type, s.storage_path, s.storage_size " +
        "FROM app_instances i LEFT JOIN instance_storage s ON s.instance_id = i.instance_id"
  }
}
