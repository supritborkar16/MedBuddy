import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { useConfirm } from '@/components/Confirm';
import { useTabInset } from '@/components/GlassTabBar';
import { Avatar, Big, Button, Card, CardHeader, Icon, LoadState, Pill, Screen, SectionHead, T, useLoad } from '@/components/ui';
import { PickerSheet, TimePreview, pad2, range } from '@/components/WheelPicker';
import { Dose, DoseStatus, Summary, api } from '@/lib/api';
import { syncReminders } from '@/lib/reminders';
import { useSettings } from '@/lib/settings';
import { ALERT_LABEL, ColorKey, Colors, OUTCOME_LABEL, fmtExpiry, fmtLongDay, fmtTime, outcomeColor, radius, useColors } from '@/lib/theme';

const TAG: Partial<Record<DoseStatus, [string, ColorKey, ColorKey]>> = {
  skipped: ['Skipped', 'gray', 'graySoft'], snoozed: ['Snoozed', 'orange', 'orangeSoft'], missed: ['Missed', 'red', 'redSoft'],
};
const HOURS = range(0, 23).map((h) => ({ label: pad2(h), value: pad2(h) }));
const MINUTES = range(0, 59).map((m) => ({ label: pad2(m), value: pad2(m) }));

function Ring({ value, total, c }: { value: number; total: number; c: Colors }) {
  const r = 28, len = 2 * Math.PI * r;
  return (
    <Svg width={68} height={68} viewBox="0 0 68 68" style={{ transform: [{ rotate: '-90deg' }] }}>
      <Circle cx={34} cy={34} r={r} stroke={c.greenSoft} strokeWidth={9} fill="none" />
      <Circle cx={34} cy={34} r={r} stroke={c.green} strokeWidth={9} fill="none" strokeLinecap="round"
        strokeDasharray={len} strokeDashoffset={total ? len * (1 - value / total) : len} />
    </Svg>
  );
}

/** Status under the dose ring. A missed dose is never "all logged" (issue #13). */
function statusLine(d: Summary) {
  const missed = d.doses.filter((x) => x.status === 'missed').length;
  const m = missed ? `${missed} dose${missed === 1 ? '' : 's'} missed today` : '';
  if (d.next_dose) return `Next: ${d.next_dose.brand_name} at ${fmtTime(d.next_dose.time)}${m ? ` · ${m}` : ''}`;
  return m || (d.total_today ? 'All doses logged for today' : 'No doses scheduled today.');
}

export default function SummaryScreen() {
  const c = useColors();
  const { data, error, loading, reload } = useLoad(api.summary);
  const [open, setOpen] = useState<string | null>(null);
  const [editing, setEditing] = useState<Dose | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const { settings } = useSettings();
  const snooze = settings.snoozeMinutes;
  const inset = useTabInset();
  const confirm = useConfirm();
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 1800); return () => clearTimeout(t); }, [toast]);

  async function log(d: Dose, status: 'taken' | 'skipped' | 'snoozed') {
    try {
      await api.logDose({ medication_id: d.medication_id, scheduled_for: d.scheduled_for, status, snooze_minutes: snooze });
      if (settings.haptics && status === 'taken') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setOpen(null);
      setToast(status === 'taken' ? `${d.brand_name} logged as taken` : status === 'skipped' ? `${d.brand_name} skipped` : `${d.brand_name} snoozed ${snooze} min`);
      reload();
    } catch (e) {
      await confirm({ title: 'Could not log dose', message: (e as Error).message, cancel: null, icon: 'alert-circle' });
    }
  }

  /** Tap a time in the schedule to move that daily dose; reminders are rescheduled to match. */
  async function moveTime(d: Dose, to: string) {
    setEditing(null);
    if (to === d.time) return;
    try {
      const m = (await api.medications('active')).find((x) => x.id === d.medication_id);
      if (!m) throw new Error('This medicine is no longer in your current list.');
      if (m.times.includes(to)) throw new Error(`${d.brand_name} already has a dose at ${to}.`);
      await api.updateMedication(m.id, { times: m.times.map((t) => (t === d.time ? to : t)) });
      await syncReminders();
      setToast(`${d.brand_name} moved to ${fmtTime(to)}`);
      reload();
    } catch (e) {
      await confirm({ title: 'Could not change the time', message: (e as Error).message, cancel: null, icon: 'alert-circle' });
    }
  }

  const safetyCol = data ? outcomeColor(c, data.safety.outcome) : c.gray;
  return (
    <Screen title="Summary" eyebrow={data ? fmtLongDay(data.date) : ' '} loading={loading} onRefresh={reload} testID="summary-screen"
      right={<Pressable testID="open-settings" accessibilityRole="button" accessibilityLabel="Profile and settings" hitSlop={8}
        onPress={() => router.push('/settings')} style={({ pressed }) => pressed && { opacity: 0.6 }}><Avatar size={36} /></Pressable>}
      footer={toast ? <View pointerEvents="none" style={[st.toast, { backgroundColor: c.accent, bottom: inset }]}><T v="subhead" color={c.onAccent}>{toast}</T></View> : null}>
      <LoadState loading={loading} error={error} hasData={!!data} onRetry={reload} />
      {data && (
        <>
          <Card testID="doses-card">
            <CardHeader icon="pill" color={c.fg} title="Today’s Doses" right="Now" />
            <View style={st.ringRow}>
              <Ring value={data.taken_today} total={data.total_today} c={c} />
              <View style={{ flex: 1, gap: 2 }}>
                <Big value={data.taken_today} unit={`of ${data.total_today} taken`} />
                <T v="footnote" color={c.fg2} testID="next-dose">
                  {statusLine(data)}
                </T>
              </View>
            </View>
          </Card>

          {data.doses.length > 0 && <SectionHead>Schedule</SectionHead>}
          {data.doses.length > 0 && (
            <Card style={{ paddingVertical: 0, paddingHorizontal: 0, gap: 0 }}>
              {data.doses.map((d, i) => {
                const key = `${d.medication_id}-${d.time}`;
                const taken = d.status === 'taken';
                const tag = TAG[d.status];
                const sub = [d.ingredients_text, d.dose_text].filter(Boolean).join(' · ');
                return (
                  <View key={key}>
                    {i > 0 ? <View style={[st.sep, { backgroundColor: c.sep }]} /> : null}
                    <View style={st.dose}>
                      <Pressable testID={`time-${d.brand_name}-${d.time}`} accessibilityRole="button" hitSlop={6}
                        accessibilityLabel={`${d.brand_name} at ${d.time}. Change time`} onPress={() => setEditing(d)}
                        style={({ pressed }) => [st.time, { backgroundColor: c.fill }, pressed && { opacity: 0.6 }]}>
                        <T v="subhead" style={{ fontVariant: ['tabular-nums'] }}>{d.time}</T>
                      </Pressable>
                      <Pressable testID={`dose-${d.brand_name}-${d.time}`} accessibilityRole="button" style={st.doseMain}
                        accessibilityLabel={`${d.time} ${d.brand_name}${tag ? `, ${tag[0]}` : taken ? ', taken' : ''}. Show options`}
                        onPress={() => setOpen(open === key ? null : key)}>
                        <View style={{ flex: 1 }}>
                          <T numberOfLines={1}>{d.brand_name}</T>
                          {/* Only when there is something to say: an empty line pushed the name off-centre. */}
                          {sub ? <T v="footnote" color={c.fg2} numberOfLines={2}>{sub}</T> : null}
                        </View>
                        {tag ? <Pill text={tag[0]} color={c[tag[1]]} soft={c[tag[2]]} /> : null}
                      </Pressable>
                      <Pressable testID={`check-${d.brand_name}-${d.time}`} accessibilityRole="checkbox" accessibilityState={{ checked: taken }}
                        accessibilityLabel={`Mark ${d.brand_name} at ${d.time} as taken`} hitSlop={10} disabled={taken}
                        onPress={() => log(d, 'taken')}
                        style={[st.check, { borderColor: taken ? c.green : c.fg3, backgroundColor: taken ? c.green : 'transparent' }]}>
                        {taken ? <Icon name="checkmark" size={16} color="#FFFFFF" strokeWidth={3} /> : null}
                      </Pressable>
                    </View>
                    {open === key && (
                      <View style={st.actions}>
                        {!taken ? <Button title="Taken" testID="dose-action-taken" onPress={() => log(d, 'taken')} /> : null}
                        <View style={{ flexDirection: 'row', gap: 8 }}>
                          <View style={{ flex: 1 }}><Button kind="plain" title="Skip" testID="dose-action-skip" onPress={() => log(d, 'skipped')} /></View>
                          <View style={{ flex: 1 }}><Button kind="plain" title={`Snooze ${snooze} min`} testID="dose-action-snooze" onPress={() => log(d, 'snoozed')} /></View>
                        </View>
                      </View>
                    )}
                  </View>
                );
              })}
            </Card>
          )}

          <SectionHead>Pinned</SectionHead>
          {data.batch_alerts.map((b) => (
            <Card key={b.medication_id} testID="pinned-batch" label="Batch alert" onPress={() => router.push(`/medication/${b.medication_id}`)}>
              <CardHeader icon="batch-alert" color={c.red} title="Batch Alert" right={`Batch ${b.batch_no}`} chevron />
              <T v="title2" color={c.red}>{ALERT_LABEL[b.alerts[0].alert_type]}</T>
              <T v="footnote" color={c.fg2}>{b.brand_name}: a stored alert names this batch. Show the pack to your pharmacist or doctor.</T>
            </Card>
          ))}
          <Card testID="pinned-safety" label="Safety check" onPress={() => router.navigate('/safety')}>
            <CardHeader icon="shield-checkmark" color={safetyCol} title="Safety Check" right="Today" chevron />
            {data.medication_count === 0 ? <T v="footnote" color={c.fg2}>Add your medicines to check them together.</T> : (
              <>
                {data.safety.interactions > 0 ? <Big value={data.safety.pairs} color={c.red} unit={`medicine pair${data.safety.pairs > 1 ? 's' : ''} flagged`} />
                  : <T v="title2" color={safetyCol}>{OUTCOME_LABEL[data.safety.outcome]}</T>}
                <T v="footnote" color={c.fg2}>
                  {data.safety.headline ? `${data.safety.headline.a.brand_name} with ${data.safety.headline.b.brand_name}. Talk to your doctor or pharmacist.`
                    : [data.safety.duplicates && `${data.safety.duplicates} duplicate ingredient`, data.safety.unable && `${data.safety.unable} unable to assess`]
                      .filter(Boolean).join(' · ') || `Across ${data.medication_count} current medicines.`}
                </T>
              </>
            )}
          </Card>
          {data.expiry && (
            <Card testID="pinned-expiry" label="Expiry" onPress={() => router.push(`/medication/${data.expiry!.medication_id}`)}>
              <CardHeader icon="expiry" color={data.expiry.status === 'expired' ? c.red : data.expiry.status === 'ok' ? c.fg : c.orange} title="Expiry"
                right={data.expiry.batch_no ? `Batch ${data.expiry.batch_no}` : undefined} chevron />
              {data.expiry.status === 'expired' ? <Big value="Expired" color={c.red} />
                : <Big value={data.expiry.days_left ?? '—'} unit="days left" color={data.expiry.status === 'expires_soon' ? c.orange : undefined} />}
              <T v="footnote" color={c.fg2}>{data.expiry.brand_name} {data.expiry.status === 'expired' ? 'expired' : 'expires'} {fmtExpiry(data.expiry.expiry_date)}.</T>
            </Card>
          )}
          <Card testID="pinned-adherence" label="Adherence" onPress={() => router.navigate('/timeline')}>
            <CardHeader icon="stats-chart" color={c.green} title="Adherence" right="7 days" chevron />
            <Big value={data.adherence_7d.percent ?? '—'} unit={data.adherence_7d.percent == null ? undefined : '%'} />
            <T v="footnote" color={c.fg2}>
              {data.adherence_7d.due ? `${data.adherence_7d.taken} of ${data.adherence_7d.due} doses logged as taken.` : 'No doses due yet.'}
            </T>
          </Card>

          {data.medication_count === 0 && (
            <Button title="Add Medicine" testID="summary-add" onPress={() => router.push('/add')} />
          )}
        </>
      )}
      <PickerSheet visible={!!editing} testID="dose-time-picker" title="Change dose time" icon="alarm" accent={c.indigo}
        preview={([h, m]) => <TimePreview hh={h} mm={m} />}
        note={editing ? `Moves ${editing.brand_name}’s daily ${editing.time} dose and its reminder. Other times stay as they are.` : undefined}
        columns={[{ key: 'hour', label: 'Hour', options: HOURS }, { key: 'minute', label: 'Minute', options: MINUTES }]}
        value={editing ? editing.time.split(':') : ['09', '00']} onCancel={() => setEditing(null)}
        onDone={([h, m]) => editing && moveTime(editing, `${h}:${m}`)} />
    </Screen>
  );
}

const st = StyleSheet.create({
  sep: { position: 'absolute', top: 0, left: 84, right: 0, height: StyleSheet.hairlineWidth },
  ringRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  dose: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, minHeight: 64 },
  doseMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, minHeight: 64 },
  time: { width: 56, minHeight: 32, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  check: { width: 28, height: 28, borderRadius: 14, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  actions: { gap: 8, paddingBottom: 12, paddingHorizontal: 16 },
  toast: { position: 'absolute', left: 16, right: 16, borderRadius: radius.lg, paddingHorizontal: 14, paddingVertical: 12 },
});
