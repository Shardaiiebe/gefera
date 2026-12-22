package com.shardaiiebe.gefera

import android.app.Activity
import android.content.Context
import android.content.res.Configuration
import android.graphics.Color
import android.os.Build
import android.webkit.WebView
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.WindowCompat
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.Plugin
import java.lang.ref.WeakReference

private const val PREFERENCES = "system-bars"
private const val THEME_KEY = "theme"
private const val SYSTEM = "system"
private const val LIGHT = "light"
private const val DARK = "dark"
private val THEMES = setOf(SYSTEM, LIGHT, DARK)

// DefaultLightScrim and DefaultDarkScrim from androidx.activity 1.10.1 EdgeToEdge.kt, copied because they are internal.
private val LIGHT_SCRIM = Color.argb(0xe6, 0xff, 0xff, 0xff)
private val DARK_SCRIM = Color.argb(0x80, 0x1b, 0x1b, 0x1b)

@InvokeArg
class SetThemeArgs {
  var theme: String? = null
}

// Tauri builds the plugin once with the first activity, so a recreated activity is picked up in onResume.
@TauriPlugin
class SystemBarsPlugin(activity: Activity) : Plugin(activity) {
  private val preferences = activity.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE)
  private var current = WeakReference(activity)

  private fun storedTheme(): String = preferences.getString(THEME_KEY, SYSTEM) ?: SYSTEM

  override fun load(webView: WebView) {
    current.get()?.let { showTheme(it, storedTheme()) }
  }

  override fun onResume(activity: AppCompatActivity) {
    current = WeakReference(activity)
    showTheme(activity, storedTheme())
  }

  // uiMode is in the activity's configChanges, so a system dark mode switch only arrives here.
  override fun onConfigurationChanged(newConfig: Configuration) {
    if (storedTheme() == SYSTEM) {
      current.get()?.let { showTheme(it, SYSTEM, newConfig) }
    }
  }

  @Command
  fun setTheme(invoke: Invoke) {
    val theme = invoke.parseArgs(SetThemeArgs::class.java).theme
    if (theme == null || theme !in THEMES) {
      invoke.reject("Unknown theme: $theme")
      return
    }
    preferences.edit().putString(THEME_KEY, theme).apply()
    current.get()?.let { showTheme(it, theme) }
    invoke.resolve()
  }

  private fun showTheme(
    activity: Activity,
    theme: String,
    configuration: Configuration = activity.resources.configuration,
  ) {
    val dark = when (theme) {
      LIGHT -> false
      DARK -> true
      else -> (configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES
    }
    val controller = WindowCompat.getInsetsController(activity.window, activity.window.decorView)
    controller.isAppearanceLightStatusBars = !dark
    controller.isAppearanceLightNavigationBars = !dark
    // On API 26 to 28 edge-to-edge picks this scrim from the system theme once. From API 29 the system keeps the contrast.
    if (Build.VERSION.SDK_INT in Build.VERSION_CODES.O..Build.VERSION_CODES.P) {
      activity.window.navigationBarColor = if (dark) DARK_SCRIM else LIGHT_SCRIM
    }
  }
}
