package com.shardaiiebe.gefera

import android.app.Activity
import android.content.Context
import android.content.pm.PackageManager
import android.os.Bundle
import android.os.CancellationSignal
import android.os.ParcelFileDescriptor
import android.print.PageRange
import android.print.PrintAttributes
import android.print.PrintDocumentAdapter
import android.print.PrintDocumentInfo
import android.print.PrintJob
import android.print.PrintJobInfo
import android.print.PrintManager
import android.util.Base64
import androidx.appcompat.app.AppCompatActivity
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import java.io.FileOutputStream
import java.io.IOException
import java.lang.ref.WeakReference
import kotlin.concurrent.thread

private const val NO_PRINTING = "noPrinting"
private const val NO_ACTIVITY = "noActivity"
private const val BAD_PDF = "badPdf"
private const val PRINT_FAILED = "printFailed"
private const val PRINTED = "printed"
private const val CANCELLED = "cancelled"
private const val WRITE_CHUNK_BYTES = 64 * 1024
private val PRINTED_STATES = setOf(
  PrintJobInfo.STATE_QUEUED,
  PrintJobInfo.STATE_STARTED,
  PrintJobInfo.STATE_BLOCKED,
  PrintJobInfo.STATE_COMPLETED,
)

@InvokeArg
class PrintPdfArgs {
  var name: String? = null
  var fileName: String? = null
  var pdf: String? = null
}

// Tauri builds the plugin once with the first activity, so a recreated activity is picked up in onResume.
@TauriPlugin
class PrintPlugin(activity: Activity) : Plugin(activity) {
  private val packageManager = activity.applicationContext.packageManager
  private var current = WeakReference(activity)

  override fun onResume(activity: AppCompatActivity) {
    current = WeakReference(activity)
  }

  @Command
  fun printPdf(invoke: Invoke) {
    val args = invoke.parseArgs(PrintPdfArgs::class.java)
    if (!packageManager.hasSystemFeature(PackageManager.FEATURE_PRINTING)) {
      invoke.reject("Printing is not available on this device.", NO_PRINTING)
      return
    }
    val activity = current.get()
    if (activity == null || activity.isFinishing || activity.isDestroyed) {
      invoke.reject("The app is not on screen.", NO_ACTIVITY)
      return
    }
    val pdf = decodePdf(args.pdf)
    if (pdf == null || pdf.isEmpty()) {
      invoke.reject("The PDF could not be read.", BAD_PDF)
      return
    }
    val fileName = args.fileName
    val name = args.name
    if (fileName.isNullOrBlank() || name.isNullOrBlank()) {
      invoke.reject("The print job needs a name.", BAD_PDF)
      return
    }
    val settlement = Settlement(invoke)
    val adapter: PdfAdapter
    val job: PrintJob?
    try {
      adapter = PdfAdapter(pdf, documentInfo(fileName), settlement)
      val manager = activity.getSystemService(Context.PRINT_SERVICE) as PrintManager
      job = manager.print(name, adapter, a4Monochrome())
    } catch (e: RuntimeException) {
      settlement.reject(e.message ?: e.toString(), PRINT_FAILED)
      return
    }
    // print() is annotated @NonNull but returns null when the print dialog can't start.
    if (job == null) {
      settlement.reject("The print dialog could not be opened.", PRINT_FAILED)
      return
    }
    adapter.job = job
  }

  private fun decodePdf(base64: String?): ByteArray? =
    try {
      base64?.let { Base64.decode(it, Base64.DEFAULT) }
    } catch (_: IllegalArgumentException) {
      null
    }

  private fun documentInfo(fileName: String): PrintDocumentInfo =
    PrintDocumentInfo.Builder(fileName)
      .setContentType(PrintDocumentInfo.CONTENT_TYPE_DOCUMENT)
      .setPageCount(PrintDocumentInfo.PAGE_COUNT_UNKNOWN)
      .build()

  private fun a4Monochrome(): PrintAttributes =
    PrintAttributes.Builder()
      .setMediaSize(PrintAttributes.MediaSize.ISO_A4)
      .setColorMode(PrintAttributes.COLOR_MODE_MONOCHROME)
      .build()
}

// Commands and the adapter's onFinish both run on the main thread, so the flag needs no lock.
private class Settlement(private val invoke: Invoke) {
  private var settled = false

  fun resolve(outcome: String) {
    if (settled) return
    settled = true
    val result = JSObject()
    result.put("outcome", outcome)
    invoke.resolve(result)
  }

  fun reject(message: String, code: String) {
    if (settled) return
    settled = true
    invoke.reject(message, code)
  }
}

private class PdfAdapter(
  private val pdf: ByteArray,
  private val info: PrintDocumentInfo,
  private val settlement: Settlement,
) : PrintDocumentAdapter() {
  var job: PrintJob? = null
  private var laidOut = false

  override fun onLayout(
    oldAttributes: PrintAttributes?,
    newAttributes: PrintAttributes,
    cancellationSignal: CancellationSignal,
    callback: LayoutResultCallback,
    extras: Bundle?,
  ) {
    if (cancellationSignal.isCanceled) {
      callback.onLayoutCancelled()
      return
    }
    callback.onLayoutFinished(info, !laidOut)
    laidOut = true
  }

  override fun onWrite(
    pages: Array<out PageRange>,
    destination: ParcelFileDescriptor,
    cancellationSignal: CancellationSignal,
    callback: WriteResultCallback,
  ) {
    thread(name = "print-pdf-write") {
      try {
        // The print framework closes the destination after the callback, so the stream stays open here.
        val output = FileOutputStream(destination.fileDescriptor)
        var offset = 0
        while (offset < pdf.size && !cancellationSignal.isCanceled) {
          val length = minOf(WRITE_CHUNK_BYTES, pdf.size - offset)
          output.write(pdf, offset, length)
          offset += length
        }
      } catch (_: IOException) {
        if (cancellationSignal.isCanceled) {
          callback.onWriteCancelled()
        } else {
          callback.onWriteFailed("The sheet could not be sent to the printer.")
        }
        return@thread
      }
      if (cancellationSignal.isCanceled) {
        callback.onWriteCancelled()
      } else {
        callback.onWriteFinished(arrayOf(PageRange.ALL_PAGES))
      }
    }
  }

  override fun onFinish() {
    val job = job
    val printed = job != null && job.info.state in PRINTED_STATES
    settlement.resolve(if (printed) PRINTED else CANCELLED)
  }
}
