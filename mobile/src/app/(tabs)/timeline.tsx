import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Big, Card, GroupLabel, IconBubble, Notice, Row, Screen, useLoad } from '@/components/ui';
import { Outcome, api } from '@/lib/api';
import { OUTCOME_LABEL, fmtDate, useColors } from '@/lib/theme';

const RANGES = [['D', 1], ['W', 7], ['M', 30], ['6M', 180]] as const;

export default function TimelineScreen() {
  const c = useColors();
  const [days, setDays] = useState(7);
  const { data, error, loading, reload } = useLoad(useCallback(() => api.timeline(days), [days]));
  // Long ranges: group days so there are at most ~30 bars.
  const size = data ? Math.ceil(data.by_day.length / 30) : 1;
  const bars = data ? Array.from({ length: Math.ceil(data.by_day.length / size) }, (_, i) => {
    const g = data.by_day.slice(i * size, (i + 1) * size);
    return { date: g[0].date, scheduled: g.reduce((a, d) => a + d.scheduled, 0), taken: g.reduce((a, d) => a + d.taken, 0) };
  }) : [];
  const barMax = Math.max(1, ...bars.map((b) => b.scheduled));

  return (
    <Screen title="Timeline" loading={loading} onRefresh={reload} testID="timeline-screen">
      <View style={[s.seg, { backgroundColor: c.fill }]} accessibilityRole="tablist">
        {RANGES.map(([label, n]) => (
          <Pressable key={label} testID={`range-${label}`} accessibilityRole="tab" accessibilityState={{ selected: days === n }}
            accessibilityLabel={`${n} day${n > 1 ? 's' : ''}`} onPress={() => setDays(n)}
            style={[s.segItem, days === n && { backgroundColor: c.card }]}>
            <Text style={{ color: c.fg, fontWeight: days === n ? '600' : '400' }}>{label}</Text>
          </Pressable>
        ))}
      </View>
      {error ? <Notice tone="error" text={error} /> : null}
      {data && (
        <>
          <Card testID="adherence-card">
            <Text style={{ color: c.fg2, fontSize: 15, fontWeight: '600' }}>Doses taken</Text>
            <Big value={data.overall.taken} unit={`of ${data.overall.due}`} />
            <Text style={{ color: c.fg2 }}>{fmtDate(data.start)}{data.start !== data.end ? ` – ${fmtDate(data.end)}` : ''}</Text>
            <View style={s.chart} accessible accessibilityLabel={`${data.overall.taken} of ${data.overall.due} due doses taken`}>
              {bars.map((b) => (
                <View key={b.date} style={s.barCol}>
                  <View style={[s.bar, { height: `${(b.scheduled / barMax) * 100}%`, backgroundColor: c.fill }]}>
                    <View style={{ height: b.scheduled ? `${(b.taken / b.scheduled) * 100}%` : 0, backgroundColor: c.med, borderRadius: 4 }} />
                  </View>
                </View>
              ))}
            </View>
            <View style={{ flexDirection: 'row', gap: 16 }}>
              <Legend color={c.med} text="Taken" />
              <Legend color={c.fill} text="Scheduled" />
            </View>
          </Card>

          <GroupLabel>Current</GroupLabel>
          <Card style={{ paddingVertical: 0 }}>
            {data.current.length === 0 ? <Text style={{ color: c.fg2, paddingVertical: 14 }}>No current medicines.</Text> : data.current.map((m, i) => (
              <Row key={m.id} title={m.product.brand_name} last={i === data.current.length - 1}
                sub={`Since ${fmtDate(m.start_date)} · ${m.times.length ? `${m.times.length}× daily` : 'no schedule'}`}
                right={<Text style={{ color: c.fg, fontSize: 17, fontWeight: '600' }}>{m.adherence.percent == null ? '—' : `${m.adherence.percent}%`}</Text>}
                onPress={() => router.push(`/medication/${m.id}`)} />
            ))}
          </Card>

          <GroupLabel>History</GroupLabel>
          <Card style={{ paddingVertical: 0 }}>
            {data.events.length === 0 ? <Text style={{ color: c.fg2, paddingVertical: 14 }}>Nothing yet.</Text> : data.events.map((e, i) => (
              <Row key={`${e.kind}-${e.medication_id}-${e.date}`} title={e.title} last={i === data.events.length - 1}
                sub={`${fmtDate(e.date)}${e.kind === 'added' && e.subtitle ? ` · Safety check: ${OUTCOME_LABEL[e.subtitle as Outcome]}` : e.subtitle ? ` · ${e.subtitle}` : ''}`}
                left={<IconBubble icon={e.kind === 'added' ? 'add' : e.kind === 'stopped' ? 'checkmark-done' : 'alert'}
                  color={e.kind === 'missed' ? c.red : e.kind === 'added' ? c.med : c.gray}
                  soft={e.kind === 'missed' ? c.redSoft : e.kind === 'added' ? c.medSoft : c.graySoft} />} />
            ))}
          </Card>
        </>
      )}
    </Screen>
  );
}

function Legend({ color, text }: { color: string; text: string }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: color }} />
      <Text style={{ color: c.fg2, fontSize: 13 }}>{text}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  seg: { flexDirection: 'row', borderRadius: 9, padding: 2 },
  segItem: { flex: 1, alignItems: 'center', paddingVertical: 7, borderRadius: 7, minHeight: 36, justifyContent: 'center' },
  chart: { flexDirection: 'row', alignItems: 'flex-end', height: 120, gap: 3, marginTop: 8 },
  barCol: { flex: 1, height: '100%', justifyContent: 'flex-end' },
  bar: { borderRadius: 4, justifyContent: 'flex-end', overflow: 'hidden', minHeight: 2 },
});
