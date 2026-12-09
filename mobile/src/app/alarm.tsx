import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useConfirm } from '@/components/Confirm';
import { Button, MedToken, Screen, T } from '@/components/ui';
import { api } from '@/lib/api';
import { alarmModule, checkStock } from '@/lib/reminders';
import { useSettings } from '@/lib/settings';
import { clock, type, useColors } from '@/lib/theme';

type Alarm = { id: number; hour: number; minute: number; title: string; body: string; medicationId: number; form?: string; date?: string;
  test?: boolean; kind?: string; left?: number };

/** Opened by the native dose alarm (medbuddy://alarm?...) while it rings. Any answer silences it. */
export default function AlarmScreen() {
  const c = useColors();
  const confirm = useConfirm();
  const { settings } = useSettings();
  const p = useLocalSearchParams<{ alarm?: string; date?: string; time?: string }>();
  const [busy, setBusy] = useState(false);
  let a: Alarm | null = null;
  try { a = p.alarm ? JSON.parse(p.alarm) : null; } catch { a = null; }

  useEffect(() => {
    alarmModule?.setShowWhenLocked(true);
    return () => alarmModule?.setShowWhenLocked(false);
  }, []);

  async function answer(status: 'taken' | 'skipped' | 'snoozed') {
    alarmModule?.stop(a?.id);
    if (!a || a.test) { router.replace('/'); return; } // Settings → Send a test reminder logs nothing
    // A snooze from a nudge rings as a dose again; its ring-again count starts over.
    if (status === 'snoozed') alarmModule?.snooze(JSON.stringify({ ...a, kind: undefined, left: undefined, date: p.date }), settings.snoozeMinutes);
    setBusy(true);
    try {
      await api.logDose({ medication_id: a.medicationId, scheduled_for: `${p.date}T${p.time}:00`, status, snooze_minutes: settings.snoozeMinutes });
      if (status === 'taken') checkStock();
    } catch (e) {
      await confirm({ title: 'Could not log the dose', message: `${(e as Error).message}\nLog it on Home when you are back online.`, cancel: null, icon: 'alert-circle' });
    }
    setBusy(false);
    router.replace('/');
  }

  return (
    <Screen testID="alarm-screen" eyebrow="Dose alarm" title=" ">
      <View style={st.mid}>
        {a ? <MedToken id={a.medicationId} form={a.form} size={96} /> : null}
        <T fixed style={[type.hero, { color: c.fg, fontSize: 80, lineHeight: 86 }]} testID="alarm-time">{p.time ? clock(p.time) : ''}</T>
        <T v="title2" style={{ textAlign: 'center' }}>{a ? `Time for ${a.title}` : 'Time for your medicine'}</T>
        {a?.body ? <T v="callout" color={c.fg2} style={{ textAlign: 'center' }}>{a.body}</T> : null}
      </View>
      <Button title="Taken" testID="alarm-taken" busy={busy} onPress={() => answer('taken')} />
      <Button kind="plain" title={`Snooze ${settings.snoozeMinutes} min`} testID="alarm-snooze" disabled={busy} onPress={() => answer('snoozed')} />
      <Button kind="plain" title="Skip this dose" testID="alarm-skip" disabled={busy} onPress={() => answer('skipped')} />
    </Screen>
  );
}

const st = StyleSheet.create({
  mid: { alignItems: 'center', gap: 14, paddingTop: 60, paddingBottom: 40 },
});
