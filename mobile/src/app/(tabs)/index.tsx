import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { Big, Button, Card, CardHeader, GroupLabel, Notice, Screen, useLoad } from '@/components/ui';
import { Dose, DoseStatus, api } from '@/lib/api';
import { OUTCOME_LABEL, fmtDate, fmtTime, outcomeColor, useColors } from '@/lib/theme';

const STATUS: Record<DoseStatus, { label: string; icon: 'checkmark-circle' | 'close-circle' | 'alarm' | 'alert-circle' | 'ellipse-outline' }> = {
  taken: { label: 'Taken', icon: 'checkmark-circle' },
  skipped: { label: 'Skipped', icon: 'close-circle' },
  snoozed: { label: 'Snoozed', icon: 'alarm' },
  missed: { label: 'Missed', icon: 'alert-circle' },
  pending: { label: 'Not logged', icon: 'ellipse-outline' },
};

export default function SummaryScreen() {
  const c = useColors();
  const { data, error, loading, reload } = useLoad(api.summary);
  const [open, setOpen] = useState<string | null>(null);

  async function log(d: Dose, status: 'taken' | 'skipped' | 'snoozed') {
    try {
      await api.logDose({ medication_id: d.medication_id, scheduled_for: d.scheduled_for, status, snooze_minutes: 10 });
      setOpen(null);
      reload();
    } catch (e) {
      Alert.alert('Could not log dose', (e as Error).message);
    }
  }

  const statusColor = (s: DoseStatus) =>
    s === 'taken' ? c.green : s === 'missed' ? c.red : s === 'snoozed' ? c.orange : s === 'skipped' ? c.gray : c.fg3;

  return (
    <Screen title="Summary" loading={loading} onRefresh={reload} testID="summary-screen">
      {error ? <Notice tone="error" text={error} testID="summary-error" /> : null}
      {data && (
        <>
          <Text style={{ color: c.fg2, fontSize: 15, fontWeight: '600' }}>{fmtDate(data.date)}</Text>

          <GroupLabel>Today’s Doses</GroupLabel>
          <Card testID="doses-card">
            <CardHeader icon="medical" color={c.med} title="Doses" right="Today" />
            <Big value={data.taken_today} unit={`of ${data.total_today} taken`} />
            <Text style={{ color: c.fg2 }} testID="next-dose">
              {data.next_dose ? `Next: ${data.next_dose.brand_name} at ${fmtTime(data.next_dose.time)}`
                : data.total_today ? 'No more doses due today.' : 'No doses scheduled today.'}
            </Text>
          </Card>

          {data.doses.length > 0 && <GroupLabel>Schedule</GroupLabel>}
          {data.doses.length > 0 && (
            <Card style={{ paddingVertical: 4 }}>
              {data.doses.map((d, i) => {
                const key = `${d.medication_id}-${d.time}`;
                const st = STATUS[d.status];
                return (
                  <View key={key} style={i < data.doses.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.sep }}>
                    <Pressable testID={`dose-${d.brand_name}-${d.time}`} accessibilityRole="button"
                      accessibilityLabel={`${d.time} ${d.brand_name}, ${st.label}`}
                      onPress={() => setOpen(open === key ? null : key)} style={s.dose}>
                      <Text style={[s.time, { color: c.fg2 }]}>{d.time}</Text>
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: c.fg, fontSize: 17 }}>{d.brand_name}</Text>
                        <Text style={{ color: c.fg2, fontSize: 14 }}>{[d.ingredients_text, d.dose_text].filter(Boolean).join(' · ')}</Text>
                      </View>
                      <Ionicons name={st.icon} size={26} color={statusColor(d.status)} accessibilityLabel={st.label} />
                    </Pressable>
                    {open === key && (
                      <View style={s.actions}>
                        <Button title="Taken" testID="dose-action-taken" onPress={() => log(d, 'taken')} />
                        <View style={{ flexDirection: 'row', gap: 8 }}>
                          <View style={{ flex: 1 }}><Button kind="plain" title="Skip" testID="dose-action-skip" onPress={() => log(d, 'skipped')} /></View>
                          <View style={{ flex: 1 }}><Button kind="plain" title="Snooze 10 min" testID="dose-action-snooze" onPress={() => log(d, 'snoozed')} /></View>
                        </View>
                      </View>
                    )}
                  </View>
                );
              })}
            </Card>
          )}

          <GroupLabel>Pinned</GroupLabel>
          <Card testID="pinned-safety" label="Safety check" onPress={() => router.navigate('/safety')}>
            <CardHeader icon="shield-checkmark" color={outcomeColor(c, data.safety.outcome)} title="Safety Check" right="Now" />
            {data.medication_count === 0 ? <Text style={{ color: c.fg2 }}>Add your medicines to check them together.</Text> : (
              <>
                {data.safety.interactions > 0 ? <Big value={data.safety.interactions} unit={`interaction${data.safety.interactions > 1 ? 's' : ''} found`} color={c.red} />
                  : <Text style={{ color: outcomeColor(c, data.safety.outcome), fontSize: 20, fontWeight: '700' }}>{OUTCOME_LABEL[data.safety.outcome]}</Text>}
                <Text style={{ color: c.fg2 }}>
                  {data.safety.headline ? `${data.safety.headline.a.brand_name} with ${data.safety.headline.b.brand_name}. Talk to your doctor or pharmacist.`
                    : [data.safety.duplicates && `${data.safety.duplicates} duplicate ingredient`, data.safety.unable && `${data.safety.unable} unable to assess`]
                      .filter(Boolean).join(' · ') || `Across ${data.medication_count} current medicines.`}
                </Text>
              </>
            )}
          </Card>
          {data.expiry && (
            <Card testID="pinned-expiry" label="Expiry" onPress={() => router.push(`/medication/${data.expiry!.medication_id}`)}>
              <CardHeader icon="calendar" color={data.expiry.status === 'ok' ? c.med : c.orange} title="Expiry" right={data.expiry.batch_no ? `Batch ${data.expiry.batch_no}` : undefined} />
              {data.expiry.status === 'expired' ? <Big value="Expired" color={c.red} />
                : <Big value={data.expiry.days_left ?? '—'} unit="days left" color={data.expiry.status === 'expires_soon' ? c.orange : undefined} />}
              <Text style={{ color: c.fg2 }}>{data.expiry.brand_name} {data.expiry.status === 'expired' ? 'expired' : 'expires'} {fmtDate(data.expiry.expiry_date)}.</Text>
            </Card>
          )}
          <Card testID="pinned-adherence" label="Adherence" onPress={() => router.navigate('/timeline')}>
            <CardHeader icon="stats-chart" color={c.green} title="Adherence" right="7 days" />
            <Big value={data.adherence_7d.percent ?? '—'} unit={data.adherence_7d.percent == null ? undefined : '%'} />
            <Text style={{ color: c.fg2 }}>
              {data.adherence_7d.due ? `${data.adherence_7d.taken} of ${data.adherence_7d.due} doses logged as taken.` : 'No doses due yet.'}
            </Text>
          </Card>

          {data.medication_count === 0 && (
            <Button title="Add Medicine" testID="summary-add" onPress={() => router.push('/add')} />
          )}
        </>
      )}
    </Screen>
  );
}

const s = StyleSheet.create({
  dose: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, minHeight: 56 },
  time: { width: 48, fontSize: 15, fontVariant: ['tabular-nums'] },
  actions: { gap: 8, paddingBottom: 12 },
});
