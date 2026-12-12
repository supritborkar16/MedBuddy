import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Linking, Pressable, Share, StyleSheet, View } from 'react-native';

import { useConfirm } from '@/components/Confirm';
import { ChoiceRow, SettingRow, Toggle } from '@/components/SettingRow';
import { Card, Disclaimer, GroupLabel, IconBubble, Screen, Segmented, T } from '@/components/ui';
import { CONTACT_URL, DocKey, STORE_URL } from '@/lib/docs';
import { authenticate } from '@/lib/lock';
import { alarmModule, Problem, reminderProblems, syncReminders, testReminder } from '@/lib/reminders';
import { BACKUP_KEY, Settings, useSettings } from '@/lib/settings';
import { clock, fmtDate, radius, useColors } from '@/lib/theme';
import { canUpdate, checkForUpdate, offer } from '@/lib/updates';

/** Text size steps; 1.3 is the largest that keeps one-line buttons and the tab bar intact. */
const TEXT_SIZES: [string, string][] = [['0.9', 'Small'], ['1', 'Default'], ['1.15', 'Large'], ['1.3', 'Largest']];
const doc = (k: DocKey) => () => router.push(`/info/${k}`);
const open = (url: string) => () => Linking.openURL(url).catch(() => {});

export default function ProfileScreen() {
  const c = useColors();
  const confirm = useConfirm();
  const { settings: s, update } = useSettings();
  const [problems, setProblems] = useState<Problem[]>([]);
  const [lastBackup, setLastBackup] = useState<string | null>(null);
  const taps = useRef(0);

  // Re-checked on focus: the user comes back from Android's settings pages.
  const recheck = useCallback(() => { reminderProblems(s.alarm, () => Linking.openSettings()).then(setProblems); }, [s.alarm]);
  useFocusEffect(useCallback(() => {
    recheck();
    AsyncStorage.getItem(BACKUP_KEY).then(setLastBackup);
  }, [recheck]));

  /** Save, then re-schedule every reminder from the stored settings. */
  async function remind(p: Partial<Settings>) {
    await update(p);
    syncReminders();
  }

  async function setLock(on: boolean) {
    if (on) {
      const err = await authenticate('Turn on app lock');
      if (err) { await confirm({ title: 'App lock is off', message: err, cancel: null, icon: 'lock' }); return; }
    }
    update({ appLock: on });
  }

  async function test() {
    const ok = await testReminder();
    await confirm({ title: ok ? 'Test reminder on its way' : 'Reminders are not available', cancel: null, icon: 'notifications',
      message: ok ? 'It rings in about 5 seconds. Lock the phone to see what the lock screen shows.'
        : 'This build of MedBuddy cannot schedule reminders.' });
  }

  function versionTap() {
    taps.current += 1;
    // Release builds have no Developer screen.
    if (__DEV__ && taps.current >= 7) { taps.current = 0; router.push('/settings/developer'); }
  }

  async function checkNow() {
    try {
      const rel = await checkForUpdate(true);
      if (rel) await offer(confirm, rel);
      else await confirm({ title: 'MedBuddy is up to date', message: `You have the latest version, ${Constants.expoConfig?.version}.`, cancel: null, icon: 'download' });
    } catch {
      await confirm({ title: 'Could not check for updates', message: 'Check your internet connection and try again.', cancel: null, icon: 'download' });
    }
  }

  const minutes = (n: number) => (n ? `${n} min` : 'Off');
  const notesWait = s.quiet.on ? `${s.quiet.from}–${s.quiet.to}` : 'Off';

  return (
    <Screen testID="settings-screen" title="Profile">
      {problems.map((p) => (
        <Pressable key={p.key} testID={`problem-${p.key}`} accessibilityRole="button" accessibilityLabel={`${p.title}. ${p.sub}`}
          onPress={async () => { await p.fix(); recheck(); }} style={({ pressed }) => [st.warn, { backgroundColor: c.amberSoft, borderColor: c.amber }, pressed && { opacity: 0.7 }]}>
          <IconBubble icon="battery" color={c.amber} />
          <View style={{ flex: 1, gap: 2 }}>
            <T v="headline">{p.title}</T>
            <T v="footnote" color={c.fg2}>{p.sub}</T>
          </View>
        </Pressable>
      ))}

      <GroupLabel>Reminders</GroupLabel>
      <Card style={st.group}>
        <SettingRow icon="notifications" title="Dose reminders" sub="At each scheduled time"
          right={<Toggle testID="setting-reminders" label="Dose reminders" value={s.reminders} onChange={(reminders) => remind({ reminders })} />} />
        {alarmModule ? (
          <>
            <SettingRow icon="alarm" title="Ring like an alarm" sub="Full screen, loud, until you answer"
              right={<Toggle testID="setting-alarm" label="Ring like an alarm" value={s.alarm} disabled={!s.reminders}
                onChange={(alarm) => remind({ alarm })} />} />
            <SettingRow icon="volume" title="Sound and vibration" sub="Android's page for MedBuddy's reminders" testID="setting-sound"
              onPress={() => alarmModule!.openSoundSettings(s.alarm)} />
            <SettingRow icon="volume" title="Alarm volume" sub="Shared with your clock app" testID="setting-volume"
              onPress={() => alarmModule!.openVolume()} />
          </>
        ) : null}
        <ChoiceRow icon="time" title="Remind me later" testID="setting-snooze" value={s.snoozeMinutes}
          options={[5, 10, 15, 30].map((n) => [n, `${n} min`] as [number, string])} onChange={(snoozeMinutes) => remind({ snoozeMinutes })} />
        {alarmModule ? (
          <>
            <ChoiceRow icon="repeat" title="Ring again if not answered" testID="setting-ring-again" value={s.ringAgain}
              options={[[0, 'Once'], [1, '1 time'], [2, '2 times'], [3, '3 times']]} onChange={(ringAgain) => remind({ ringAgain })} />
            <ChoiceRow icon="flag" title="Missed-dose nudge" sub="One quiet note if a dose stays unanswered" testID="setting-nudge"
              value={s.nudgeMinutes} options={[0, 15, 30, 60].map((n) => [n, minutes(n)] as [number, string])}
              onChange={(nudgeMinutes) => remind({ nudgeMinutes })} />
            <SettingRow icon="moon" title="Quiet hours" sub="Other notes wait; dose reminders still ring" value={notesWait}
              testID="setting-quiet" onPress={() => router.push('/settings/quiet-hours')} />
            <ChoiceRow icon="calendar" title="Weekend times" sub="Saturday and Sunday reminders ring later" testID="setting-weekend"
              value={s.weekendShift} options={[[0, 'Same'], [30, '+30 min'], [60, '+1 h'], [120, '+2 h']]}
              onChange={(weekendShift) => remind({ weekendShift })} />
          </>
        ) : null}
        <ChoiceRow icon="eye-off" title="On the lock screen" testID="setting-lock-screen" value={s.lockScreenNames ? 'show' : 'hide'}
          options={[['show', 'Show names'], ['hide', 'Hide names']]} onChange={(v) => remind({ lockScreenNames: v === 'show' })} />
        <SettingRow icon="play" title="Send a test reminder" testID="setting-test" onPress={test} last />
      </Card>

      <GroupLabel>My day</GroupLabel>
      <Card style={st.group}>
        <SettingRow icon="meal" title="Meal times" sub="For “before food” and “after food”" testID="setting-meals"
          value={clock(s.meals.breakfast)} onPress={() => router.push('/settings/meals')} />
        <ChoiceRow icon="time" title="Time format" testID="setting-clock" value={s.clock24 ? '24' : '12'}
          options={[['24', '24-hour'], ['12', '12-hour']]} onChange={(v) => update({ clock24: v === '24' })} />
        <ChoiceRow icon="calendar" title="Week starts on" testID="setting-week" value={s.weekStart}
          options={[[1, 'Monday'], [0, 'Sunday']]} onChange={(weekStart) => update({ weekStart })} />
        <ChoiceRow icon="calendar" title="Date format" testID="setting-date" value={s.dateNumeric ? 'num' : 'text'}
          options={[['text', '9 Dec 2026'], ['num', '09/12/2026']]} onChange={(v) => update({ dateNumeric: v === 'num' })} />
        <SettingRow icon="globe" title="Time zone" sub="Reminders follow your phone's time, also when you travel" last />
      </Card>

      <GroupLabel>Medicine stock</GroupLabel>
      <Card style={st.group}>
        <ChoiceRow icon="package" title="Running low" sub="Set doses left on each medicine's page" testID="setting-low-stock"
          value={s.lowStock} options={[[0, 'Off'], [3, '3 doses'], [5, '5 doses'], [7, '7 doses'], [10, '10 doses']]}
          onChange={(lowStock) => remind({ lowStock })} />
        <ChoiceRow icon="expiry" title="Expiry reminder" testID="setting-expiry" value={s.expiryDays}
          options={[[0, 'Off'], [7, '7 days before'], [30, '30 days before'], [60, '60 days before']]}
          onChange={(expiryDays) => remind({ expiryDays })} />
        <SettingRow icon="batch-alert" title="Batch alerts" sub="Shown on Home and the medicine's page, only from a stored, sourced record" last />
      </Card>

      <GroupLabel>Home and look</GroupLabel>
      <Card style={st.group}>
        <ChoiceRow icon="home" title="Home opens on" testID="setting-home" value={s.homeView}
          options={[['next', 'Next dose'], ['today', 'Today']]} onChange={(homeView) => update({ homeView })} />
        <SettingRow icon="sun" title="Background">
          <Segmented testID="look" value={s.look} onChange={(look) => update({ look })} options={[['glow', 'Soft glow'], ['flat', 'Flat']]} />
        </SettingRow>
        <SettingRow icon="type" title="Text size" sub="Times on the alarm screen and the timeline grid stay the same">
          <Segmented testID="text-size" value={String(s.textScale)} onChange={(k) => update({ textScale: Number(k) })} options={TEXT_SIZES} />
        </SettingRow>
        <SettingRow icon="bold" title="Bold text"
          right={<Toggle testID="setting-bold" label="Bold text" value={s.bold} onChange={(bold) => update({ bold })} />} />
        <SettingRow icon="pause" title="Reduce motion"
          right={<Toggle testID="setting-motion" label="Reduce motion" value={s.reduceMotion} onChange={(reduceMotion) => update({ reduceMotion })} />} />
        <SettingRow icon="hand" title="Haptics" sub="Gentle taps on wheels, tabs and check-offs" last
          right={<Toggle testID="setting-haptics" label="Haptics" value={s.haptics} onChange={(haptics) => update({ haptics })} />} />
      </Card>
      <T v="footnote" color={c.fg2} style={{ marginHorizontal: 2 }}>
        Each medicine has its own colour so you can tell them apart. Change it on the medicine’s page.
      </T>

      <GroupLabel>Language</GroupLabel>
      <Card style={st.group}>
        <SettingRow icon="globe" title="Language" sub="हिन्दी, தமிழ், తెలుగు and मराठी are coming" value="English" last />
      </Card>

      <GroupLabel>Privacy and security</GroupLabel>
      <Card style={st.group}>
        <SettingRow icon="lock" title="App lock" sub="Fingerprint, face or your phone's PIN"
          right={<Toggle testID="setting-app-lock" label="App lock" value={s.appLock} onChange={setLock} />} />
        {s.appLock ? (
          <ChoiceRow icon="time" title="Lock after" testID="setting-lock-after" value={s.lockAfter}
            options={[[0, 'At once'], [60, '1 min'], [300, '5 min'], [900, '15 min']]} onChange={(lockAfter) => update({ lockAfter })} />
        ) : null}
        {alarmModule ? (
          <SettingRow icon="layers" title="Hide in recent apps" sub="Also blocks screenshots of MedBuddy"
            right={<Toggle testID="setting-recents" label="Hide in recent apps" value={s.hideInRecents}
              onChange={(hideInRecents) => update({ hideInRecents })} />} />
        ) : null}
        <SettingRow icon="key" title="Permissions" sub="Notifications, alarms, full screen" testID="setting-permissions"
          value={problems.length ? `${problems.length} to fix` : 'All on'} onPress={() => Linking.openSettings()} last />
      </Card>

      <GroupLabel>Your data</GroupLabel>
      <Card style={st.group}>
        <SettingRow icon="document-text" title="Timeline for your doctor" sub="A PDF of doses taken and missed" testID="setting-export-pdf"
          onPress={() => router.push('/settings/export')} />
        <SettingRow icon="upload" title="Back up your data" testID="setting-backup"
          sub={lastBackup ? `Last: ${fmtDate(lastBackup)}. Save it to Drive, email or Files.` : 'Save one file to Drive, email or Files.'}
          onPress={() => router.push('/settings/backup')} />
        <SettingRow icon="restore" title="Restore from a backup" testID="setting-restore" onPress={() => router.push('/settings/backup')} />
        <SettingRow icon="trash" title="Delete all my data" tint="red" testID="setting-delete" onPress={() => router.push('/settings/delete')} last />
      </Card>

      <GroupLabel>Medicine information</GroupLabel>
      <Card style={st.group}>
        <SettingRow icon="book" title="Where medicine names come from" testID="setting-sources" onPress={() => router.push('/settings/sources')} />
        <SettingRow icon="info" title="What “unverified” means" testID="setting-unverified" onPress={doc('unverified')} />
        <SettingRow icon="flag" title="Report a wrong medicine" testID="setting-report" onPress={open(CONTACT_URL)} last />
      </Card>

      <GroupLabel>Help and support</GroupLabel>
      <Card style={st.group}>
        <SettingRow icon="phone" title="Make reminders reliable" sub="Steps for Xiaomi, Samsung, Oppo, Vivo and others" testID="setting-reliable"
          onPress={() => router.push('/settings/reliable')} />
        <SettingRow icon="help" title="Questions and answers" testID="setting-faq" onPress={doc('faq')} />
        <SettingRow icon="mail" title="Contact us" testID="setting-contact" onPress={open(CONTACT_URL)} />
        <SettingRow icon="star" title="Rate MedBuddy" testID="setting-rate" onPress={open(STORE_URL)} />
        <SettingRow icon="share-app" title="Tell a friend" testID="setting-share" last
          onPress={() => Share.share({ message: `MedBuddy reminds me to take my medicines and keeps a timeline for my doctor. Free, no ads: ${STORE_URL}` }).catch(() => {})} />
      </Card>

      <GroupLabel>Legal</GroupLabel>
      <Card style={st.group}>
        <SettingRow icon="scale" title="Terms of use" testID="setting-terms" onPress={doc('terms')} />
        <SettingRow icon="lock" title="Privacy policy" testID="setting-privacy" onPress={doc('privacy')} />
        <SettingRow icon="info" title="Medical disclaimer" testID="setting-disclaimer" onPress={doc('disclaimer')} />
        <SettingRow icon="book" title="Data credits" testID="setting-credits" onPress={doc('credits')} />
        <SettingRow icon="code" title="Open-source licences" testID="setting-licences" onPress={doc('licences')} />
        <SettingRow icon="user" title="Grievance officer" sub="Under India's DPDP Act, 2023" testID="setting-grievance" onPress={doc('grievance')} />
        <SettingRow icon="minus" title="Withdraw consent" testID="setting-consent" onPress={doc('consent')} last />
      </Card>

      <GroupLabel>About</GroupLabel>
      <Card style={st.group}>
        <SettingRow icon="sparkles" title="What's new" testID="setting-whats-new" onPress={doc('whatsnew')} />
        {canUpdate ? (
          <>
            <SettingRow icon="download" title="Check for updates" sub="Once a day, from GitHub. Sends nothing about you."
              right={<Toggle testID="setting-update-check" label="Check for updates" value={s.updateCheck}
                onChange={(updateCheck) => update({ updateCheck })} />} />
            <SettingRow icon="repeat" title="Check now" testID="setting-update-now" onPress={checkNow} />
          </>
        ) : null}
        <Pressable testID="setting-version" accessibilityRole="text" onPress={versionTap}>
          <SettingRow icon="info" title="Version" value={Constants.expoConfig?.version ?? '—'} last />
        </Pressable>
      </Card>
      <Disclaimer />
    </Screen>
  );
}

const st = StyleSheet.create({
  group: { paddingVertical: 0, gap: 0 },
  warn: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: radius.lg, padding: 14 },
});
