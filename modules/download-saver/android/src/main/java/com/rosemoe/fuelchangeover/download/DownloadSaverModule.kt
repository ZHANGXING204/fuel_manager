package com.rosemoe.fuelchangeover.download

import android.content.ContentUris
import android.content.ContentValues
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.util.Base64
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class DownloadSaverModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("DownloadSaver")

    AsyncFunction("savePdf") { fileName: String, base64: String ->
      savePdf(fileName, base64)
    }
  }

  private fun savePdf(fileName: String, base64: String): String {
    val context = appContext.reactContext ?: throw IllegalStateException("应用上下文不可用")
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
      throw IllegalStateException("当前系统版本无法直接写入下载目录")
    }
    val bytes = Base64.decode(base64, Base64.DEFAULT)
    val resolver = context.contentResolver
    val collection = MediaStore.Downloads.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
    val relativePath = "${Environment.DIRECTORY_DOWNLOADS}/船舶换油记录/"

    val selection = "${MediaStore.Downloads.DISPLAY_NAME}=? AND ${MediaStore.Downloads.RELATIVE_PATH}=?"
    resolver.query(
      collection,
      arrayOf(MediaStore.Downloads._ID),
      selection,
      arrayOf(fileName, relativePath),
      null,
    )?.use { cursor ->
      val idColumn = cursor.getColumnIndexOrThrow(MediaStore.Downloads._ID)
      while (cursor.moveToNext()) {
        val existing = ContentUris.withAppendedId(collection, cursor.getLong(idColumn))
        resolver.delete(existing, null, null)
      }
    }

    val values = ContentValues().apply {
      put(MediaStore.Downloads.DISPLAY_NAME, fileName)
      put(MediaStore.Downloads.MIME_TYPE, "application/pdf")
      put(MediaStore.Downloads.RELATIVE_PATH, relativePath)
      put(MediaStore.Downloads.IS_PENDING, 1)
    }
    val uri = resolver.insert(collection, values)
      ?: throw IllegalStateException("无法创建下载文件")
    resolver.openOutputStream(uri)?.use { stream ->
      stream.write(bytes)
    } ?: throw IllegalStateException("无法写入下载文件")
    values.clear()
    values.put(MediaStore.Downloads.IS_PENDING, 0)
    resolver.update(uri, values, null, null)
    return uri.toString()
  }
}
