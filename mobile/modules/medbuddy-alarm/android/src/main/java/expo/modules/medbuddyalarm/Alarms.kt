package expo.modules.medbuddyalarm

import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.RingtoneManager
import android.net.Uri
import android.os.Build
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Locale

/** Daily dose alarms: AlarmManager alarm-clock triggers that post an insistent (looping) alarm-sound notification
 * with a full-screen intent into the app's /alarm screen. The list lives in SharedPreferences so reboots keep it. */
object Alarms {
  private const val CHANNEL = "dose-alarm-v1"
  private const val PREFS = "medbuddy_alarms"
  private const val ACTION = "com.medbuddy.DOSE_ALARM"
  const val RING_ID = 0x4d42
  private const val RING_MS = 10 * 60 * 1000L // stop ringing after 10 min, like a clock alarm

  private fun prefs(ctx: Context) = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
  private fun alarmManager(ctx: Context) = ctx.getSystemService(Context.ALARM_SERVICE) as AlarmManager

  /** Replace every daily alarm. json: [{id, hour, minute, title, body, medicationId}] */
  fun setAll(ctx: Context, json: String) {
    val old = JSONArray(prefs(ctx).getString("alarms", "[]"))
    for (i in 0 until old.length()) cancel(ctx, old.getJSONObject(i).getInt("id"))
    prefs(ctx).edit().putString("alarms", json).apply()
    scheduleSaved(ctx)
  }

  fun scheduleSaved(ctx: Context) {
    val list = JSONArray(prefs(ctx).getString("alarms", "[]"))
    for (i in 0 until list.length()) {
      val a = list.getJSONObject(i)
      a.put("daily", true)
      setAt(ctx, next(a.getInt("hour"), a.getInt("minute")), a)
    }
  }

  /** Ring again for the same dose (same date and time) after [minutes]. */
  fun snooze(ctx: Context, json: String, minutes: Int) {
    val a = JSONObject(json)
    a.put("daily", false)
    setAt(ctx, System.currentTimeMillis() + minutes * 60_000L, a)
  }

  fun next(hour: Int, minute: Int): Long {
    val c = Calendar.getInstance().apply {
      set(Calendar.HOUR_OF_DAY, hour); set(Calendar.MINUTE, minute); set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0)
    }
    if (c.timeInMillis <= System.currentTimeMillis()) c.add(Calendar.DAY_OF_YEAR, 1)
    return c.timeInMillis
  }

  // A snooze uses the negated id, so it never replaces the next daily alarm for the same dose.
  private fun code(a: JSONObject) = if (a.optBoolean("daily", true)) a.getInt("id") else -a.getInt("id")

  private fun broadcast(ctx: Context, code: Int, a: JSONObject?, flags: Int): PendingIntent? {
    val i = Intent(ctx, AlarmReceiver::class.java).setAction(ACTION)
    if (a != null) i.putExtra("alarm", a.toString())
    return PendingIntent.getBroadcast(ctx, code, i, flags or PendingIntent.FLAG_IMMUTABLE)
  }

  private fun cancel(ctx: Context, id: Int) {
    for (c in listOf(id, -id)) broadcast(ctx, c, null, PendingIntent.FLAG_NO_CREATE)?.let { alarmManager(ctx).cancel(it); it.cancel() }
  }

  private fun setAt(ctx: Context, at: Long, a: JSONObject) {
    val pi = broadcast(ctx, code(a), a, PendingIntent.FLAG_UPDATE_CURRENT)!!
    val am = alarmManager(ctx)
    try {
      // Alarm-clock alarms fire exactly, even in Doze, and show the alarm icon in the status bar.
      am.setAlarmClock(AlarmManager.AlarmClockInfo(at, openApp(ctx, a, 0)), pi)
    } catch (e: SecurityException) {
      am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi) // exact alarms not allowed: ring a little late instead
    }
  }

  private fun openApp(ctx: Context, a: JSONObject, code: Int): PendingIntent {
    val date = a.optString("date").ifEmpty { SimpleDateFormat("yyyy-MM-dd", Locale.US).format(System.currentTimeMillis()) }
    val time = String.format(Locale.US, "%02d:%02d", a.getInt("hour"), a.getInt("minute"))
    val uri = Uri.Builder().scheme("medbuddy").authority("alarm")
      .appendQueryParameter("mid", a.getInt("medicationId").toString())
      .appendQueryParameter("name", a.getString("title"))
      .appendQueryParameter("dose", a.optString("body"))
      .appendQueryParameter("date", date).appendQueryParameter("time", time)
      .appendQueryParameter("alarm", a.toString())
      .build()
    val i = Intent(Intent.ACTION_VIEW, uri).setPackage(ctx.packageName)
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    return PendingIntent.getActivity(ctx, code, i, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  }

  private fun ensureChannel(ctx: Context) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val sound = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM) ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE)
    val ch = NotificationChannel(CHANNEL, "Dose alarms", NotificationManager.IMPORTANCE_HIGH).apply {
      description = "Rings like an alarm at each dose time until you answer it"
      setSound(sound, AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM)
        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
      enableVibration(true)
      vibrationPattern = longArrayOf(0, 900, 500, 900, 500)
      lockscreenVisibility = Notification.VISIBILITY_PUBLIC
      setBypassDnd(true)
    }
    ctx.getSystemService(NotificationManager::class.java).createNotificationChannel(ch)
  }

  /** Post the ringing notification. FLAG_INSISTENT repeats its alarm sound and vibration until it is cancelled. */
  fun ring(ctx: Context, a: JSONObject) {
    if (!a.has("date")) a.put("date", SimpleDateFormat("yyyy-MM-dd", Locale.US).format(System.currentTimeMillis()))
    ensureChannel(ctx)
    val open = openApp(ctx, a, a.getInt("id"))
    @Suppress("DEPRECATION")
    val b = (if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) Notification.Builder(ctx, CHANNEL) else Notification.Builder(ctx))
      .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
      .setContentTitle("Time for ${a.getString("title")}")
      .setContentText(a.optString("body").ifEmpty { "Tap to log this dose" })
      .setCategory(Notification.CATEGORY_ALARM)
      .setPriority(Notification.PRIORITY_MAX)
      .setVisibility(Notification.VISIBILITY_PUBLIC)
      .setOngoing(true)
      .setContentIntent(open)
      .setFullScreenIntent(open, true)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) b.setTimeoutAfter(RING_MS)
    val n = b.build()
    n.flags = n.flags or Notification.FLAG_INSISTENT
    ctx.getSystemService(NotificationManager::class.java).notify(RING_ID, n)
  }

  fun stop(ctx: Context) = ctx.getSystemService(NotificationManager::class.java).cancel(RING_ID)
}
