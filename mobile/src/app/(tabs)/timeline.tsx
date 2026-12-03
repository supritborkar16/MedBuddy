import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';

import { useConfirm } from '@/components/Confirm';
import { useTabInset } from '@/components/GlassTabBar';
import { Badge, Card, Chip, GroupLabel, Icon, IconName, LoadState, Pill, Screen, T, useLoad } from '@/components/ui';
import { Dose, Timeline, TimelineEvent, api } from '@/lib/api';
import { Colors, MONTHS, OUTCOME_LABEL, fmtDate, outcomeColor, radius, type, useColors } from '@/lib/theme';

const WEEKS = 16;
const DAYS = WEEKS * 7;
const CELL = 16;
const GAP = 3;

type Filter = 'all' | 'visit' | 'med' | 'lab' | 'pharmacy';
const FILTERS: [Filter, string][] = [['all', 'All'], ['visit', 'Doctor'], ['med', 'Medicines'], ['lab', 'Labs'], ['pharmacy', 'Pharmacy']];
const isMed = (k: TimelineEvent['kind']) => k === 'added' || k === 'stopped' || k === 'missed';

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const parse = (s: string) => new Date(`${s}T00:00:00`);

/** Journal badge per event: outcome colour for medicine changes, tab/journal tints for hand-entered events. */
function eventLook(c: Colors, e: TimelineEvent): { icon: IconName; color: string; soft: string } {
  switch (e.kind) {
    case 'added': {
      const o = (e.subtitle ?? 'UNABLE_TO_ASSESS') as keyof typeof OUTCOME_LABEL;
      const col = outcomeColor(c, o);
      return { icon: 'add', color: col, soft: col === c.red ? c.redSoft : col === c.green ? c.greenSoft : c.graySoft };
    }
    case 'stopped': return { icon: 'stop-circle', color: c.gray, soft: c.graySoft };
    case 'missed': return { icon: 'alert-circle', color: c.orange, soft: c.orangeSoft };
    case 'visit': return { icon: 'medkit', color: c.indigo, soft: c.indigoSoft };
    case 'lab': return { icon: 'flask', color: c.plum, soft: c.plumSoft };
    case 'pharmacy': return { icon: 'storefront', color: c.taupe, soft: c.taupeSoft };
    default: return { icon: 'document-text', color: c.gray, soft: c.graySoft };
  }
}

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

export default function TimelineScreen() {
  const c = useColors();
  const inset = useTabInset();
  const { data, error, loading, reload } = useLoad(useCallback(() => api.timeline(DAYS), []));
  const [filter, setFilter] = useState<Filter>('all');
  const [day, setDay] = useState<string | null>(null);
  const [dayDoses, setDayDoses] = useState<Dose[] | null>(null);
  const confirm = useConfirm();

  const selected = day ?? data?.end ?? null;
  useEffect(() => {
    if (!selected) return;
    let live = true;
    api.doses(selected).then((d) => live && setDayDoses(d)).catch(() => live && setDayDoses([]));
    return () => { live = false; };
  }, [selected, data]);

  // Calendar columns: weeks Sunday..Saturday, the last one holding today.
  const weeks = useMemo(() => {
    if (!data) return [];
    const byDate = new Map(data.by_day.map((d) => [d.date, d]));
    const today = parse(data.end);
    const start = new Date(today);
    start.setDate(today.getDate() - today.getDay() - (WEEKS - 1) * 7);
    return Array.from({ length: WEEKS }, (_, w) => Array.from({ length: 7 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + w * 7 + i);
      const key = iso(d);
      return { key, date: d, future: d > today, stats: byDate.get(key) };
    }));
  }, [data]);

  function level(s?: { scheduled: number; taken: number }) {
    if (!s || !s.scheduled || !s.taken) return c.fill;
    const r = s.taken / s.scheduled;
    return r >= 1 ? c.green : `${c.green}${r > 0.67 ? 'BF' : r > 0.34 ? '80' : '47'}`; // 75 / 50 / 28 % tints
  }

  const events = (data?.events ?? []).filter((e) => filter === 'all' || (filter === 'med' ? isMed(e.kind) : e.kind === filter));
  const dosesPerDay = data?.current.reduce((n, m) => n + m.times.length, 0) ?? 0;

  async function share() {
    if (!data) return;
    const meds = data.current.map((m) => `• ${m.product.brand_name}${m.times.length ? ` (${m.times.join(', ')})` : ''}`);
    const journal = data.events.slice(0, 20).map((e) => `• ${fmtDate(e.date)}${e.time ? ` ${e.time}` : ''}: ${e.title}${e.detail ? ` — ${e.detail}` : ''}`);
    await Share.share({ message: [
      'MedBuddy timeline', '', 'Current medicines:', ...(meds.length ? meds : ['• none']), '',
      `Doses taken, last ${WEEKS} weeks: ${data.overall.percent ?? '—'}% (${data.overall.taken} of ${data.overall.due})`, '',
      'Recent events:', ...(journal.length ? journal : ['• none']),
    ].join('\n') });
  }

  async function remove(e: TimelineEvent) {
    if (!e.journal_id || !(await confirm({ title: 'Delete this entry?', message: e.title, confirm: 'Delete', destructive: true }))) return;
    try { await api.deleteJournal(e.journal_id); reload(); } catch (err) {
      await confirm({ title: 'Could not delete', message: (err as Error).message, cancel: null, icon: 'alert-circle' });
    }
  }

  let lastMonth = '';
  let lastDate: Date | null = null;
  return (
    <Screen title="Timeline" loading={loading} onRefresh={reload} testID="timeline-screen" bottomSpace={100}
      right={<Pressable testID="add-event" accessibilityRole="button" accessibilityLabel="Add health journal event"
        onPress={() => router.push('/journal/new')} style={[st.eventBtn, { backgroundColor: c.fill }]}>
        <Icon name="add" size={16} color={c.fg} />
        <T v="subhead">Event</T>
      </Pressable>}
      footer={data ? (
        <Pressable testID="share-timeline" accessibilityRole="button" onPress={share}
          style={({ pressed }) => [st.share, { backgroundColor: c.accent, opacity: pressed ? 0.8 : 1, bottom: inset }]}>
          <Icon name="share-outline" size={18} color={c.onAccent} />
          <T v="headline" color={c.onAccent}>Share timeline with doctor</T>
        </Pressable>
      ) : null}>
      <LoadState loading={loading} error={error} hasData={!!data} onRetry={reload} />
      {data && (
        <>
          <Card testID="adherence-card">
            <View style={st.stats}>
              <Stat value={`${streak(data)} day${streak(data) === 1 ? '' : 's'}`} label="Current streak" />
              <Stat value={data.overall.percent == null ? '—' : `${data.overall.percent}%`} label="Doses taken" />
              <Stat value={String(dosesPerDay)} label="Doses a day" />
            </View>

            <View style={{ flexDirection: 'row', gap: GAP }} accessibilityLabel={`Doses taken per day, last ${WEEKS} weeks`}>
              <View style={{ gap: GAP, width: 10 }}>
                {['', '', 'M', '', 'W', '', 'F', ''].map((l, i) => <Text key={i} style={[st.tiny, { color: c.fg3, height: CELL }]}>{l}</Text>)}
              </View>
              {weeks.map((wk, w) => {
                const m = wk[0].date.getMonth();
                const showMonth = w === 0 || weeks[w - 1][0].date.getMonth() !== m;
                return (
                  <View key={wk[0].key} style={{ gap: GAP }}>
                    {/* Label may be wider than one column: absolutely positioned so it never widens the column. */}
                    <View style={{ height: CELL, width: CELL }}>
                      {showMonth ? <Text numberOfLines={1} style={[st.tiny, st.month, { color: c.fg3 }]}>{MONTHS[m]}</Text> : null}
                    </View>
                    {wk.map((d) => d.future ? (
                      <View key={d.key} style={[st.cell, st.future, { borderColor: c.sep }]} />
                    ) : (
                      <Pressable key={d.key} testID={`day-${d.key}`} accessibilityRole="button"
                        accessibilityState={{ selected: selected === d.key }}
                        accessibilityLabel={`${fmtDate(d.key)}, ${d.stats?.taken ?? 0} of ${d.stats?.scheduled ?? 0} doses taken`}
                        hitSlop={2} onPress={() => setDay(d.key)}
                        style={[st.cell, { backgroundColor: level(d.stats) },
                          d.key === data.end && { borderWidth: 1.5, borderColor: c.fg },
                          selected === d.key && d.key !== data.end && { borderWidth: 2, borderColor: c.fg }]} />
                    ))}
                  </View>
                );
              })}
            </View>
            <View style={st.legend}>
              <Text style={[st.tiny, { color: c.fg3, fontSize: 11 }]}>Fewer</Text>
              {[c.fill, `${c.green}47`, `${c.green}80`, `${c.green}BF`, c.green].map((b) => <View key={b} style={[st.cell, { width: 10, height: 10, backgroundColor: b }]} />)}
              <Text style={[st.tiny, { color: c.fg3, fontSize: 11 }]}>All taken</Text>
            </View>

            {selected ? (
              <View style={[st.dayd, { borderTopColor: c.sep }]} testID="day-detail">
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={{ color: c.fg, fontSize: 15, fontWeight: '600' }}>{selected === data.end ? 'Today' : fmtDate(selected)}</Text>
                  <Text style={{ color: c.fg2, fontSize: 13 }}>
                    {dayDoses ? `${dayDoses.filter((d) => d.status === 'taken').length} of ${dayDoses.length} doses` : ''}
                  </Text>
                </View>
                {dayDoses?.length === 0 ? <Text style={{ color: c.fg2, fontSize: 13, paddingVertical: 6 }}>No doses scheduled.</Text> : null}
                {dayDoses?.map((d, i) => {
                  const [txt, col, sft] = d.status === 'taken' ? ['Taken', c.green, c.greenSoft] : d.status === 'missed' ? ['Missed', c.red, c.redSoft]
                    : d.status === 'skipped' ? ['Skipped', c.orange, c.orangeSoft] : d.status === 'snoozed' ? ['Snoozed', c.orange, c.orangeSoft] : ['Due', c.gray, c.graySoft];
                  return (
                    <View key={`${d.medication_id}-${d.time}`} style={[st.doseRow, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.sep }]}>
                      <Text style={{ color: c.fg2, fontSize: 13, fontWeight: '600', width: 44, fontVariant: ['tabular-nums'] }}>{d.time}</Text>
                      <Text style={{ color: c.fg, fontSize: 13, flex: 1 }}>{d.brand_name}</Text>
                      <Pill text={txt} color={col} soft={sft} />
                    </View>
                  );
                })}
              </View>
            ) : null}
          </Card>

          <GroupLabel>Health journal</GroupLabel>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingVertical: 2 }} accessibilityRole="tablist">
            {FILTERS.map(([f, label]) => (
              <Chip key={f} small role="tab" testID={`filter-${f}`} text={label} on={filter === f} onPress={() => setFilter(f)} />
            ))}
          </ScrollView>

          <View style={st.journal}>
            <View style={[st.rail, { backgroundColor: c.sep }]} />
            {events.length === 0 ? (
              <Text style={{ color: c.fg2, fontSize: 13, paddingVertical: 8 }}>
                {filter === 'all' ? 'Nothing yet. Medicine changes appear here, and you can add doctor visits, lab reports and pharmacy trips with + Event.' : 'Nothing in this filter yet.'}
              </Text>
            ) : events.map((e, i) => {
              const d = parse(e.date);
              const month = `${d.toLocaleString('en', { month: 'long' })} ${d.getFullYear()}`;
              const head = month !== lastMonth;
              const gapMonths = head && lastDate && filter === 'all'
                ? (lastDate.getFullYear() - d.getFullYear()) * 12 + lastDate.getMonth() - d.getMonth() - 1 : 0;
              lastMonth = month;
              lastDate = d;
              const look = eventLook(c, e);
              const outcome = e.kind === 'added' && e.subtitle ? e.subtitle as keyof typeof OUTCOME_LABEL : null;
              return (
                <View key={`${e.kind}-${e.journal_id ?? e.medication_id}-${e.date}-${i}`}>
                  {gapMonths > 0 ? <Text style={[st.gap, { color: c.fg3 }]}>{gapMonths} month{gapMonths > 1 ? 's' : ''} with no events</Text> : null}
                  {head ? <Text style={[st.mhead, { color: c.fg2 }]}>{month.toUpperCase()}</Text> : null}
                  <Pressable testID={`event-${i}`} disabled={!e.journal_id} onLongPress={() => remove(e)}
                    accessibilityHint={e.journal_id ? 'Long press to delete' : undefined} style={st.ev}>
                    <View style={[st.dot, { backgroundColor: c.bg }]}>
                      <Badge icon={look.icon} color={look.color} size={32} round />
                    </View>
                    <Card style={{ paddingVertical: 10, paddingHorizontal: 12, gap: 2, flex: 1 }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                        <Text style={[st.meta, { color: c.fg2 }]}>
                          {e.date === data.end ? 'Today' : `${d.getDate()} ${MONTHS[d.getMonth()]}`}{e.time ? ` · ${e.time}` : ''}
                        </Text>
                        {e.place ? <Text style={[st.meta, { color: c.fg2 }]} numberOfLines={1}>{e.place}</Text> : null}
                      </View>
                      <T v="subhead">{e.title}</T>
                      {e.kind === 'missed' && e.subtitle ? <Text style={[st.p, { color: c.fg2 }]}>{e.subtitle}</Text> : null}
                      {e.detail ? <Text style={[st.p, { color: c.fg2 }]}>{e.detail}</Text> : null}
                      {outcome ? (
                        <View style={{ marginTop: 6 }}>
                          <Pill text={outcome === 'INTERACTION_FOUND' ? 'Interaction found · see Safety' : OUTCOME_LABEL[outcome]}
                            color={outcomeColor(c, outcome)} soft={look.soft} />
                        </View>
                      ) : null}
                    </Card>
                  </Pressable>
                </View>
              );
            })}
          </View>
        </>
      )}
    </Screen>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  const c = useColors();
  return (
    <View style={{ flex: 1 }}>
      <T v="statSm">{value}</T>
      <T v="caption" color={c.fg2} style={{ fontWeight: '500' }}>{label}</T>
    </View>
  );
}

const st = StyleSheet.create({
  eventBtn: { borderRadius: radius.pill, paddingHorizontal: 12, minHeight: 32, flexDirection: 'row', gap: 4, alignItems: 'center' },
  stats: { flexDirection: 'row', gap: 6, marginBottom: 6 },
  tiny: { fontSize: 9 },
  month: { position: 'absolute', left: 0, top: 0, width: 32 },
  cell: { width: CELL, height: CELL, borderRadius: 4 },
  future: { borderWidth: 1, borderStyle: 'dashed' },
  legend: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 3, marginTop: 4 },
  dayd: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 10, marginTop: 4 },
  doseRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 7 },
  journal: { paddingLeft: 44, marginTop: 6 },
  rail: { position: 'absolute', left: 15, top: 4, bottom: 4, width: 2, borderRadius: 2 },
  mhead: { ...type.eyebrow, marginLeft: -44, paddingVertical: 8, paddingLeft: 2 },
  ev: { flexDirection: 'row', marginBottom: 10 },
  dot: { position: 'absolute', left: -44, top: 8, padding: 3, borderRadius: 19, zIndex: 1 },
  meta: { fontSize: 12, fontWeight: '600' },
  p: { fontSize: 13, lineHeight: 18 },
  gap: { fontSize: 12, marginVertical: 4 },
  share: { position: 'absolute', left: 16, right: 16, bottom: 12, borderRadius: radius.pill, minHeight: 50, flexDirection: 'row',
    alignItems: 'center', justifyContent: 'center', gap: 8, boxShadow: '0 10px 22px -8px rgba(0,0,0,0.45)' },
});
