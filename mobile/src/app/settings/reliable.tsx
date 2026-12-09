import { Linking, StyleSheet, View } from 'react-native';

import { SettingRow } from '@/components/SettingRow';
import { Card, GroupLabel, Screen, T } from '@/components/ui';
import { alarmModule, testReminder } from '@/lib/reminders';
import { useColors } from '@/lib/theme';

// Where each maker hides the setting that kills reminders. Short, so it stays right across versions.
const PHONES: [string, string][] = [
  ['Xiaomi, Redmi, POCO', 'Settings → Apps → MedBuddy → Battery saver → No restrictions. Also turn on Autostart.'],
  ['Samsung', 'Settings → Apps → MedBuddy → Battery → Unrestricted. Remove MedBuddy from Sleeping apps.'],
  ['Oppo, Realme, OnePlus', 'Settings → Apps → MedBuddy → Battery usage → Allow background activity and Allow auto launch.'],
  ['Vivo, iQOO', 'Settings → Battery → Background power consumption → MedBuddy → Allow.'],
  ['Others', 'Settings → Apps → MedBuddy → Battery → Unrestricted or Not optimised.'],
];

/** Settings → Make reminders reliable: the steps that stop phones from silencing dose reminders. */
export default function ReliableScreen() {
  const c = useColors();
  return (
    <Screen testID="reliable-screen" back="Settings" title="Make reminders reliable">
      <T v="callout" color={c.fg2}>
        Many phones stop apps in the background to save battery, and reminders then ring late or not at all. Three steps fix it.
      </T>
      <Card style={st.group}>
        {alarmModule ? (
          <SettingRow icon="battery" title="1. Turn off battery optimisation" testID="reliable-battery" onPress={() => alarmModule!.openBatterySettings()} />
        ) : null}
        <SettingRow icon="notifications" title={`${alarmModule ? 2 : 1}. Allow notifications and alarms`} testID="reliable-permissions"
          onPress={() => Linking.openSettings()} />
        <SettingRow icon="play" title={`${alarmModule ? 3 : 2}. Send a test reminder`} sub="Lock the phone and wait 5 seconds" testID="reliable-test"
          onPress={() => testReminder()} last />
      </Card>
      <GroupLabel>Steps for your phone</GroupLabel>
      {PHONES.map(([who, how]) => (
        <View key={who} style={{ gap: 2 }}>
          <T v="headline">{who}</T>
          <T v="callout" color={c.fg2}>{how}</T>
        </View>
      ))}
      <T v="footnote" color={c.fg2}>Silent mode and Do Not Disturb can also mute plain reminders. “Ring like an alarm” uses the alarm volume instead.</T>
    </Screen>
  );
}

const st = StyleSheet.create({ group: { paddingVertical: 0, gap: 0 } });
