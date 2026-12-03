import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button, Chip, Field, FieldLabel, Icon, IconName, Notice, Screen, T } from '@/components/ui';
import { PickerSheet, TimePreview, pad2, range } from '@/components/WheelPicker';
import { JournalKind, api } from '@/lib/api';
import { MONTHS, elevation, fmtDate, lastDayOfMonth, radius, useColors } from '@/lib/theme';

const KINDS: [JournalKind, string, IconName, string][] = [
  ['visit', 'Doctor visit', 'medkit', 'e.g. Dr. S. Mehta · General physician'],
  ['lab', 'Lab report', 'flask', 'e.g. HbA1c panel'],
  ['pharmacy', 'Pharmacy', 'storefront', 'e.g. Bought Glycomet 500 × 60'],
  ['note', 'Note', 'document-text', 'e.g. Felt dizzy after the evening dose'],
];

function today() {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export default function NewJournalEvent() {
  const c = useColors();
  const [kind, setKind] = useState<JournalKind>('visit');
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(today());
  const [time, setTime] = useState<string | null>(null);
  const [place, setPlace] = useState('');
  const [details, setDetails] = useState('');
  const [picker, setPicker] = useState<'date' | 'time' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const year = new Date().getFullYear();

  async function save() {
    if (date > today()) { setError('Pick today or an earlier date.'); return; }
    setBusy(true);
    try {
      await api.addJournal({ kind, event_date: date, event_time: time, title: title.trim(), place: place.trim() || null, details: details.trim() || null });
      router.back();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const [y, m, d] = date.split('-');
  return (
    <Screen testID="journal-new-screen" back="Timeline" title="New Event">
      <Notice text="For your own record and to show your doctor. MedBuddy does not read or interpret what you write here." />
      <View style={s.kinds} accessibilityRole="radiogroup">
        {KINDS.map(([k, label, icon]) => {
          const on = kind === k;
          return (
            <Chip key={k} testID={`kind-${k}`} text={label} icon={icon} on={on} onPress={() => setKind(k)} />
          );
        })}
      </View>
      <Field label="Title" value={title} onChangeText={setTitle} testID="field-title" maxLength={200}
        placeholder={KINDS.find(([k]) => k === kind)![3]} />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Select label="Date" value={date === today() ? 'Today' : fmtDate(date)} testID="field-date" onPress={() => setPicker('date')} icon="calendar-outline" />
        <Select label="Time (optional)" value={time ?? 'Add'} muted={!time} testID="field-time" onPress={() => setPicker('time')} icon="time-outline" />
      </View>
      <Field label="Place (optional)" value={place} onChangeText={setPlace} testID="field-place" maxLength={200} placeholder="Clinic, lab or pharmacy" />
      <Field label="Notes (optional)" value={details} onChangeText={setDetails} testID="field-details" maxLength={2000} multiline
        placeholder="Diagnosis, results, what was prescribed…" style={{ minHeight: 90, textAlignVertical: 'top' }} />
      {error ? <Notice tone="error" text={error} /> : null}
      <Button title="Save to Timeline" testID="journal-save" busy={busy} disabled={!title.trim()} onPress={save} />

      <PickerSheet visible={picker === 'date'} testID="date-picker" title="Date" icon="calendar" accent={c.taupe}
        columns={[
          { key: 'day', label: 'Day', options: range(1, 31).map((n) => ({ label: String(n), value: pad2(n) })) },
          { key: 'month', label: 'Month', flex: 1.3, options: MONTHS.map((n, i) => ({ label: n, value: pad2(i + 1) })) },
          { key: 'year', label: 'Year', options: range(year - 10, year).map((n) => ({ label: String(n), value: String(n) })) },
        ]}
        value={[d, m, y]} onCancel={() => setPicker(null)}
        onDone={([dd, mm, yy]) => {
          setPicker(null);
          setDate(`${yy}-${mm}-${pad2(Math.min(Number(dd), lastDayOfMonth(Number(yy), Number(mm))))}`);
        }} />
      <PickerSheet visible={picker === 'time'} testID="event-time-picker" title="Time" icon="time" accent={c.taupe}
        preview={([h, m]) => <TimePreview hh={h} mm={m} kind="event" />}
        columns={[
          { key: 'hour', label: 'Hour', options: range(0, 23).map((n) => ({ label: pad2(n), value: pad2(n) })) },
          { key: 'minute', label: 'Minute', options: range(0, 59).map((n) => ({ label: pad2(n), value: pad2(n) })) },
        ]}
        value={(time ?? '10:00').split(':')} onCancel={() => setPicker(null)}
        onClear={time ? () => { setPicker(null); setTime(null); } : undefined}
        onDone={([hh, mm]) => { setPicker(null); setTime(`${hh}:${mm}`); }} />
    </Screen>
  );
}

function Select({ label, value, onPress, testID, icon, muted }: {
  label: string; value: string; onPress: () => void; testID: string; icon: IconName; muted?: boolean;
}) {
  const c = useColors();
  return (
    <View style={{ flex: 1, gap: 6 }}>
      <FieldLabel>{label}</FieldLabel>
      <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={`${label}, ${value}`} onPress={onPress}
        style={[s.select, { backgroundColor: c.card }, elevation(c)]}>
        <Icon name={icon} size={18} color={c.fg2} />
        <T color={muted ? c.fg3 : c.fg}>{value}</T>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  kinds: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  select: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: radius.md, paddingHorizontal: 14, minHeight: 50 },
});
