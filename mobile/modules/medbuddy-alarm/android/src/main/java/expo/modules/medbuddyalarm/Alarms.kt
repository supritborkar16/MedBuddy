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

/** Daily dose reminders: AlarmManager alarm-clock triggers that post either an insistent (looping) alarm with a
 * full-screen intent into the app's /alarm screen, or a plain notification (Settings → Ring like an alarm off).
 * The list and the Settings that shape it live in SharedPreferences, so reboots and the receiver can read them. */
object Alarms {
  private const val CHANNEL = "dose-alarm-v1"
  private const val NOTE_CHANNEL = "dose-note-v1"
  private const val NUDGE_CHANNEL = "dose-nudge-v1"
  private const val NOTES_CHANNEL = "medicine-notes-v1"
  private const val PREFS = "medbuddy_alarms"
  private const val ACTION = "com.medbuddy.DOSE_ALARM"
  const val RING_ID = 0x4d42
  private const val NUDGE_ID = 0x4d43
  private const val NUDGE_BIT = 0x40000000
  private const val NOTE_BIT = 0x20000000
  private const val RING_MS = 10 * 60 * 1000L // stop ringing after 10 min, like a clock alarm

  /** Settings → Reminders, as the JS side sends them. */
  private class Config(o: JSONObject) {
    val alarm = o.optBoolean("alarm", true)
    val ringAgain = o.optInt("ringAgain", 0)
    val againMinutes = o.optInt("againMinutes", 10)
    val nudgeMinutes = o.optInt("nudgeMinutes", 0)
    val quietFrom = o.optString("quietFrom") // "HH:MM", or "" when quiet hours are off
    val quietTo = o.optString("quietTo")
    val weekendShift = o.optInt("weekendShift", 0) // minutes later on Saturday and Sunday
    val hideNames = o.optBoolean("hideNames", false)
  }

  private fun prefs(ctx: Context) = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
  private fun alarmManager(ctx: Context) = ctx.getSystemService(Context.ALARM_SERVICE) as AlarmManager
  private fun config(ctx: Context) = Config(JSONObject(prefs(ctx).getString("config", "{}")!!))

  /** Replace every daily reminder. json: [{id, hour, minute, title, body, medicationId, form}]; config: see Config. */
  fun setAll(ctx: Context, json: String, configJson: String) {
    val old = JSONArray(prefs(ctx).getString("alarms", "[]"))
    for (i in 0 until old.length()) cancel(ctx, old.getJSONObject(i).getInt("id"))
    prefs(ctx).edit().putString("alarms", json).putString("config", configJson).apply()
    scheduleSaved(ctx)
  }

  fun scheduleSaved(ctx: Context) {
    val list = JSONArray(prefs(ctx).getString("alarms", "[]"))
    val shift = config(ctx).weekendShift
    for (i in 0 until list.length()) {
      val a = list.getJSONObject(i)
      a.put("daily", true)
      setAt(ctx, next(a.getInt("hour"), a.getInt("minute"), shift), a)
    }
  }

  /** Expiry notes: [{id, at (epoch ms), title, body}], replaced as a set and kept for reboots. Plain notes, not alarms. */
  fun setNotes(ctx: Context, json: String) {
    val old = JSONArray(prefs(ctx).getString("notes", "[]"))
    for (i in 0 until old.length()) cancelCode(ctx, old.getJSONObject(i).getInt("id") or NOTE_BIT)
    prefs(ctx).edit().putString("notes", json).apply()
    scheduleNotes(ctx)
  }

  fun scheduleNotes(ctx: Context) {
    val list = JSONArray(prefs(ctx).getString("notes", "[]"))
    for (i in 0 until list.length()) {
      val n = list.getJSONObject(i).put("kind", "note")
      val at = n.getLong("at")
      if (at <= System.currentTimeMillis()) continue
      val pi = broadcast(ctx, n.getInt("id") or NOTE_BIT, n, PendingIntent.FLAG_UPDATE_CURRENT)!!
      alarmManager(ctx).setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi) // a few minutes late is fine for a note
    }
  }

  /** An expiry or running-low note: shown once, opens the app. */
  fun note(ctx: Context, n: JSONObject) {
    ensureChannel(ctx, NOTES_CHANNEL)
    val launch = ctx.packageManager.getLaunchIntentForPackage(ctx.packageName)
    val b = builder(ctx, NOTES_CHANNEL)
      .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
      .setContentTitle(n.getString("title"))
      .setContentText(n.optString("body"))
      .setAutoCancel(true)
    if (launch != null) b.setContentIntent(PendingIntent.getActivity(ctx, n.getInt("id") or NOTE_BIT, launch,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE))
    ctx.getSystemService(NotificationManager::class.java).notify(n.getInt("id") or NOTE_BIT, b.build())
  }

  /** Ring again for the same dose (same date and time) after [minutes]. */
  fun snooze(ctx: Context, json: String, minutes: Int) {
    val a = JSONObject(json)
    a.put("daily", false)
    setAt(ctx, System.currentTimeMillis() + minutes * 60_000L, a)
  }

  /** Settings → Send a test reminder: rings in a few seconds the way a real dose would, and logs nothing. */
  fun test(ctx: Context) {
    val now = Calendar.getInstance()
    val a = JSONObject().put("id", 1).put("hour", now.get(Calendar.HOUR_OF_DAY)).put("minute", now.get(Calendar.MINUTE))
      .put("title", "Test reminder").put("body", "This is how your doses will ring").put("medicationId", 0)
      .put("test", true).put("daily", false)
    setAt(ctx, System.currentTimeMillis() + 5_000L, a)
  }

  private fun weekend(c: Calendar) = c.get(Calendar.DAY_OF_WEEK).let { it == Calendar.SATURDAY || it == Calendar.SUNDAY }

  /** Next ring for a daily time; Saturday and Sunday ring [shift] minutes later (the dose keeps its own time). */
  fun next(hour: Int, minute: Int, shift: Int = 0): Long {
    for (day in 0..1) {
      val c = Calendar.getInstance().apply {
        add(Calendar.DAY_OF_YEAR, day)
        set(Calendar.HOUR_OF_DAY, hour); set(Calendar.MINUTE, minute); set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0)
      }
      if (weekend(c)) c.add(Calendar.MINUTE, shift)
      if (c.timeInMillis > System.currentTimeMillis()) return c.timeInMillis
    }
    return System.currentTimeMillis() + 24 * 3600_000L // unreachable: tomorrow is always later than now
  }

  private fun minutesOf(hhmm: String) = hhmm.split(":").let { it[0].toInt() * 60 + it[1].toInt() }

  /** A nudge that falls in quiet hours waits until they end. Dose reminders themselves always ring. */
  private fun outOfQuiet(cfg: Config, at: Long): Long {
    if (cfg.quietFrom.isEmpty() || cfg.quietTo.isEmpty()) return at
    val c = Calendar.getInstance().apply { timeInMillis = at }
    val now = c.get(Calendar.HOUR_OF_DAY) * 60 + c.get(Calendar.MINUTE)
    val from = minutesOf(cfg.quietFrom)
    val to = minutesOf(cfg.quietTo)
    val quiet = if (from <= to) now in from until to else now >= from || now < to
    if (!quiet) return at
    var wait = to - now
    if (wait <= 0) wait += 24 * 60
    return at + wait * 60_000L
  }

  // Codes: a daily ring uses the id; a snooze or ring-again the negated id (never replaces tomorrow's ring);
  // a missed-dose nudge the id with a high bit set.
  private fun code(a: JSONObject): Int = when {
    a.optString("kind") == "nudge" -> a.getInt("id") or NUDGE_BIT
    a.optBoolean("daily", true) -> a.getInt("id")
    else -> -a.getInt("id")
  }

  private fun broadcast(ctx: Context, code: Int, a: JSONObject?, flags: Int): PendingIntent? {
    val i = Intent(ctx, AlarmReceiver::class.java).setAction(ACTION)
    if (a != null) i.putExtra("alarm", a.toString())
    return PendingIntent.getBroadcast(ctx, code, i, flags or PendingIntent.FLAG_IMMUTABLE)
  }

  private fun cancelCode(ctx: Context, code: Int) {
    broadcast(ctx, code, null, PendingIntent.FLAG_NO_CREATE)?.let { alarmManager(ctx).cancel(it); it.cancel() }
  }

  private fun cancel(ctx: Context, id: Int) {
    for (c in listOf(id, -id, id or NUDGE_BIT)) cancelCode(ctx, c)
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

  private fun today() = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(System.currentTimeMillis())

  private fun openApp(ctx: Context, a: JSONObject, code: Int): PendingIntent {
    val date = a.optString("date").ifEmpty { today() }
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

  /** Channels are fixed once made; Settings → Sound opens Android's page for [id] so the user picks sound and vibration. */
  fun ensureChannel(ctx: Context, id: String) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val nm = ctx.getSystemService(NotificationManager::class.java)
    if (nm.getNotificationChannel(id) != null) return
    val ch = when (id) {
      CHANNEL -> NotificationChannel(id, "Dose alarms", NotificationManager.IMPORTANCE_HIGH).apply {
        description = "Rings like an alarm at each dose time until you answer it"
        val sound = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM) ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE)
        setSound(sound, AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM)
          .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
        enableVibration(true)
        vibrationPattern = longArrayOf(0, 900, 500, 900, 500)
        setBypassDnd(true)
      }
      NOTE_CHANNEL -> NotificationChannel(id, "Dose reminders", NotificationManager.IMPORTANCE_HIGH).apply {
        description = "One notification at each dose time"
        enableVibration(true)
      }
      NOTES_CHANNEL -> NotificationChannel(id, "Expiry and running low", NotificationManager.IMPORTANCE_DEFAULT).apply {
        description = "A note before a pack expires or when it is nearly empty"
      }
      else -> NotificationChannel(id, "Missed-dose nudges", NotificationManager.IMPORTANCE_DEFAULT).apply {
        description = "A quiet note when a dose stays unanswered"
      }
    }
    ch.lockscreenVisibility = Notification.VISIBILITY_PRIVATE
    nm.createNotificationChannel(ch)
  }

  fun channelFor(alarm: Boolean) = if (alarm) CHANNEL else NOTE_CHANNEL

  @Suppress("DEPRECATION")
  private fun builder(ctx: Context, channel: String) =
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) Notification.Builder(ctx, channel) else Notification.Builder(ctx)

  /** Settings → On the lock screen: hide names. The locked screen shows a version without the medicine. */
  private fun privacy(ctx: Context, b: Notification.Builder, cfg: Config, channel: String, text: String) {
    b.setVisibility(if (cfg.hideNames) Notification.VISIBILITY_PRIVATE else Notification.VISIBILITY_PUBLIC)
    if (cfg.hideNames) b.setPublicVersion(builder(ctx, channel).setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
      .setContentTitle(text).build())
  }

  /** Post the reminder, then queue its follow-ups (ring again, missed-dose nudge) unless the user answers first. */
  @Suppress("DEPRECATION")
  fun ring(ctx: Context, a: JSONObject) {
    if (!a.has("date")) a.put("date", today())
    val cfg = config(ctx)
    val test = a.optBoolean("test", false)
    val channel = channelFor(cfg.alarm || test)
    ensureChannel(ctx, channel)
    val open = openApp(ctx, a, a.getInt("id"))
    val b = builder(ctx, channel)
      .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
      .setContentTitle("Time for ${a.getString("title")}")
      .setContentText(a.optString("body").ifEmpty { "Tap to log this dose" })
      .setCategory(if (cfg.alarm || test) Notification.CATEGORY_ALARM else Notification.CATEGORY_REMINDER)
      .setContentIntent(open)
      .setAutoCancel(!cfg.alarm)
    privacy(ctx, b, cfg, channel, "Time for your medicine")
    if (cfg.alarm || test) {
      b.setPriority(Notification.PRIORITY_MAX).setOngoing(true).setFullScreenIntent(open, true)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) b.setTimeoutAfter(RING_MS)
    } else b.setPriority(Notification.PRIORITY_HIGH)
    val n = b.build()
    if (cfg.alarm || test) n.flags = n.flags or Notification.FLAG_INSISTENT
    ctx.getSystemService(NotificationManager::class.java).notify(RING_ID, n)
    if (test) return

    val left = a.optInt("left", cfg.ringAgain)
    if (left > 0) {
      val wait = (if (cfg.alarm) RING_MS else 0L) + cfg.againMinutes * 60_000L
      setAt(ctx, System.currentTimeMillis() + wait, JSONObject(a.toString()).put("daily", false).put("left", left - 1))
    }
    if (cfg.nudgeMinutes > 0 && a.optBoolean("daily", true)) {
      val at = outOfQuiet(cfg, System.currentTimeMillis() + cfg.nudgeMinutes * 60_000L)
      setAt(ctx, at, JSONObject(a.toString()).put("kind", "nudge").put("daily", false))
    }
  }

  /** Settings → Missed-dose nudge: one quiet note, no sound loop, no full screen. */
  fun nudge(ctx: Context, a: JSONObject) {
    val cfg = config(ctx)
    ensureChannel(ctx, NUDGE_CHANNEL)
    val b = builder(ctx, NUDGE_CHANNEL)
      .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
      .setContentTitle("Did you take ${a.getString("title")}?")
      .setContentText(String.format(Locale.US, "Due at %02d:%02d. Tap to log it.", a.getInt("hour"), a.getInt("minute")))
      .setContentIntent(openApp(ctx, a, a.getInt("id") or NUDGE_BIT))
      .setAutoCancel(true)
    privacy(ctx, b, cfg, NUDGE_CHANNEL, "A dose is waiting to be logged")
    ctx.getSystemService(NotificationManager::class.java).notify(NUDGE_ID, b.build())
  }

  /** Answered: silence it, and drop that dose's pending ring-again and nudge when [id] is known. */
  fun stop(ctx: Context, id: Int?) {
    val nm = ctx.getSystemService(NotificationManager::class.java)
    nm.cancel(RING_ID)
    if (id == null) return
    nm.cancel(NUDGE_ID)
    cancelCode(ctx, -id)
    cancelCode(ctx, id or NUDGE_BIT)
  }
}
