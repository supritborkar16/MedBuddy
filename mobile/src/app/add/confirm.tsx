import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { MedForm, MedFormValue, toInput, validate } from '@/components/MedForm';
import { Button, Card, GroupLabel, Notice, Row, Screen } from '@/components/ui';
import { api } from '@/lib/api';
import { syncReminders } from '@/lib/reminders';
import { flow, setFlow } from '@/lib/store';
import { amount, cap, useColors } from '@/lib/theme';

export default function Confirm() {
  const c = useColors();
  const p = flow.product;
  const [confirmed, setConfirmed] = useState(false);
  const [form, setForm] = useState<MedFormValue>({ dose_text: '', times: [], batch_no: '', expiry_date: '' });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!p) return <Screen><Notice text="Pick a medicine first." /></Screen>;
  const unverified = p.verification_status === 'UNVERIFIED';

  async function add() {
    const bad = validate(form);
    if (bad) { setError(bad); return; }
    setBusy(true);
    try {
      const r = await api.addMedication({ product_id: p!.id, ...toInput(form) });
      setFlow({ result: r.check, addedName: p!.brand_name });
      syncReminders();
      router.replace('/add/result');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen testID="confirm-screen">
      <Text style={{ color: c.fg, fontSize: 28, fontWeight: '700' }}>{p.brand_name}</Text>
      <Text style={{ color: c.fg2, fontSize: 15 }}>{[p.strength_text, p.dosage_form, p.route, p.manufacturer].filter(Boolean).join(' · ')}</Text>

      <GroupLabel>{unverified ? 'Composition you entered' : 'Contains'}</GroupLabel>
      <Card style={{ paddingVertical: 0 }}>
        {unverified ? <Text style={{ color: c.fg, paddingVertical: 14, fontSize: 17 }}>{p.composition_text}</Text>
          : p.ingredients.map((i, n) => (
            <Row key={i.ingredient_id} title={cap(i.name)} last={n === p.ingredients.length - 1}
              sub={[i.system !== 'allopathic' ? cap(i.system) : null, i.part_used].filter(Boolean).join(' · ') || null}
              right={<Text style={{ color: c.fg, fontSize: 17 }}>{amount(i.amount, i.unit)}</Text>} />
          ))}
      </Card>
      {unverified ? <Notice text="This product is not in the catalogue yet. It will be checked as “Unable to assess” until it is reviewed." /> : null}

      <Pressable testID="confirm-ingredients" accessibilityRole="checkbox" accessibilityState={{ checked: confirmed }}
        accessibilityLabel="This matches the composition printed on my pack" onPress={() => setConfirmed(!confirmed)}
        style={{ flexDirection: 'row', gap: 10, alignItems: 'center', paddingVertical: 10, minHeight: 44 }}>
        <Ionicons name={confirmed ? 'checkbox' : 'square-outline'} size={26} color={confirmed ? c.med : c.fg2} />
        <Text style={{ color: c.fg, fontSize: 16, flex: 1 }}>This matches the composition printed on my pack</Text>
      </Pressable>
      {!confirmed ? (
        <Button kind="plain" title="It doesn’t match — enter it myself" testID="does-not-match"
          onPress={() => router.replace({ pathname: '/add/unlisted', params: { name: p.brand_name } })} />
      ) : null}

      <GroupLabel>Schedule</GroupLabel>
      <MedForm value={form} onChange={setForm} />
      {error ? <Notice tone="error" text={error} testID="confirm-error" /> : null}
      <View style={{ marginTop: 8 }}>
        <Button title="Add and Check Safety" testID="add-and-check" disabled={!confirmed} busy={busy} onPress={add} />
      </View>
    </Screen>
  );
}
