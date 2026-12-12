package expo.modules.medbuddyalarm

import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import android.view.WindowManager
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class MedbuddyAlarmModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private fun open(i: Intent) = context.startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))

  override fun definition() = ModuleDefinition {
    Name("MedbuddyAlarm")

    Function("setAlarms") { json: String, config: String -> Alarms.setAll(context, json, config) }
    Function("snooze") { json: String, minutes: Int -> Alarms.snooze(context, json, minutes) }
    Function("stop") { id: Int? -> Alarms.stop(context, id) }
    Function("test") { Alarms.test(context) }
    Function("setNotes") { json: String -> Alarms.setNotes(context, json) }
    Function("note") { id: Int, title: String, body: String ->
      Alarms.note(context, org.json.JSONObject().put("id", id).put("title", title).put("body", body))
    }
    /** Off when the user blocked MedBuddy's notifications in Android settings (any Android version). */
    Function("notificationsEnabled") { context.getSystemService(NotificationManager::class.java).areNotificationsEnabled() }

    /** Only the ringing screen shows over the lock screen; the rest of the app (health data) stays behind it. */
    Function("setShowWhenLocked") { on: Boolean ->
      val activity = appContext.currentActivity ?: return@Function
      activity.runOnUiThread {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
          activity.setShowWhenLocked(on)
          activity.setTurnScreenOn(on)
        }
      }
    }

    /** Settings → Hide in recent apps: a blank preview in the app switcher (also blocks screenshots). */
    Function("setSecure") { on: Boolean ->
      val activity = appContext.currentActivity ?: return@Function
      activity.runOnUiThread {
        if (on) activity.window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
        else activity.window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
      }
    }

    /** Android 14+ lets users turn off full-screen alarms per app. */
    Function("canFullScreen") {
      Build.VERSION.SDK_INT < 34 || context.getSystemService(NotificationManager::class.java).canUseFullScreenIntent()
    }
    Function("openFullScreenSettings") {
      if (Build.VERSION.SDK_INT >= 34) {
        open(Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, Uri.parse("package:${context.packageName}")))
      }
    }

    /** Battery optimisation delays alarms on many phones (Xiaomi, Oppo, Vivo, Samsung). */
    Function("batteryOptimised") {
      !context.getSystemService(PowerManager::class.java).isIgnoringBatteryOptimizations(context.packageName)
    }
    Function("openBatterySettings") { open(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)) }

    /** Settings → Sound: Android's own page for the reminder channel (sound, vibration, lock screen). */
    Function("openSoundSettings") { alarm: Boolean ->
      val channel = Alarms.channelFor(alarm)
      Alarms.ensureChannel(context, channel)
      open(Intent(Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS)
        .putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName).putExtra(Settings.EXTRA_CHANNEL_ID, channel))
    }

    /** Settings → Alarm volume: the system volume panel (alarm volume is the phone's, shared with the clock). */
    Function("openVolume") {
      open(Intent(if (Build.VERSION.SDK_INT >= 29) Settings.Panel.ACTION_VOLUME else Settings.ACTION_SOUND_SETTINGS))
    }
  }
}
