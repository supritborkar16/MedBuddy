import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { timeChips, useSettings, withRecent } from '@/lib/settings';
import { MONTHS, elevation, fmtExpiry, lastDayOfMonth, radius, useColors } from '@/lib/theme';

import { Chip, Field, FieldLabel, Icon, T } from './ui';
import { ExpiryPreview, PickerSheet, TimePreview, pad2, range } from './WheelPicker';

/** expiry_date: '' | 'YYYY-MM' (month and year only, as most packs print) | 'YYYY-MM-DD'. */
export type MedFormValue = { dose_text: string; times: string[]; batch_no: string; expiry_date: string };
const EXPIRY = /^\d{4}-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?$/;
const HOURS = range(0, 23).map((h) => ({ label: pad2(h), value: pad2(h) }));
const MINUTES = range(0, 59).map((m) => ({ label: pad2(m), value: pad2(m) }));

/** Returns an error message, or null when the form can be saved. */
export function validate(v: MedFormValue): string | null {
  if (v.expiry_date && !EXPIRY.test(v.expiry_date)) return 'Pick the expiry date again.';
  return null;
}

/** Month-only expiry means the end of that month. */
function expiryIso(v: string) {
  if (!v) return null;
  const [y, m] = v.split('-').map(Number);
  return v.length === 7 ? `${v}-${pad2(lastDayOfMonth(y, m))}` : v;
}

/** Stored dates on a month's last day were most likely entered as month/year: edit them that way. */
export function expiryForForm(iso: string | null) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-').map(Number);
  return d === lastDayOfMonth(y, m) ? iso.slice(0, 7) : iso;
}

export function toInput(v: MedFormValue) {
  return { dose_text: v.dose_text.trim() || null, times: v.times, batch_no: v.batch_no.trim() || null,
    expiry_date: expiryIso(v.expiry_date) };
}

export function MedForm({ value, onChange }: { value: MedFormValue; onChange: (v: MedFormValue) => void }) {
  const c = useColors();
  const [picker, setPicker] = useState<'time' | 'expiry' | null>(null);
  const set = (patch: Partial<MedFormValue>) => onChange({ ...value, ...patch });
  const toggle = (t: string) => set({ times: value.times.includes(t) ? value.times.filter((x) => x !== t) : [...value.times, t].sort() });
  const { settings, update } = useSettings();
  const all = timeChips(settings, value.times); // presets from Settings + recently used + this medicine's times

  const year = new Date().getFullYear();
  const [ey, em, ed] = value.expiry_date ? value.expiry_date.split('-') : [String(year + 1), pad2(new Date().getMonth() + 1), ''];

  return (
    <View style={{ gap: 14 }}>
      <Field label="Dose (optional)" placeholder="1 tablet · after food" value={value.dose_text} testID="field-dose"
        onChangeText={(dose_text) => set({ dose_text })} maxLength={100} />

      <View style={{ gap: 6 }}>
        <FieldLabel>Reminder times (daily)</FieldLabel>
        <View style={s.chips}>
          {all.map((t) => (
            <Chip key={t} testID={`time-${t}`} role="checkbox" label={`Reminder at ${t}`} text={t} mono
              on={value.times.includes(t)} onPress={() => toggle(t)} />
          ))}
          <Pressable testID="add-time" accessibilityRole="button" accessibilityLabel="Add another reminder time"
            onPress={() => setPicker('time')} style={[s.addChip, { borderColor: c.fg3 }]}>
            <Icon name="add" size={18} color={c.fg} />
            <T v="subhead">Other time</T>
          </Pressable>
        </View>
      </View>

      <Field label="Batch number (optional)" placeholder="DL2411" value={value.batch_no} testID="field-batch" autoCapitalize="characters"
        onChangeText={(batch_no) => set({ batch_no })} maxLength={50} />

      <View style={{ gap: 4 }}>
        <FieldLabel>Expiry date (optional)</FieldLabel>
        <Pressable testID="field-expiry" accessibilityRole="button"
          accessibilityLabel={`Expiry date, ${value.expiry_date ? fmtExpiry(expiryIso(value.expiry_date)!) : 'not set'}`}
          onPress={() => setPicker('expiry')} style={[s.select, { backgroundColor: c.card }, elevation(c)]}>
          <Icon name="expiry" size={20} color={c.fg2} />
          <T style={{ flex: 1 }} color={value.expiry_date ? c.fg : c.fg3}>
            {value.expiry_date ? fmtExpiry(expiryIso(value.expiry_date)!) : 'Month and year from the pack'}
          </T>
          <Icon name="chevron-forward" size={18} color={c.fg3} />
        </Pressable>
      </View>

      <PickerSheet visible={picker === 'time'} testID="time-picker" title="Reminder time" icon="alarm" accent={c.indigo}
        preview={([h, m]) => <TimePreview hh={h} mm={m} />}
        columns={[{ key: 'hour', label: 'Hour', options: HOURS }, { key: 'minute', label: 'Minute', options: MINUTES }]}
        value={['09', '00']} onCancel={() => setPicker(null)}
        onDone={([h, m]) => {
          const t = `${h}:${m}`;
          setPicker(null);
          if (!value.times.includes(t)) toggle(t);
          update({ recentTimes: withRecent(settings, t) }); // offered as a chip next time
        }} />

      <PickerSheet visible={picker === 'expiry'} testID="expiry-picker" title="Expiry date" icon="hourglass" accent={c.orange}
        preview={([m, y, d]) => <ExpiryPreview y={y} m={m} d={d} />}
        note="Most packs print only the month and year (EXP 03/2028). Leave the day as “—” and MedBuddy counts the medicine as expiring at the end of that month."
        columns={[
          { key: 'month', label: 'Month', flex: 1.2, options: MONTHS.map((n, i) => ({ label: n, value: pad2(i + 1) })) },
          { key: 'year', label: 'Year', options: range(year - 2, year + 12).map((y) => ({ label: String(y), value: String(y) })) },
          { key: 'day', label: 'Day (if printed)', flex: 1.2,
            options: [{ label: '—', value: '' }, ...range(1, 31).map((d) => ({ label: String(d), value: pad2(d) }))] },
        ]}
        value={[em, ey, ed ?? '']} onCancel={() => setPicker(null)}
        onClear={value.expiry_date ? () => { setPicker(null); set({ expiry_date: '' }); } : undefined}
        onDone={([m, y, d]) => {
          setPicker(null);
          const day = d ? pad2(Math.min(Number(d), lastDayOfMonth(Number(y), Number(m)))) : ''; // 31 Feb → 28/29 Feb
          set({ expiry_date: day ? `${y}-${m}-${day}` : `${y}-${m}` });
        }} />
    </View>
  );
}

const s = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  addChip: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1.5, borderStyle: 'dashed', borderRadius: radius.pill,
    paddingHorizontal: 14, minHeight: 40 },
  select: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: radius.md, paddingHorizontal: 14, minHeight: 50 },
});
