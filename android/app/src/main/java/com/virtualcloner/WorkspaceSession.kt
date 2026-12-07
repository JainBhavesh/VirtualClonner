package com.virtualcloner

import android.util.Log
import java.io.BufferedInputStream
import java.io.BufferedOutputStream
import java.io.DataInputStream
import java.io.DataOutputStream
import java.io.File
import java.io.InputStream
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.ServerSocket
import java.net.Socket
import java.net.SocketTimeoutException
import java.security.MessageDigest
import java.security.SecureRandom
import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec
import kotlin.concurrent.thread

/**
 * Data channel between the personal app (server) and its workspace (client)
 * for one command. Both profiles share the device's loopback network, so a
 * socket on 127.0.0.1 works where cross-profile intents do not. The port
 * travels in the signed launch command ([WorkspaceLink]).
 *
 * Protocol (DataInput/OutputStream):
 *   S: nonce[16]
 *   C: HMAC(secret, "vc-client" + nonce)[32]      (else the server drops it)
 *   S: packageName (UTF), label (UTF), isSystem (bool)
 *   loop, client-driven:
 *     C: "FILES"  -> S: count (int), then per file: name (UTF), size (long), bytes
 *     C: "RESULT" success (bool), code (UTF, "" = none), message (UTF)  -> end
 *
 * The client may ask for the files more than once (e.g. after the user
 * retries a cancelled install), so nothing is copied to disk.
 */
object WorkspaceSession {
  private const val TAG = "WorkspaceSession"
  private const val CLIENT_LABEL = "vc-client"
  private const val ACCEPT_TIMEOUT_MS = 20_000
  const val OP_FILES = "FILES"
  const val OP_RESULT = "RESULT"

  data class Request(val packageName: String, val label: String, val isSystem: Boolean, val files: List<File>)

  data class Result(val success: Boolean, val code: String?, val message: String)

  /** Personal side: one session, serving [request] to the first authenticated client. */
  class Server(private val secret: ByteArray, private val request: Request, private val onResult: (Result?) -> Unit) {
    private val socket = ServerSocket().apply { bind(InetSocketAddress(InetAddress.getLoopbackAddress(), 0)) }
    val port: Int = socket.localPort

    @Volatile private var closed = false
    @Volatile private var delivered = false

    fun start() {
      thread(name = "workspace-session", isDaemon = true) {
        socket.soTimeout = ACCEPT_TIMEOUT_MS
        try {
          while (!closed) {
            val client = try {
              socket.accept()
            } catch (e: SocketTimeoutException) {
              break
            }
            if (serve(client)) break
          }
        } catch (e: Exception) {
          if (!closed) Log.w(TAG, "Session ended", e)
        } finally {
          close()
          deliver(null)
        }
      }
    }

    fun close() {
      closed = true
      runCatching { socket.close() }
    }

    /** @return true once a verified client finished the session. */
    private fun serve(client: Socket): Boolean {
      try {
        val input = DataInputStream(BufferedInputStream(client.getInputStream()))
        val output = DataOutputStream(BufferedOutputStream(client.getOutputStream()))
        val nonce = ByteArray(16).also { SecureRandom().nextBytes(it) }
        output.write(nonce)
        output.flush()
        val proof = ByteArray(32)
        input.readFully(proof)
        if (!MessageDigest.isEqual(proof, proof(secret, nonce))) {
          Log.w(TAG, "Rejected unauthenticated client")
          return false
        }
        output.writeUTF(request.packageName)
        output.writeUTF(request.label)
        output.writeBoolean(request.isSystem)
        output.flush()
        while (true) {
          when (input.readUTF()) {
            OP_FILES -> {
              output.writeInt(request.files.size)
              request.files.forEach { file ->
                output.writeUTF(file.name)
                output.writeLong(file.length())
                file.inputStream().use { it.copyTo(output) }
              }
              output.flush()
            }
            OP_RESULT -> {
              val success = input.readBoolean()
              val code = input.readUTF().ifEmpty { null }
              val message = input.readUTF()
              deliver(Result(success, code, message))
              return true
            }
            else -> return true
          }
        }
      } finally {
        runCatching { client.close() }
      }
    }

    private fun deliver(result: Result?) {
      if (delivered) return
      delivered = true
      onResult(result)
    }
  }

  /** Profile side: an authenticated connection to the personal app. */
  class Client private constructor(
    private val socket: Socket,
    private val input: DataInputStream,
    private val output: DataOutputStream,
    val packageName: String,
    val label: String,
    val isSystem: Boolean,
  ) {
    /** Streams the app's files; [onFile] must consume exactly `size` bytes from the stream. */
    @Synchronized
    fun fetchFiles(onFile: (name: String, size: Long, stream: InputStream) -> Unit) {
      output.writeUTF(OP_FILES)
      output.flush()
      repeat(input.readInt()) {
        val name = input.readUTF()
        val size = input.readLong()
        onFile(name, size, BoundedStream(input, size))
      }
    }

    @Synchronized
    fun reply(success: Boolean, message: String, code: String? = null) {
      runCatching {
        output.writeUTF(OP_RESULT)
        output.writeBoolean(success)
        output.writeUTF(code ?: "")
        output.writeUTF(message)
        output.flush()
      }
      runCatching { socket.close() }
    }

    companion object {
      fun connect(port: Int, secret: ByteArray): Client {
        val socket = Socket()
        socket.connect(InetSocketAddress(InetAddress.getLoopbackAddress(), port), 5_000)
        val input = DataInputStream(BufferedInputStream(socket.getInputStream()))
        val output = DataOutputStream(BufferedOutputStream(socket.getOutputStream()))
        val nonce = ByteArray(16)
        input.readFully(nonce)
        output.write(proof(secret, nonce))
        output.flush()
        val pkg = input.readUTF()
        val label = input.readUTF()
        val system = input.readBoolean()
        return Client(socket, input, output, pkg, label, system)
      }
    }
  }

  private fun proof(secret: ByteArray, nonce: ByteArray): ByteArray {
    val mac = Mac.getInstance("HmacSHA256")
    mac.init(SecretKeySpec(secret, "HmacSHA256"))
    mac.update(CLIENT_LABEL.toByteArray())
    return mac.doFinal(nonce)
  }

  /** Exposes exactly [remaining] bytes of [source] and never closes it. */
  private class BoundedStream(private val source: InputStream, private var remaining: Long) : InputStream() {
    override fun read(): Int {
      if (remaining <= 0) return -1
      val b = source.read()
      if (b >= 0) remaining--
      return b
    }

    override fun read(b: ByteArray, off: Int, len: Int): Int {
      if (remaining <= 0) return -1
      val n = source.read(b, off, minOf(len.toLong(), remaining).toInt())
      if (n > 0) remaining -= n
      return n
    }

    override fun close() {
      // Drain so the next file starts at the right place.
      val skip = ByteArray(8192)
      while (remaining > 0 && read(skip, 0, skip.size) > 0) Unit
    }
  }
}
