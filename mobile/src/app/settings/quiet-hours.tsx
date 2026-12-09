import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { CLOCK } from '@/components/MedForm';
import { SettingRow, Toggle } from '@/components/SettingRow';
import { Card, Screen, T } from '@/components/ui';
import { PickerSheet } from '@/components/WheelPicker';
import { syncReminders } from '@/lib/reminders';
import { useSettings } from '@/lib/settings';
import { clock, useColors } from '@/lib/theme';

/** Settings → Quiet hours: when nudges, stock and expiry notes wait. Dose reminders are never held back. */
export default function QuietHoursScreen() {
  const c = useColors();
  const { settings, update } = useSettings();
  const q = settings.quiet;
  const [pick, setPick] = useState<'from' | 'to' | null>(null);
  const save = async (quiet: typeof q) => { await update({ quiet }); syncReminders(); };
  return (
    <Screen testID="quiet-hours-screen" back="Settings" title="Quiet hours">
      <Card style={st.group}>
        <SettingRow icon="moon" title="Quiet hours" last={!q.on}
          right={<Toggle testID="quiet-on" label="Quiet hours" value={q.on} onChange={(on) => save({ ...q, on })} />} />
        {q.on ? (
          <>
            <SettingRow icon="moon" title="From" value={clock(q.from)} testID="quiet-from" onPress={() => setPick('from')} />
            <SettingRow icon="sun" title="To" value={clock(q.to)} testID="quiet-to" onPress={() => setPick('to')} last />
          </>
        ) : null}
      </Card>
      <T v="footnote" color={c.fg2} style={{ marginHorizontal: 2 }}>
        Missed-dose nudges and stock and expiry notes wait until quiet hours end. A dose you scheduled in quiet hours still rings.
      </T>
      <PickerSheet visible={!!pick} testID="quiet-picker" title={pick === 'from' ? 'Quiet from' : 'Quiet until'} columns={CLOCK}
        value={(pick === 'to' ? q.to : q.from).split(':')} onCancel={() => setPick(null)}
        onDone={([h, m]) => { save({ ...q, [pick!]: `${h}:${m}` }); setPick(null); }} />
    </Screen>
  );
}

const st = StyleSheet.create({ group: { paddingVertical: 0, gap: 0 } });
