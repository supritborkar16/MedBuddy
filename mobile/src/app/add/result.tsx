import { router } from 'expo-router';
import { Pressable } from 'react-native';

import { BatchCheckCard } from '@/components/BatchCheck';

import { SafetyReport } from '@/components/SafetyReport';
import { Button, Notice, Screen, T } from '@/components/ui';
import { flow } from '@/lib/store';
import { useColors } from '@/lib/theme';

const done = () => router.dismissTo('/medicines');

export default function Result() {
  const c = useColors();
  const r = flow.result;
  return (
    <Screen testID="result-screen" title="Safety Check" right={
      // No back on this screen, so Done must always be reachable without scrolling.
      <Pressable testID="result-done-header" accessibilityRole="button" accessibilityLabel="Done" onPress={done} hitSlop={12}>
        <T v="headline" color={c.fg}>Done</T>
      </Pressable>
    }>
      {flow.batch?.status === 'ALERT_FOUND' ? <BatchCheckCard b={flow.batch} testID="result-batch" /> : null}
      {r ? <SafetyReport r={r} context={`After adding ${flow.addedName}`} /> : <Notice text="No result to show." />}
      <Button title="Done" testID="result-done" onPress={done} />
    </Screen>
  );
}
