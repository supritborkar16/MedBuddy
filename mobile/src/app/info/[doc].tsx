import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { Button, Card, Pill, Screen, T } from '@/components/ui';
import { DOCS, Doc, DocKey } from '@/lib/docs';
import { useColors } from '@/lib/theme';

/** A page of plain text from lib/docs (legal, help, medicine information). */
export default function DocScreen() {
  const c = useColors();
  const { doc } = useLocalSearchParams<{ doc: string }>();
  const d: Doc | undefined = DOCS[doc as DocKey];
  if (!d) return <Screen back="Settings" title="Not found"><T color={c.fg2}>This page does not exist.</T></Screen>;
  return (
    <Screen testID={`doc-${doc}`} back="Settings" title={d.title}>
      {d.updated || d.draft ? (
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          {d.updated ? <Pill text={`Last updated ${d.updated}`} /> : null}
          {d.draft ? <Pill text="Draft, not yet reviewed by a lawyer" tone="amber" /> : null}
        </View>
      ) : null}
      {d.summary ? (
        <Card>
          <T v="headline">In short</T>
          {d.summary.map((s) => <T key={s} v="callout" color={c.fg2}>{`•  ${s}`}</T>)}
        </Card>
      ) : null}
      {d.sections.map((s) => (
        <View key={s.h} style={{ gap: 4 }}>
          <T v="headline">{s.h}</T>
          <T v="callout" color={c.fg2}>{s.p}</T>
        </View>
      ))}
      {d.action ? <Button kind="danger" title={d.action.label} testID={d.action.testID} onPress={() => router.push(d.action!.route as never)} /> : null}
    </Screen>
  );
}
