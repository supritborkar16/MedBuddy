import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useConfirm } from '@/components/Confirm';
import { Button, Field, IconBubble, Screen, T } from '@/components/ui';
import { api } from '@/lib/api';
import { syncReminders } from '@/lib/reminders';
import { useSettings } from '@/lib/settings';
import { useColors } from '@/lib/theme';

/** Settings → Delete all my data (and Withdraw consent): everything personal, on the server and this phone. */
export default function DeleteScreen() {
  const c = useColors();
  const confirm = useConfirm();
  const { reset } = useSettings();
  const [word, setWord] = useState('');
  const [busy, setBusy] = useState(false);

  async function wipe() {
    setBusy(true);
    try {
      await api.deleteAll();
      await AsyncStorage.clear(); // settings, colours, last backup date, stock notes
      reset();
      await syncReminders(); // nothing left to remind about: clears every scheduled reminder
      router.dismissAll();
      router.replace('/');
    } catch (e) {
      setBusy(false);
      await confirm({ title: 'Nothing was deleted', message: (e as Error).message, cancel: null, icon: 'alert-circle' });
    }
  }

  return (
    <Screen testID="delete-screen" back="Settings" title="Delete all my data">
      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
        <IconBubble icon="trash" color={c.red2} />
        <T v="callout" color={c.fg2} style={{ flex: 1 }}>
          Your medicines, reminders, dose history, journal, batch numbers and “Not listed” entries are removed from the MedBuddy server,
          and your settings are cleared on this phone. This cannot be undone. Backup files you saved elsewhere are not touched.
        </T>
      </View>
      <Button kind="plain" title="Back up first" icon="upload" testID="delete-backup-first" onPress={() => router.push('/settings/backup')} />
      <Field label="Type DELETE to confirm" value={word} onChangeText={setWord} autoCapitalize="characters" testID="delete-word" />
      <Button kind="destructive" title="Delete everything" testID="delete-confirm" busy={busy}
        disabled={word.trim().toUpperCase() !== 'DELETE'} onPress={wipe} />
    </Screen>
  );
}
