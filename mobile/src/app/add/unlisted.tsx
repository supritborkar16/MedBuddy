import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, Chip, Field, FieldLabel, Notice, Screen } from '@/components/ui';
import { api } from '@/lib/api';
import { setFlow } from '@/lib/store';

const FORMS = ['tablet', 'capsule', 'syrup', 'churna', 'gel', 'other'];
const ROUTES = ['oral', 'topical', 'inhaled', 'injection', 'other'];

export default function Unlisted() {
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
        <Chip key={o} testID={`${id}-${o}`} text={o} on={v === o} onPress={() => set(o)} />
      ))}
    </View>
  );

  return (
    <Screen testID="unlisted-screen" back="Search" title="Not Listed">
      <Notice text="Type exactly what is printed on the pack. MedBuddy never guesses ingredients: this entry is saved as unverified and goes to a review queue." />
      <Field label="Name on the pack" value={brand} onChangeText={setBrand} testID="field-brand" maxLength={200} />
      <Field label="Composition (from the pack)" value={composition} onChangeText={setComposition} testID="field-composition"
        placeholder="e.g. Each tablet contains Paracetamol IP 500 mg" multiline maxLength={1000}
        style={{ minHeight: 90, textAlignVertical: 'top' }} />
      <FieldLabel>Form</FieldLabel>
      {choice(FORMS, form, setForm, 'form')}
      <FieldLabel>How it is used</FieldLabel>
      {choice(ROUTES, route, setRoute, 'route')}
      {error ? <Notice tone="error" text={error} /> : null}
      <Button title="Continue" testID="unlisted-continue" busy={busy} disabled={!brand.trim() || !composition.trim()} onPress={save} />
    </Screen>
  );
}

const s = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
