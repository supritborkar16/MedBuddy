import Constants from 'expo-constants';
import * as Haptics from 'expo-haptics';
import { ReactNode, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Switch, TextInput, View } from 'react-native';

import { Avatar, Badge, Chip, Disclaimer, GroupLabel, Icon, IconName, Screen, T } from '@/components/ui';
import { PickerSheet, TimePreview, pad2, range } from '@/components/WheelPicker';
import { API_URL, api } from '@/lib/api';
import { syncReminders } from '@/lib/reminders';
import { Settings, useSettings } from '@/lib/settings';
import { elevation, radius, type, useColors } from '@/lib/theme';

const AVATAR_COLORS = ['#FF6B5E', '#FF9F0A', '#30C46B', '#2FA8C4', '#0A84FF', '#AF52DE', '#FF4F9A', '#8E8E93'];
const APPEARANCE: [Settings['appearance'], string, IconName][] = [
  ['system', 'Automatic', 'phone-portrait'], ['light', 'Light', 'sunny'], ['dark', 'Dark', 'moon'],
];
const SNOOZE = [5, 10, 15, 30];

/** Built from what the server has actually imported (issue #14), not a fixed sentence. */
function sourcesText(list: { source: string; version: string }[] | null) {
  if (!list) return 'Could not load the list of sources from the server.';
  const has = (s: string) => list.filter((d) => d.source === s).map((d) => d.version);
  const ddinter = has('DDINTER');
  return [
    has('MEDBUDDY_SEED').length ? 'MedBuddy starter rules (not yet clinically reviewed).' : null,
    has('IN_MEDICINE_DATASET').length ? 'Indian brand list: unverified online dataset.' : null,
    ddinter.length ? `DDInter ${ddinter.join(', ')}: imported.` : 'DDInter: not imported yet.',
    ...list.filter((d) => !['MEDBUDDY_SEED', 'IN_MEDICINE_DATASET', 'DDINTER'].includes(d.source))
      .map((d) => `${d.source} ${d.version}: imported.`),
  ].filter(Boolean).join(' ');
}

export default function SettingsScreen() {
  const c = useColors();
  const { settings, update } = useSettings();
  const [conn, setConn] = useState<{ ok: boolean; text: string } | null>(null);
  const [picker, setPicker] = useState(false);
  const tick = () => { if (settings.haptics) Haptics.selectionAsync().catch(() => {}); };
  const [sources, setSources] = useState<Awaited<ReturnType<typeof api.sources>> | null>(null);
  useEffect(() => { api.sources().then(setSources).catch(() => setSources(null)); }, []);

  async function setReminders(on: boolean) {
    tick();
    await update({ reminders: on });
    syncReminders(); // re-reads the stored setting: schedules or clears every reminder
  }

  async function checkConnection() {
    setConn({ ok: true, text: 'Checking…' });
    const t0 = Date.now();
    try {
      await api.health();
      setConn({ ok: true, text: `Connected · ${Date.now() - t0} ms` });
    } catch {
      setConn({ ok: false, text: 'Not reachable' });
    }
  }

  return (
    <Screen testID="settings-screen" back="Summary" title="Settings">
      {/* Profile */}
      <View style={[st.card, st.profile, { backgroundColor: c.card }, elevation(c)]}>
        <Avatar size={76} />
        <TextInput testID="settings-name" value={settings.name} onChangeText={(name) => update({ name })}
          placeholder="Your name" placeholderTextColor={c.fg3} accessibilityLabel="Your name" maxLength={40}
          style={[st.name, type.title2, { color: c.fg }]} textAlign="center" autoCapitalize="words" />
        <T v="footnote" color={c.fg2}>Stored on this phone only</T>
        <View style={st.swatches} accessibilityRole="radiogroup" accessibilityLabel="Avatar colour">
          {AVATAR_COLORS.map((col) => {
            const on = settings.avatarColor === col;
            return (
              <Pressable key={col} testID={`avatar-color-${col.slice(1)}`} accessibilityRole="radio"
                accessibilityState={{ checked: on }} accessibilityLabel={`Colour ${col}`} hitSlop={4}
                onPress={() => { tick(); update({ avatarColor: col }); }}
                style={[st.swatch, { backgroundColor: col, borderColor: on ? c.fg : 'transparent' }]}>
                {on ? <Icon name="checkmark" size={16} color="#FFFFFF" strokeWidth={3} /> : null}
              </Pressable>
            );
          })}
        </View>
      </View>

      <GroupLabel>Appearance</GroupLabel>
      <View style={[st.card, st.appearance, { backgroundColor: c.card }, elevation(c)]} accessibilityRole="radiogroup">
        {APPEARANCE.map(([mode, label, icon]) => {
          const on = settings.appearance === mode;
          return (
            <Pressable key={mode} testID={`appearance-${mode}`} accessibilityRole="radio" accessibilityState={{ checked: on }}
              accessibilityLabel={label} onPress={() => { tick(); update({ appearance: mode }); }}
              style={[st.mode, { backgroundColor: on ? c.accent : c.fill }]}>
              <Icon name={icon} size={24} color={on ? c.onAccent : c.fg2} />
              <T v="footnote" color={on ? c.onAccent : c.fg} style={{ fontWeight: on ? '600' : '400' }}>{label}</T>
            </Pressable>
          );
        })}
      </View>

      <GroupLabel>Reminders</GroupLabel>
      <View style={[st.card, { backgroundColor: c.card }]}>
        <SettingRow icon="notifications" color={c.indigo} title="Dose reminders" sub="A notification at each scheduled time"
          right={<Switch testID="setting-reminders" accessibilityLabel="Dose reminders" value={settings.reminders}
            onValueChange={setReminders} trackColor={{ true: c.green }} thumbColor="#fff" />} />
        <SettingRow icon="alarm" color={c.taupe} title="Snooze for" sub="Used by Snooze on the Summary screen" last={false}>
          <View style={st.segs} accessibilityRole="radiogroup">
            {SNOOZE.map((n) => {
              const on = settings.snoozeMinutes === n;
              return (
                <View key={n} style={{ flex: 1 }}>
                  <Chip testID={`snooze-${n}`} small text={`${n} min`} label={`${n} minutes`} on={on}
                    onPress={() => { tick(); update({ snoozeMinutes: n }); }} />
                </View>
              );
            })}
          </View>
        </SettingRow>
        <SettingRow icon="time" color={c.indigo} title="Reminder presets" last={false}
          sub="Times offered when you add a medicine. Nothing is picked for you.">
          <View style={st.presets}>
            {settings.reminderPresets.map((t) => (
              <TimeTag key={t} t={t} id="preset" onRemove={() => { tick(); update({ reminderPresets: settings.reminderPresets.filter((x) => x !== t) }); }} />
            ))}
            <Pressable testID="preset-add" accessibilityRole="button" accessibilityLabel="Add a preset time"
              onPress={() => setPicker(true)} style={[st.addTag, { borderColor: c.fg3 }]}>
              <Icon name="add" size={16} color={c.fg} />
              <T v="footnote" style={{ fontWeight: '600' }}>Add time</T>
            </Pressable>
          </View>
          {settings.recentTimes.length ? (
            <View style={{ gap: 6, paddingLeft: 44 }}>
              <T v="footnote" color={c.fg2}>Recently used (also offered)</T>
              <View style={[st.presets, { paddingLeft: 0 }]}>
                {settings.recentTimes.map((t) => (
                  <TimeTag key={t} t={t} id="recent" onRemove={() => { tick(); update({ recentTimes: settings.recentTimes.filter((x) => x !== t) }); }} />
                ))}
              </View>
            </View>
          ) : null}
        </SettingRow>
        <SettingRow icon="hand-left" color={c.plum} title="Haptics" sub="Gentle taps on wheels, tabs and check-offs" last
          right={<Switch testID="setting-haptics" accessibilityLabel="Haptics" value={settings.haptics}
            onValueChange={(haptics) => update({ haptics })} trackColor={{ true: c.green }} thumbColor="#fff" />} />
      </View>

      <GroupLabel>Safety checks</GroupLabel>
      <View style={[st.card, { backgroundColor: c.card }]}>
        <SettingRow icon="shield-checkmark" color={c.green} title="Three outcomes, never “safe”"
          sub="Interaction found · No interaction found in checked sources · Unable to assess" />
        <SettingRow icon="library" color={c.indigo} title="Sources" sub={sourcesText(sources)} />
        <SettingRow icon="help-buoy" color={c.gray} title="Unverified medicines" last
          sub="Medicines whose ingredients are not confirmed are reported as “Unable to assess” until reviewed." />
      </View>

      <GroupLabel>Connection</GroupLabel>
      <View style={[st.card, { backgroundColor: c.card }]}>
        <SettingRow icon="server" color={c.taupe} title="MedBuddy server" sub={API_URL}
          right={conn ? <T v="footnote" testID="connection-status" color={conn.ok ? c.green : c.red} style={{ fontWeight: '600' }}>{conn.text}</T> : null} />
        <Pressable testID="check-connection" accessibilityRole="button" onPress={checkConnection}
          style={({ pressed }) => [st.action, pressed && { opacity: 0.6 }]}>
          <T v="headline">Check connection</T>
        </Pressable>
      </View>

      <GroupLabel>About</GroupLabel>
      <View style={[st.card, { backgroundColor: c.card }]}>
        <SettingRow icon="heart" color={c.heart} title="MedBuddy" sub={`Version ${Constants.expoConfig?.version ?? '—'} · prototype, synthetic data only`} last />
      </View>
      <Disclaimer />
      <PickerSheet visible={picker} testID="preset-picker" title="Preset time" icon="alarm" accent={c.indigo}
        preview={([h, m]) => <TimePreview hh={h} mm={m} />}
        columns={[{ key: 'hour', label: 'Hour', options: range(0, 23).map((n) => ({ label: pad2(n), value: pad2(n) })) },
          { key: 'minute', label: 'Minute', options: range(0, 59).map((n) => ({ label: pad2(n), value: pad2(n) })) }]}
        value={['10', '00']} onCancel={() => setPicker(false)}
        onDone={([h, m]) => {
          const t = `${h}:${m}`;
          setPicker(false);
          tick();
          update({ reminderPresets: [...new Set([...settings.reminderPresets, t])].sort(),
            recentTimes: settings.recentTimes.filter((x) => x !== t) });
        }} />
    </Screen>
  );
}

/** Settings row: glossy badge, title and note (design system badges). */
/** A time chip with a remove (×) control: preset-HH:MM / preset-remove-HH:MM (or recent-…). */
function TimeTag({ t, id, onRemove }: { t: string; id: 'preset' | 'recent'; onRemove: () => void }) {
  const c = useColors();
  return (
    <View testID={`${id}-${t}`} style={[st.tag, { backgroundColor: c.card }, elevation(c)]}>
      <T v="footnote" style={{ fontWeight: '600', fontVariant: ['tabular-nums'] }}>{t}</T>
      <Pressable testID={`${id}-remove-${t}`} accessibilityRole="button" accessibilityLabel={`Remove ${t}`} hitSlop={8}
        onPress={onRemove} style={[st.tagX, { backgroundColor: c.fill }]}>
        <Icon name="close" size={12} color={c.fg2} strokeWidth={2.4} />
      </Pressable>
    </View>
  );
}

function SettingRow({ icon, color, title, sub, right, last, children }: {
  icon: IconName; color: string; title: string; sub?: string; right?: ReactNode; last?: boolean; children?: ReactNode;
}) {
  const c = useColors();
  return (
    <View style={[st.row, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.sep }]}>
      <View style={st.rowTop}>
        <Badge icon={icon} color={color} size={32} />
        <View style={{ flex: 1, gap: 2 }}>
          <T>{title}</T>
          {sub ? <T v="footnote" color={c.fg2}>{sub}</T> : null}
        </View>
        {right}
      </View>
      {children}
    </View>
  );
}

const st = StyleSheet.create({
  card: { borderRadius: radius.lg, overflow: 'hidden' },
  profile: { alignItems: 'center', gap: 6, paddingVertical: 22, paddingHorizontal: 16 },
  name: { minWidth: 200, paddingVertical: 4 },
  swatches: { flexDirection: 'row', gap: 10, marginTop: 10, flexWrap: 'wrap', justifyContent: 'center' },
  swatch: { width: 30, height: 30, borderRadius: 15, borderWidth: 2.5, alignItems: 'center', justifyContent: 'center' },
  appearance: { flexDirection: 'row', gap: 8, padding: 8 },
  mode: { flex: 1, alignItems: 'center', gap: 6, paddingVertical: 14, borderRadius: radius.lg },
  row: { paddingVertical: 12, paddingHorizontal: 14, gap: 10 },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  segs: { flexDirection: 'row', gap: 8, paddingLeft: 44 },
  action: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 14 },
  presets: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingLeft: 44 },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: radius.pill, paddingLeft: 12, paddingRight: 6, minHeight: 32 },
  tagX: { width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  addTag: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1.5, borderStyle: 'dashed', borderRadius: radius.pill,
    paddingHorizontal: 12, minHeight: 32 },
});
