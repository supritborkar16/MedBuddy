package expo.modules.medbuddyalarm

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import org.json.JSONObject

class AlarmReceiver : BroadcastReceiver() {
  override fun onReceive(ctx: Context, intent: Intent) {
    val a = JSONObject(intent.getStringExtra("alarm") ?: return)
    if (a.optString("kind") == "nudge") Alarms.nudge(ctx, a) else Alarms.ring(ctx, JSONObject(a.toString()))
    if (a.optBoolean("daily", true)) Alarms.scheduleSaved(ctx) // queue tomorrow's ring
  }
}

/** Alarms do not survive a reboot or an app update: set them again from the saved list. */
class BootReceiver : BroadcastReceiver() {
  override fun onReceive(ctx: Context, intent: Intent) = Alarms.scheduleSaved(ctx)
}
