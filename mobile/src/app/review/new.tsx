import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button, Chip, Field, FieldLabel, Icon, Notice, Screen, T } from '@/components/ui';
import { PickerSheet, pad2, range } from '@/components/WheelPicker';
import { api } from '@/lib/api';
import { MONTHS, elevation, fmtDate, lastDayOfMonth, radius, useColors } from '@/lib/theme';

function today() {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/** "Mark as reviewed with my doctor": the user's own note on one finding. It never changes the rule or the outcome. */
export default function NewReview() {
  const c = useColors();
  const p = useLocalSearchParams<{ rule: string; a: string; b: string; pair: string }>();
  const [name, setName] = useState('');
  const [role, setRole] = useState<'doctor' | 'pharmacist'>('doctor');
  const [date, setDate] = useState(today());
  const [plan, setPlan] = useState('');
  const [picker, setPicker] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const year = new Date().getFullYear();

  async function save() {
    if (date > today()) { setError('Pick today or an earlier date.'); return; }
    setBusy(true);
    try {
      await api.addReview({ rule_id: Number(p.rule), medication_a_id: Number(p.a), medication_b_id: Number(p.b),
        reviewer_name: name.trim(), reviewer_role: role, reviewed_on: date, plan_text: plan.trim() });
      router.back();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const [y, m, d] = date.split('-');
  return (
    <Screen testID="review-new-screen" back="Safety" title="Reviewed with my doctor" eyebrow={p.pair}>
      <Notice text="A note for yourself. The warning stays listed and shows calmly until a dose, time, medicine or the interaction record changes, or 12 months pass." />
      <Field label="Who you spoke to" value={name} onChangeText={setName} testID="review-name" maxLength={200}
        placeholder="e.g. Dr. S. Mehta" />
      <View style={{ gap: 6 }}>
        <FieldLabel>Role</FieldLabel>
        <View style={s.row} accessibilityRole="radiogroup">
          <Chip testID="review-role-doctor" text="Doctor" on={role === 'doctor'} onPress={() => setRole('doctor')} />
          <Chip testID="review-role-pharmacist" text="Pharmacist" on={role === 'pharmacist'} onPress={() => setRole('pharmacist')} />
        </View>
      </View>
      <View style={{ gap: 6 }}>
        <FieldLabel>Date</FieldLabel>
        <Pressable testID="review-date" accessibilityRole="button" accessibilityLabel={`Date, ${fmtDate(date)}`}
          onPress={() => setPicker(true)} style={[s.select, { backgroundColor: c.card }, elevation(c)]}>
          <Icon name="calendar-outline" size={18} color={c.fg2} />
          <T>{date === today() ? 'Today' : fmtDate(date)}</T>
        </Pressable>
      </View>
      <Field label="What you agreed" value={plan} onChangeText={setPlan} testID="review-plan" maxLength={1000} multiline
        placeholder="e.g. Keep both, take with food, report stomach pain" style={{ minHeight: 90, textAlignVertical: 'top' }} />
      {error ? <Notice tone="error" text={error} testID="review-error" /> : null}
      <Button title="Save note" testID="review-save" busy={busy} disabled={!name.trim() || !plan.trim()} onPress={save} />

      <PickerSheet visible={picker} testID="review-date-picker" title="Date" icon="calendar" accent={c.taupe}
        columns={[
          { key: 'day', label: 'Day', options: range(1, 31).map((n) => ({ label: String(n), value: pad2(n) })) },
          { key: 'month', label: 'Month', flex: 1.3, options: MONTHS.map((n, i) => ({ label: n, value: pad2(i + 1) })) },
          { key: 'year', label: 'Year', options: range(year - 2, year).map((n) => ({ label: String(n), value: String(n) })) },
        ]}
        value={[d, m, y]} onCancel={() => setPicker(false)}
        onDone={([dd, mm, yy]) => {
          setPicker(false);
          setDate(`${yy}-${mm}-${pad2(Math.min(Number(dd), lastDayOfMonth(Number(yy), Number(mm))))}`);
        }} />
    </Screen>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  select: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: radius.md, paddingHorizontal: 14, minHeight: 50 },
});
