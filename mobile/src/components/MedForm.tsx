import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { api } from '@/lib/api';
import { Meal as MealName, useSettings } from '@/lib/settings';
import { MONTHS, clock, fmtExpiry, lastDayOfMonth, radius, useColors } from '@/lib/theme';

import { Chip, Field, FieldLabel, Icon, T, useLoad } from './ui';
import { PickerSheet, pad2, range } from './WheelPicker';

/** expiry_date: '' | 'YYYY-MM' (month and year only, as most packs print) | 'YYYY-MM-DD'. */
export type MedFormValue = { dose_text: string; times: string[]; batch_no: string; expiry_date: string; doses_left: string };
const EXPIRY = /^\d{4}-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?$/;
const HOURS = range(0, 23).map((h) => ({ label: pad2(h), value: pad2(h) }));
const MINUTES = range(0, 59).map((m) => ({ label: pad2(m), value: pad2(m) }));
export const CLOCK = [{ key: 'hour', label: 'Hour', options: HOURS, loop: true }, { key: 'minute', label: 'Minute', options: MINUTES, loop: true }];

/** The meal goes in the dose text ("1 tablet · after food"), so it shows wherever the dose does. */
type Meal = 'before' | 'after' | 'with';
const MEAL_TEXT: Record<Meal, string> = { before: 'Before food', after: 'After food', with: 'With food' };
const MEAL_RE = /\s*(·\s*)?\b(before|after|with) food\b/i;
export const mealOf = (dose: string): Meal | '' => (dose.match(MEAL_RE)?.[2].toLowerCase() as Meal) ?? '';
export function withMeal(dose: string, meal: Meal) {
  const rest = dose.replace(MEAL_RE, '').trim();
  return rest ? `${rest} · ${MEAL_TEXT[meal].toLowerCase()}` : MEAL_TEXT[meal];
}

const MEALS: MealName[] = ['breakfast', 'lunch', 'dinner', 'bedtime'];
const MEAL_NAME: Record<MealName, string> = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', bedtime: 'Bedtime' };
/** "08:30" + 30 → "09:00", wrapping past midnight. */
export function addMinutes(hhmm: string, n: number) {
  const [h, m] = hhmm.split(':').map(Number);
  const t = (((h * 60 + m + n) % 1440) + 1440) % 1440;
  return `${pad2(Math.floor(t / 60))}:${pad2(t % 60)}`;
}

/** Returns an error message, or null when the form can be saved. */
export function validate(v: MedFormValue): string | null {
  if (v.expiry_date && !EXPIRY.test(v.expiry_date)) return 'Pick the expiry date again.';
  if (v.doses_left.trim() && !/^\d{1,4}$/.test(v.doses_left.trim())) return 'Doses left must be a whole number.';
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
    expiry_date: expiryIso(v.expiry_date), doses_left: v.doses_left.trim() ? Number(v.doses_left.trim()) : null };
}

export function MedForm({ value, onChange }: { value: MedFormValue; onChange: (v: MedFormValue) => void }) {
  const c = useColors();
  const [picker, setPicker] = useState<'time' | 'expiry' | null>(null);
  const [pickMeal, setPickMeal] = useState<Meal | ''>('');
  const set = (patch: Partial<MedFormValue>) => onChange({ ...value, ...patch });
  const toggle = (t: string) => set({ times: value.times.includes(t) ? value.times.filter((x) => x !== t) : [...value.times, t].sort() });
  // Chips: Settings → Meal times (moved before or after food to match the dose text), times already used by saved
  // medicines, and this one's.
  const saved = useLoad(useCallback(() => api.medications('active'), [])).data;
  const { settings } = useSettings();
  const doseMeal = mealOf(value.dose_text);
  const shift = doseMeal === 'before' ? -settings.beforeMinutes : doseMeal === 'after' ? settings.afterMinutes : 0;
  const mealAt = new Map(MEALS.map((k) => [addMinutes(settings.meals[k], shift), MEAL_NAME[k]]));
  const all = [...new Set([...mealAt.keys(), ...(saved ?? []).flatMap((m) => m.times), ...value.times])].sort();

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
            <Chip key={t} testID={`time-${t}`} role="checkbox" label={`Reminder at ${clock(t)}${mealAt.has(t) ? `, ${mealAt.get(t)}` : ''}`}
              text={mealAt.has(t) ? `${mealAt.get(t)} ${clock(t)}` : clock(t)} mono={!mealAt.has(t)}
              on={value.times.includes(t)} onPress={() => toggle(t)} />
          ))}
          <Pressable testID="add-time" accessibilityRole="button" accessibilityLabel="Add another reminder time"
            onPress={() => { setPickMeal(mealOf(value.dose_text)); setPicker('time'); }} style={[s.addChip, { borderColor: c.edge }]}>
            <Icon name="add" size={18} color={c.red2} />
            <T v="callout">Other time</T>
          </Pressable>
        </View>
      </View>

      <Field label="Doses left in the pack (optional)" placeholder="30" value={value.doses_left} testID="field-doses-left"
        keyboardType="number-pad" onChangeText={(doses_left) => set({ doses_left })} maxLength={4} />

      <Field label="Batch number (optional)" placeholder="DL2411" value={value.batch_no} testID="field-batch" autoCapitalize="characters"
        onChangeText={(batch_no) => set({ batch_no })} maxLength={50} />

      <View style={{ gap: 6 }}>
        <FieldLabel>Expiry date (optional)</FieldLabel>
        <Pressable testID="field-expiry" accessibilityRole="button"
          accessibilityLabel={`Expiry date, ${value.expiry_date ? fmtExpiry(expiryIso(value.expiry_date)!) : 'not set'}`}
          onPress={() => setPicker('expiry')} style={[s.select, { backgroundColor: c.fill, borderColor: c.edge }]}>
          <Icon name="expiry" size={20} color={c.fg2} />
          <T v={value.expiry_date ? 'mono' : 'body'} style={{ flex: 1 }} color={value.expiry_date ? c.fg : c.fg3}>
            {value.expiry_date ? fmtExpiry(expiryIso(value.expiry_date)!) : 'Month and year from the pack'}
          </T>
          <Icon name="chevron-forward" size={18} color={c.fg3} />
        </Pressable>
      </View>

      <PickerSheet visible={picker === 'time'} testID="time-picker" title="Reminder time"
        columns={CLOCK} value={['09', '00']} onCancel={() => setPicker(null)}
        onDone={([h, m]) => {
          const t = `${h}:${m}`;
          setPicker(null);
          const times = value.times.includes(t) ? value.times : [...value.times, t].sort();
          set({ times, ...(pickMeal ? { dose_text: withMeal(value.dose_text, pickMeal) } : {}) });
        }}>
        <View style={s.meals} accessibilityRole="radiogroup">
          {(['before', 'after'] as Meal[]).map((k) => { /* "with food" is still read from older dose text, no longer offered */
            const on = pickMeal === k;
            return (
              <Pressable key={k} testID={`time-picker-meal-${k}`} accessibilityRole="radio" accessibilityState={{ selected: on }}
                accessibilityLabel={MEAL_TEXT[k]} onPress={() => setPickMeal(on ? '' : k)}
                style={({ pressed }) => [s.meal, { backgroundColor: on ? c.fill2 : c.fill, borderColor: on ? c.red2 : c.sep },
                  pressed && { opacity: 0.7 }]}>
                <T v="callout" color={on ? c.fg : c.fg2}>{MEAL_TEXT[k]}</T>
              </Pressable>
            );
          })}
        </View>
      </PickerSheet>

      <PickerSheet visible={picker === 'expiry'} testID="expiry-picker" title="Expiry date"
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
  meals: { flexDirection: 'row', gap: 8 },
  meal: { flex: 1, minHeight: 48, borderRadius: radius.sm, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  select: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: radius.md, borderWidth: 1, paddingHorizontal: 14, minHeight: 50 },
});
