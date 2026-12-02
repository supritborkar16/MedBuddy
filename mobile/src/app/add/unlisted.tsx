import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Button, Field, Notice, Screen } from '@/components/ui';
import { api } from '@/lib/api';
import { setFlow } from '@/lib/store';
import { useColors } from '@/lib/theme';

const FORMS = ['tablet', 'capsule', 'syrup', 'churna', 'gel', 'other'];
const ROUTES = ['oral', 'topical', 'inhaled', 'injection', 'other'];

export default function Unlisted() {
  const c = useColors();
  const { name } = useLocalSearchParams<{ name?: string }>();
  const [brand, setBrand] = useState(name ?? '');
  const [composition, setComposition] = useState('');
  const [form, setForm] = useState('tablet');
  const [route, setRoute] = useState('oral');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    try {
      setFlow({ product: await api.unlisted({ brand_name: brand.trim(), composition_text: composition.trim(), dosage_form: form, route }) });
      router.replace('/add/confirm');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const choice = (opts: string[], v: string, set: (s: string) => void, id: string) => (
    <View style={s.chips} accessibilityRole="radiogroup">
      {opts.map((o) => (
        <Pressable key={o} testID={`${id}-${o}`} accessibilityRole="radio" accessibilityState={{ checked: v === o }}
          accessibilityLabel={o} onPress={() => set(o)} style={[s.chip, { backgroundColor: v === o ? c.med : c.card }]}>
          <Text style={{ color: v === o ? '#fff' : c.fg }}>{o}</Text>
        </Pressable>
      ))}
    </View>
  );

  return (
    <Screen testID="unlisted-screen">
      <Notice text="Type exactly what is printed on the pack. MedBuddy never guesses ingredients: this entry is saved as unverified and goes to a review queue." />
      <Field label="Name on the pack" value={brand} onChangeText={setBrand} testID="field-brand" maxLength={200} />
      <Field label="Composition (from the pack)" value={composition} onChangeText={setComposition} testID="field-composition"
        placeholder="e.g. Each tablet contains Paracetamol IP 500 mg" multiline maxLength={1000}
        style={{ minHeight: 90, textAlignVertical: 'top' }} />
      <Text style={{ color: c.fg2, fontSize: 13 }}>Form</Text>
      {choice(FORMS, form, setForm, 'form')}
      <Text style={{ color: c.fg2, fontSize: 13 }}>How it is used</Text>
      {choice(ROUTES, route, setRoute, 'route')}
      {error ? <Notice tone="error" text={error} /> : null}
      <Button title="Continue" testID="unlisted-continue" busy={busy} disabled={!brand.trim() || !composition.trim()} onPress={save} />
    </Screen>
  );
}

const s = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderRadius: 999, paddingHorizontal: 14, paddingVertical: 9, minHeight: 40, justifyContent: 'center' },
});
