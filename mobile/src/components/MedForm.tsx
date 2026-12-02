import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useColors } from '@/lib/theme';

import { Button, Field } from './ui';

export type MedFormValue = { dose_text: string; times: string[]; batch_no: string; expiry_date: string };
const PRESETS = ['08:00', '14:00', '21:00'];
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const ISO = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

/** Returns an error message, or null when the form can be saved. */
export function validate(v: MedFormValue): string | null {
  if (v.expiry_date && (!ISO.test(v.expiry_date) || isNaN(Date.parse(v.expiry_date)))) return 'Expiry date must be YYYY-MM-DD.';
  return null;
}

export function toInput(v: MedFormValue) {
  return { dose_text: v.dose_text.trim() || null, times: v.times, batch_no: v.batch_no.trim() || null, expiry_date: v.expiry_date.trim() || null };
}

export function MedForm({ value, onChange }: { value: MedFormValue; onChange: (v: MedFormValue) => void }) {
  const c = useColors();
  const [custom, setCustom] = useState('');
  const set = (patch: Partial<MedFormValue>) => onChange({ ...value, ...patch });
  const toggle = (t: string) => set({ times: value.times.includes(t) ? value.times.filter((x) => x !== t) : [...value.times, t].sort() });
  const all = [...new Set([...PRESETS, ...value.times])].sort();

  return (
    <View style={{ gap: 14 }}>
      <Field label="Dose (optional)" placeholder="1 tablet · after food" value={value.dose_text} testID="field-dose"
        onChangeText={(dose_text) => set({ dose_text })} maxLength={100} />
      <View style={{ gap: 6 }}>
        <Text style={{ color: c.fg2, fontSize: 13 }}>Reminder times (daily)</Text>
        <View style={s.chips}>
          {all.map((t) => {
            const on = value.times.includes(t);
            return (
              <Pressable key={t} testID={`time-${t}`} accessibilityRole="checkbox" accessibilityState={{ checked: on }}
                accessibilityLabel={`Reminder at ${t}`} onPress={() => toggle(t)}
                style={[s.chip, { backgroundColor: on ? c.med : c.card }]}>
                <Text style={{ color: on ? '#fff' : c.fg, fontWeight: '600', fontVariant: ['tabular-nums'] }}>{t}</Text>
              </Pressable>
            );
          })}
        </View>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
          <View style={{ flex: 1 }}>
            <Field label="Other time" placeholder="HH:MM" value={custom} testID="field-custom-time" maxLength={5}
              keyboardType="numbers-and-punctuation" onChangeText={setCustom} />
          </View>
          <View style={{ width: 90 }}>
            <Button kind="plain" title="Add" testID="add-custom-time" disabled={!HHMM.test(custom) || value.times.includes(custom)}
              onPress={() => { toggle(custom); setCustom(''); }} />
          </View>
        </View>
      </View>
      <Field label="Batch number (optional)" placeholder="DL2411" value={value.batch_no} testID="field-batch" autoCapitalize="characters"
        onChangeText={(batch_no) => set({ batch_no })} maxLength={50} />
      <Field label="Expiry date (optional)" placeholder="YYYY-MM-DD" value={value.expiry_date} testID="field-expiry" maxLength={10}
        keyboardType="numbers-and-punctuation" onChangeText={(expiry_date) => set({ expiry_date })} />
    </View>
  );
}

const s = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderRadius: 999, paddingHorizontal: 16, paddingVertical: 10, minHeight: 44, justifyContent: 'center' },
});
