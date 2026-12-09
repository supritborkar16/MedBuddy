import AsyncStorage from '@react-native-async-storage/async-storage';
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useState } from 'react';
import { View } from 'react-native';

import { useConfirm } from '@/components/Confirm';
import { Button, Screen, T } from '@/components/ui';
import { pad2 } from '@/components/WheelPicker';
import { api } from '@/lib/api';
import { syncReminders } from '@/lib/reminders';
import { BACKUP_KEY } from '@/lib/settings';
import { useColors } from '@/lib/theme';

// Local date: toISOString() is UTC, a day behind in India until 05:30.
const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; };

/** Settings → Back up / Restore: one JSON file of everything personal, saved wherever the user picks. */
export default function BackupScreen() {
  const c = useColors();
  const confirm = useConfirm();
  const [busy, setBusy] = useState<'backup' | 'restore' | null>(null);
  const fail = (title: string, e: unknown) => confirm({ title, message: (e as Error).message, cancel: null, icon: 'alert-circle' });

  async function backup() {
    setBusy('backup');
    try {
      const file = new File(Paths.cache, `medbuddy-backup-${today()}.json`);
      if (file.exists) file.delete();
      file.create();
      file.write(JSON.stringify(await api.exportAll(), null, 1));
      await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: 'Save your MedBuddy backup' });
      await AsyncStorage.setItem(BACKUP_KEY, today());
    } catch (e) {
      await fail('Could not make the backup', e);
    }
    setBusy(null);
  }

  async function restore() {
    const pick = await DocumentPicker.getDocumentAsync({ type: ['application/json', 'text/plain', '*/*'], copyToCacheDirectory: true });
    if (pick.canceled) return;
    let body: unknown;
    try {
      body = JSON.parse(await new File(pick.assets[0].uri).text());
    } catch {
      await confirm({ title: 'Not a MedBuddy backup', message: 'Pick the .json file that “Back up your data” made.', cancel: null, icon: 'alert-circle' });
      return;
    }
    if (!await confirm({ title: 'Replace what is in MedBuddy now?', destructive: true, confirm: 'Restore', icon: 'restore',
      message: 'Your current medicines, doses and journal are replaced by the ones in the backup. This cannot be undone.' })) return;
    setBusy('restore');
    try {
      const r = await api.restore(body);
      await syncReminders();
      await confirm({ title: 'Restored', cancel: null, icon: 'check',
        message: `${r.medications} medicine${r.medications === 1 ? '' : 's'} and ${r.journal} journal entr${r.journal === 1 ? 'y' : 'ies'} are back.`
          + (r.skipped.length ? `\nNot found in the catalogue, so left out: ${r.skipped.join(', ')}.` : '') });
    } catch (e) {
      await fail('Could not restore', e);
    }
    setBusy(null);
  }

  return (
    <Screen testID="backup-screen" back="Settings" title="Backup">
      <View style={{ gap: 6 }}>
        <T v="headline">Back up your data</T>
        <T v="callout" color={c.fg2}>Makes one file with your medicines, doses and journal. Save it to Google Drive, send it to yourself, or keep it in Files.</T>
      </View>
      <Button title="Back up now" icon="upload" testID="backup-now" busy={busy === 'backup'} disabled={!!busy} onPress={backup} />
      <View style={{ gap: 6, marginTop: 16 }}>
        <T v="headline">Restore from a backup</T>
        <T v="callout" color={c.fg2}>Pick a backup file. It replaces what is in MedBuddy now. Medicines typed in as “Not listed” come back unverified.</T>
      </View>
      <Button kind="plain" title="Choose a backup file" icon="restore" testID="restore-pick" busy={busy === 'restore'} disabled={!!busy} onPress={restore} />
    </Screen>
  );
}
