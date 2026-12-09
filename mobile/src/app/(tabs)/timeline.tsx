import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, Share, StyleSheet, View } from 'react-native';

import { useConfirm } from '@/components/Confirm';
import { Button, Card, GroupLabel, LoadState, Pill, Screen, T, useLoad } from '@/components/ui';
import { Dose, Timeline, TimelineEvent, api } from '@/lib/api';
import { useSettings } from '@/lib/settings';
import { MONTHS, clock, fmtDate, useColors } from '@/lib/theme';

const WEEKS = 15;
const DAYS = WEEKS * 7;
const CELL = 15;
const GAP = 3;
/** Heat levels: none, then four crimsons up to "all taken". */
const LEVELS = ['rgba(255,236,228,0.06)', '#3D1519', '#6E1B25', '#A8283A', '#E04655'];

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const parse = (s: string) => new Date(`${s}T00:00:00`);

function streak(t: Timeline) {
  let n = 0;
  const days = [...t.by_day].reverse();
  for (let i = 0; i < days.length; i++) {
    const d = days[i];
    if (i === 0 && d.taken < d.scheduled) continue; // today is not over yet
    if (!d.scheduled || d.taken < d.scheduled) break;
    n++;
  }
  return n;
}

function level(s?: { scheduled: number; taken: number }) {
  if (!s || !s.scheduled || !s.taken) return LEVELS[0];
  const r = s.taken / s.scheduled;
  return LEVELS[r >= 1 ? 4 : r > 0.67 ? 3 : r > 0.34 ? 2 : 1];
}

export default function TimelineScreen() {
  const c = useColors();
  const { data, error, loading, reload } = useLoad(useCallback(() => api.timeline(DAYS), []));
  const [day, setDay] = useState<string | null>(null);
  const [dayDoses, setDayDoses] = useState<Dose[] | null>(null);
  const confirm = useConfirm();
  const weekStart = useSettings().settings.weekStart;

  useEffect(() => {
    if (!day) return;
    let live = true;
    api.doses(day).then((d) => live && setDayDoses(d)).catch(() => live && setDayDoses([]));
    return () => { live = false; };
  }, [day, data]);

  // Calendar columns: weeks from Settings → Week starts on, the last one holding today.
  const weeks = useMemo(() => {
    if (!data) return [];
    const byDate = new Map(data.by_day.map((d) => [d.date, d]));
    const today = parse(data.end);
    const start = new Date(today);
    start.setDate(today.getDate() - ((today.getDay() - weekStart + 7) % 7) - (WEEKS - 1) * 7);
    return Array.from({ length: WEEKS }, (_, w) => Array.from({ length: 7 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + w * 7 + i);
      const key = iso(d);
      return { key, date: d, future: d > today, stats: byDate.get(key) };
    }));
  }, [data, weekStart]);

  async function share() {
    if (!data) return;
    const meds = data.current.map((m) => `${m.product.brand_name}${m.times.length ? ` ${m.times.map(clock).join(' and ')}` : ' when needed'}`);
    const journal = data.events.slice(0, 20).map((e) => `${fmtDate(e.date)}${e.time ? ` ${clock(e.time)}` : ''}: ${e.title}${e.detail ? ` (${e.detail})` : ''}`);
    await Share.share({ message: [
      `MedBuddy timeline · ${fmtDate(data.end)}`, '',
      `Current: ${meds.length ? meds.join(', ') : 'none'}.`, '',
      `Last ${WEEKS} weeks: ${data.overall.taken} of ${data.overall.due} doses taken${data.overall.percent == null ? '' : ` (${data.overall.percent}%)`}.`, '',
      ...(journal.length ? journal : ['No changes or visits recorded.']),
    ].join('\n') });
  }

  async function remove(e: TimelineEvent) {
    if (!e.journal_id || !(await confirm({ title: 'Delete this entry?', message: e.title, confirm: 'Delete', destructive: true }))) return;
    try { await api.deleteJournal(e.journal_id); reload(); } catch (err) {
      await confirm({ title: 'Could not delete', message: (err as Error).message, cancel: null, icon: 'alert-circle' });
    }
  }

  const n = data ? streak(data) : 0;
  return (
    <Screen title="Timeline" loading={loading} onRefresh={reload} testID="timeline-screen"
      right={data ? <Button small kind="plain" title="Share" icon="share" testID="share-timeline" onPress={share} /> : undefined}>
      <LoadState loading={loading} error={error} hasData={!!data} onRetry={reload} />
      {data && (
        <>
          <Card testID="adherence-card">
            <View style={st.head}>
              <T v="title2">{n}-day streak</T>
              <T v="footnote" color={c.fg2}>{data.overall.percent == null ? 'No doses due yet' : `${data.overall.percent}% taken`}</T>
            </View>

            <View style={{ flexDirection: 'row', gap: GAP, marginTop: 4 }} accessibilityLabel={`Doses taken per day, last ${WEEKS} weeks`}>
              <View style={{ gap: GAP, width: 24 }}>
                {(weekStart ? ['Mon', '', 'Wed', '', 'Fri', '', 'Sun'] : ['Sun', '', 'Tue', '', 'Thu', '', 'Sat']).map((l, i) => <T key={i} fixed style={[st.tiny, { color: c.fg3, height: CELL }]}>{l}</T>)}
              </View>
              {weeks.map((wk) => (
                <View key={wk[0].key} style={{ gap: GAP }}>
                  {wk.map((d) => d.future ? (
                    <View key={d.key} style={[st.cell, { borderWidth: 1, borderColor: c.sep }]} />
                  ) : (
                    <Pressable key={d.key} testID={`day-${d.key}`} accessibilityRole="button" accessibilityState={{ selected: day === d.key }}
                      accessibilityLabel={`${fmtDate(d.key)}, ${d.stats?.taken ?? 0} of ${d.stats?.scheduled ?? 0} doses taken`}
                      hitSlop={2} onPress={() => setDay(day === d.key ? null : d.key)}
                      style={[st.cell, { backgroundColor: level(d.stats) }, day === d.key && { borderWidth: 1.5, borderColor: c.fg }]} />
                  ))}
                </View>
              ))}
            </View>
            <View style={{ flexDirection: 'row', paddingLeft: 24 + GAP }}>
              {weeks.map((wk, w) => {
                const m = wk[0].date.getMonth();
                const show = w === 0 || weeks[w - 1][0].date.getMonth() !== m;
                return (
                  <View key={wk[0].key} style={{ width: CELL + GAP }}>
                    {/* Wider than one column: absolutely positioned so it never widens the column. */}
                    {show ? <T fixed numberOfLines={1} style={[st.tiny, st.month, { color: c.fg3 }]}>{MONTHS[m]}</T> : null}
                  </View>
                );
              })}
            </View>

            <View style={[st.tip, { backgroundColor: c.fill }]} testID="day-detail">
              {!day ? <T v="footnote" color={c.fg2}>Tap a day to see what was taken.</T> : (
                <>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <T v="headline">{day === data.end ? 'Today' : fmtDate(day)}</T>
                    <T v="footnote" color={c.fg2}>{dayDoses ? `${dayDoses.filter((d) => d.status === 'taken').length} of ${dayDoses.length} doses` : ''}</T>
                  </View>
                  {dayDoses?.length === 0 ? <T v="footnote" color={c.fg2}>No doses scheduled.</T> : null}
                  {dayDoses?.map((d) => (
                    <View key={`${d.medication_id}-${d.time}`} style={st.doseRow}>
                      <T v="mono" color={c.fg2} style={{ width: 48 }}>{clock(d.time)}</T>
                      <T v="callout" style={{ flex: 1 }} numberOfLines={1}>{d.brand_name}</T>
                      {d.status === 'taken' ? <Pill text="Taken" tone="mint" /> : d.status === 'missed' ? <Pill text="Missed" tone="amber" />
                        : d.status === 'skipped' ? <Pill text="Skipped" /> : d.status === 'snoozed' ? <Pill text="Snoozed" tone="amber" /> : <Pill text="Due" />}
                    </View>
                  ))}
                </>
              )}
            </View>
          </Card>

          <GroupLabel right={
            <Pressable testID="add-event" accessibilityRole="button" accessibilityLabel="Add a doctor visit" hitSlop={10}
              onPress={() => router.push('/journal/new')}>
              <T v="headline" color={c.red2}>+ Visit</T>
            </Pressable>
          }>Changes and visits</GroupLabel>

          {data.events.length === 0 ? (
            <T v="footnote" color={c.fg2}>Nothing yet. Medicine changes appear here, and you can add doctor visits with + Visit.</T>
          ) : (
            <View style={st.rail}>
              <LinearGradient colors={[c.red, 'rgba(214,58,74,0.05)']} style={st.line} />
              {data.events.map((e, i) => {
                const d = parse(e.date);
                return (
                  <Pressable key={`${e.kind}-${e.journal_id ?? e.medication_id}-${e.date}-${i}`} testID={`event-${i}`}
                    disabled={!e.journal_id} onLongPress={() => remove(e)} accessibilityHint={e.journal_id ? 'Long press to delete' : undefined}
                    style={st.ev}>
                    <View style={[st.dot, { backgroundColor: c.bg, borderColor: e.kind === 'missed' ? c.amber : c.red }]} />
                    <T v="caption" color={c.fg3}>
                      {e.date === data.end ? 'Today' : `${d.getDate()} ${MONTHS[d.getMonth()]}`}{e.time ? ` · ${clock(e.time)}` : ''}{e.place ? ` · ${e.place}` : ''}
                    </T>
                    <T v="headline" style={{ marginTop: 2 }}>{e.title}</T>
                    {e.kind === 'missed' && e.subtitle ? <T v="footnote" color={c.fg2}>{e.subtitle}</T> : null}
                    {e.detail ? <T v="footnote" color={c.fg2}>{e.detail}</T> : null}
                  </Pressable>
                );
              })}
            </View>
          )}
        </>
      )}
    </Screen>
  );
}

const st = StyleSheet.create({
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  tiny: { fontSize: 9, lineHeight: CELL },
  month: { position: 'absolute', left: 0, top: 2, width: 40 },
  cell: { width: CELL, height: CELL, borderRadius: 3 },
  tip: { borderRadius: 14, padding: 12, gap: 6, marginTop: 18 },
  doseRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rail: { paddingLeft: 26 },
  line: { position: 'absolute', left: 6, top: 10, bottom: 10, width: 1.5 },
  ev: { paddingVertical: 9 },
  dot: { position: 'absolute', left: -25, top: 13, width: 11, height: 11, borderRadius: 6, borderWidth: 2 },
});
