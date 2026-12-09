import * as Haptics from 'expo-haptics';
import { ReactNode, useState } from 'react';
import { Pressable, StyleSheet, Switch, View } from 'react-native';

import { useSettings } from '@/lib/settings';
import { useColors } from '@/lib/theme';

import { Chip, Icon, IconBubble, IconName, T } from './ui';

/** Settings row: a quiet icon, title and note, a value or control on the right, and anything below it.
 * With onPress it opens something (chevron); tint 'red' marks a destructive row. */
export function SettingRow({ icon, title, sub, value, right, last, children, onPress, testID, tint }: {
  icon: IconName; title: string; sub?: string | null; value?: string; right?: ReactNode; last?: boolean; children?: ReactNode;
  onPress?: () => void; testID?: string; tint?: 'red';
}) {
  const c = useColors();
  const color = tint === 'red' ? c.red2 : undefined;
  const top = (
    <View style={st.rowTop}>
      <IconBubble icon={icon} color={color} />
      <View style={{ flex: 1, gap: 2 }}>
        <T v="headline" color={color}>{title}</T>
        {sub ? <T v="footnote" color={c.fg2}>{sub}</T> : null}
      </View>
      {value ? <T v="callout" color={c.fg2} style={st.value} numberOfLines={1}>{value}</T> : null}
      {right}
      {onPress ? <Icon name="chevron-forward" size={16} color={c.fg3} /> : null}
    </View>
  );
  return (
    <View style={[st.row, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.sep }]}>
      {onPress ? (
        <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={value ? `${title}, ${value}` : title}
          onPress={onPress} style={({ pressed }) => pressed && { opacity: 0.6 }}>{top}</Pressable>
      ) : <View testID={testID}>{top}</View>}
      {children}
    </View>
  );
}

/** A Settings switch: crimson when on, a light tap when changed. */
export function Toggle({ value, onChange, testID, label, disabled }: {
  value: boolean; onChange: (v: boolean) => void; testID: string; label: string; disabled?: boolean;
}) {
  const c = useColors();
  const haptics = useSettings().settings.haptics;
  return (
    <Switch testID={testID} accessibilityLabel={label} value={value} disabled={disabled}
      onValueChange={(v) => { if (haptics) Haptics.selectionAsync().catch(() => {}); onChange(v); }}
      trackColor={{ true: c.red, false: c.fill2 }} thumbColor="#fff" />
  );
}

/** A row whose value is one of a few choices: tap it to show them as chips under the row. */
export function ChoiceRow<K extends string | number>({ icon, title, sub, value, options, onChange, testID, last }: {
  icon: IconName; title: string; sub?: string; value: K; options: [K, string][]; onChange: (k: K) => void; testID: string; last?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const haptics = useSettings().settings.haptics;
  const label = options.find(([k]) => k === value)?.[1] ?? '';
  return (
    <SettingRow icon={icon} title={title} sub={sub} value={label} last={last} testID={testID} onPress={() => setOpen((o) => !o)}>
      {open ? (
        <View style={st.chips} accessibilityRole="radiogroup">
          {options.map(([k, text]) => (
            <Chip key={String(k)} testID={`${testID}-${k}`} small text={text} on={k === value}
              onPress={() => { if (haptics) Haptics.selectionAsync().catch(() => {}); onChange(k); setOpen(false); }} />
          ))}
        </View>
      ) : null}
    </SettingRow>
  );
}

const st = StyleSheet.create({
  row: { paddingVertical: 12, gap: 10 },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  value: { maxWidth: '42%' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingLeft: 52 },
});
