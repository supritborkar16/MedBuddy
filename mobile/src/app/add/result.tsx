import { Stack, router } from 'expo-router';
import { Pressable, Text } from 'react-native';

import { SafetyReport } from '@/components/SafetyReport';
import { Button, Notice, Screen } from '@/components/ui';
import { flow } from '@/lib/store';
import { useColors } from '@/lib/theme';

const done = () => router.dismissTo('/medicines');

export default function Result() {
  const c = useColors();
  const r = flow.result;
  return (
    <Screen testID="result-screen">
      {/* Back is hidden on this screen, so Done must always be reachable without scrolling. */}
      <Stack.Screen options={{ headerRight: () => (
        <Pressable testID="result-done-header" accessibilityRole="button" accessibilityLabel="Done" onPress={done} hitSlop={12}>
          <Text style={{ color: c.blue, fontSize: 17, fontWeight: '600' }}>Done</Text>
        </Pressable>
      ) }} />
      {r ? <SafetyReport r={r} context={`After adding ${flow.addedName}`} /> : <Notice text="No result to show." />}
      <Button title="Done" testID="result-done" onPress={done} />
    </Screen>
  );
}
