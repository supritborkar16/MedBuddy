import Constants from 'expo-constants';
import * as Haptics from 'expo-haptics';
import { ReactNode, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Switch, View } from 'react-native';

import { Card, Disclaimer, GroupLabel, Icon, IconBubble, IconName, Screen, Segmented, T, Chip } from '@/components/ui';
import { PickerSheet, pad2, range } from '@/components/WheelPicker';
import { API_URL, api } from '@/lib/api';
import { alarmModule, syncReminders } from '@/lib/reminders';
import { useSettings } from '@/lib/settings';
import { radius, useColors } from '@/lib/theme';

const SNOOZE = [5, 10, 15, 30];

/** Built from what the server has actually imported (issue #14), not a fixed sentence. */
function sourcesText(list: { source: string; version: string }[] | null) {
  if (!list) return 'Could not load the list of sources from the server.';
  const has = (s: string) => list.filter((d) => d.source === s).map((d) => d.version);
  return [
    has('MEDBUDDY_SEED').length ? 'MedBuddy starter brands (not yet pharmacist-verified) and test batch alerts.' : null,
    has('IN_MEDICINE_DATASET').length ? 'Indian brand list: unverified online dataset.' : null,
    ...list.filter((d) => !['MEDBUDDY_SEED', 'IN_MEDICINE_DATASET'].includes(d.source))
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

  async function setAlarm(on: boolean) {
    tick();
    await update({ alarm: on });
    syncReminders();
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
    <Screen testID="settings-screen" back="Home" title="Settings">
      <GroupLabel>Look</GroupLabel>
      <Segmented testID="look" value={settings.look} onChange={(look) => { tick(); update({ look }); }}
        options={[['glow', 'Soft glow'], ['flat', 'Flat']]} />
      <T v="footnote" color={c.fg2} style={{ marginHorizontal: 2 }}>
        Each medicine has its own colour so you can tell them apart. Change it on the medicine’s page.
      </T>

      <GroupLabel>Reminders</GroupLabel>
      <Card style={st.group}>
        <SettingRow icon="notifications" title="Dose reminders" sub="A notification at each scheduled time"
          right={<Switch testID="setting-reminders" accessibilityLabel="Dose reminders" value={settings.reminders}
            onValueChange={setReminders} trackColor={{ true: c.red, false: c.fill2 }} thumbColor="#fff" />} />
        {alarmModule ? (
          <SettingRow icon="alarm" title="Ring like an alarm"
            sub={alarmModule.canFullScreen() ? 'Loud and repeating on the alarm volume, until you answer it'
              : 'Full-screen alarms are off for MedBuddy, so it rings as a banner.'}
            right={<Switch testID="setting-alarm" accessibilityLabel="Ring like an alarm" value={settings.alarm}
              disabled={!settings.reminders} onValueChange={setAlarm} trackColor={{ true: c.red, false: c.fill2 }} thumbColor="#fff" />}>
            {alarmModule.canFullScreen() ? null : (
              <Pressable testID="allow-full-screen" accessibilityRole="button" onPress={() => alarmModule!.openFullScreenSettings()}
                style={({ pressed }) => [st.action, pressed && { opacity: 0.6 }]}>
                <T v="headline" color={c.red2}>Allow full-screen alarms</T>
              </Pressable>
            )}
          </SettingRow>
        ) : null}
        <SettingRow icon="alarm" title="Remind me later" sub="How long “Remind me later” waits">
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
        <SettingRow icon="time" title="Reminder presets"
          sub="Times offered when you add a medicine. Nothing is picked for you.">
          <View style={st.presets}>
            {settings.reminderPresets.map((t) => (
              <TimeTag key={t} t={t} id="preset" onRemove={() => { tick(); update({ reminderPresets: settings.reminderPresets.filter((x) => x !== t) }); }} />
            ))}
            <Pressable testID="preset-add" accessibilityRole="button" accessibilityLabel="Add a preset time"
              onPress={() => setPicker(true)} style={[st.addTag, { borderColor: c.fg3 }]}>
              <Icon name="add" size={16} color={c.red2} />
              <T v="caption">Add time</T>
            </Pressable>
          </View>
          {settings.recentTimes.length ? (
            <View style={{ gap: 6, paddingLeft: 52 }}>
              <T v="footnote" color={c.fg2}>Recently used (also offered)</T>
              <View style={[st.presets, { paddingLeft: 0 }]}>
                {settings.recentTimes.map((t) => (
                  <TimeTag key={t} t={t} id="recent" onRemove={() => { tick(); update({ recentTimes: settings.recentTimes.filter((x) => x !== t) }); }} />
                ))}
              </View>
            </View>
          ) : null}
        </SettingRow>
        <SettingRow icon="hand" title="Haptics" sub="Gentle taps on wheels, tabs and check-offs" last
          right={<Switch testID="setting-haptics" accessibilityLabel="Haptics" value={settings.haptics}
            onValueChange={(haptics) => update({ haptics })} trackColor={{ true: c.red, false: c.fill2 }} thumbColor="#fff" />} />
      </Card>

      <GroupLabel>Data</GroupLabel>
      <Card style={st.group}>
        <SettingRow icon="library" title="Sources" sub={sourcesText(sources)} />
        <SettingRow icon="info" title="Unverified medicines" last
          sub="Catalogue and “Not listed” medicines are shown as unverified until reviewed. Check them against your pack." />
      </Card>

      <GroupLabel>Connection</GroupLabel>
      <Card style={st.group}>
        <SettingRow icon="server" title="MedBuddy server" sub={API_URL}
          right={conn ? <T testID="connection-status" v="caption" color={conn.ok ? c.mint : c.red2}>{conn.text}</T> : null} />
        <Pressable testID="check-connection" accessibilityRole="button" onPress={checkConnection}
          style={({ pressed }) => [st.action, pressed && { opacity: 0.6 }]}>
          <T v="headline" color={c.red2}>Check connection</T>
        </Pressable>
      </Card>

      <GroupLabel>About</GroupLabel>
      <Card style={st.group}>
        <SettingRow icon="sparkles" title="MedBuddy" sub={`Version ${Constants.expoConfig?.version ?? '—'} · prototype, synthetic data only`} last />
      </Card>
      <Disclaimer />
      <PickerSheet visible={picker} testID="preset-picker" title="Preset time"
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

/** A time chip with a remove (×) control: preset-HH:MM / preset-remove-HH:MM (or recent-…). */
function TimeTag({ t, id, onRemove }: { t: string; id: 'preset' | 'recent'; onRemove: () => void }) {
  const c = useColors();
  return (
    <View testID={`${id}-${t}`} style={[st.tag, { backgroundColor: c.fill, borderColor: c.sep }]}>
      <T v="mono">{t}</T>
      <Pressable testID={`${id}-remove-${t}`} accessibilityRole="button" accessibilityLabel={`Remove ${t}`} hitSlop={8}
        onPress={onRemove} style={[st.tagX, { backgroundColor: c.fill2 }]}>
        <Icon name="close" size={12} color={c.fg2} strokeWidth={2.4} />
      </Pressable>
    </View>
  );
}

/** Settings row: a quiet icon, title and note, an optional control on the right, and anything below it. */
function SettingRow({ icon, title, sub, right, last, children }: {
  icon: IconName; title: string; sub?: string; right?: ReactNode; last?: boolean; children?: ReactNode;
}) {
  const c = useColors();
  return (
    <View style={[st.row, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.sep }]}>
      <View style={st.rowTop}>
        <IconBubble icon={icon} />
        <View style={{ flex: 1, gap: 2 }}>
          <T v="headline">{title}</T>
          {sub ? <T v="footnote" color={c.fg2}>{sub}</T> : null}
        </View>
        {right}
      </View>
      {children}
    </View>
  );
}

const st = StyleSheet.create({
  group: { paddingVertical: 0, gap: 0 },
  row: { paddingVertical: 12, gap: 10 },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  segs: { flexDirection: 'row', gap: 8, paddingLeft: 52 },
  action: { minHeight: 48, justifyContent: 'center' },
  presets: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingLeft: 52 },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: radius.pill, borderWidth: 1, paddingLeft: 12, paddingRight: 6, minHeight: 32 },
  tagX: { width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  addTag: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1.5, borderStyle: 'dashed', borderRadius: radius.pill,
    paddingHorizontal: 12, minHeight: 32 },
});
