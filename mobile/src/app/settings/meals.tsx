import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { CLOCK } from '@/components/MedForm';
import { ChoiceRow, SettingRow } from '@/components/SettingRow';
import { Card, Screen, T } from '@/components/ui';
import { PickerSheet } from '@/components/WheelPicker';
import { Meal, useSettings } from '@/lib/settings';
import { clock, useColors } from '@/lib/theme';

const MEALS: [Meal, string][] = [['breakfast', 'Breakfast'], ['lunch', 'Lunch'], ['dinner', 'Dinner'], ['bedtime', 'Bedtime']];
const GAPS: [number, string][] = [[15, '15 min'], [30, '30 min'], [45, '45 min'], [60, '1 h']];

/** Settings → Meal times: offered as reminder times when you add or edit a medicine. */
export default function MealTimesScreen() {
  const c = useColors();
  const { settings, update } = useSettings();
  const [pick, setPick] = useState<Meal | null>(null);
  return (
    <Screen testID="meals-screen" back="Settings" title="Meal times">
      <Card style={st.group}>
        {MEALS.map(([k, label], i) => (
          <SettingRow key={k} icon={k === 'bedtime' ? 'moon' : 'meal'} title={label} value={clock(settings.meals[k])}
            testID={`meal-${k}`} onPress={() => setPick(k)} last={i === MEALS.length - 1} />
        ))}
      </Card>
      <Card style={st.group}>
        <ChoiceRow icon="time" title="“Before food” means" testID="meal-before" value={settings.beforeMinutes} options={GAPS.map(([n, t]) => [n, `${t} before`])}
          onChange={(beforeMinutes) => update({ beforeMinutes })} />
        <ChoiceRow icon="time" title="“After food” means" testID="meal-after" value={settings.afterMinutes} options={GAPS.map(([n, t]) => [n, `${t} after`])}
          onChange={(afterMinutes) => update({ afterMinutes })} last />
      </Card>
      <T v="footnote" color={c.fg2} style={{ marginHorizontal: 2 }}>
        When you add a medicine, these times show up as choices, moved before or after the meal to match its dose. Changing a meal
        does not move reminders you already set. Follow the instructions on the pack and from your doctor first.
      </T>
      <PickerSheet visible={!!pick} testID="meal-picker" title={MEALS.find(([k]) => k === pick)?.[1] ?? ''} columns={CLOCK}
        value={(pick ? settings.meals[pick] : '08:30').split(':')} onCancel={() => setPick(null)}
        onDone={([h, m]) => { update({ meals: { ...settings.meals, [pick!]: `${h}:${m}` } }); setPick(null); }} />
    </Screen>
  );
}

const st = StyleSheet.create({ group: { paddingVertical: 0, gap: 0 } });
