package expo.modules.medbuddyalarm

import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class MedbuddyAlarmModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("MedbuddyAlarm")

    Function("setAlarms") { json: String -> Alarms.setAll(context, json) }
    Function("snooze") { json: String, minutes: Int -> Alarms.snooze(context, json, minutes) }
    Function("stop") { Alarms.stop(context) }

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

    /** Android 14+ lets users turn off full-screen alarms per app. */
    Function("canFullScreen") {
      Build.VERSION.SDK_INT < 34 || context.getSystemService(NotificationManager::class.java).canUseFullScreenIntent()
    }
    Function("openFullScreenSettings") {
      if (Build.VERSION.SDK_INT >= 34) {
        context.startActivity(Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, Uri.parse("package:${context.packageName}"))
          .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      }
    }
  }
}
