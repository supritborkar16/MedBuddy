import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { BatchCheckCard } from '@/components/BatchCheck';

import { MedForm, MedFormValue, toInput, validate } from '@/components/MedForm';
import { Button, Card, GroupLabel, Icon, Notice, Pill, Screen, T } from '@/components/ui';
import { BatchCheck, api } from '@/lib/api';
import { syncReminders } from '@/lib/reminders';
import { flow, setFlow } from '@/lib/store';
import { amount, cap, space, useColors } from '@/lib/theme';

export default function Confirm() {
  const c = useColors();
  const p = flow.product;
  const [confirmed, setConfirmed] = useState(false);
  const [form, setForm] = useState<MedFormValue>({ dose_text: '', times: [], batch_no: '', expiry_date: '' });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [batch, setBatch] = useState<{ for: string; b: BatchCheck } | null>(null);
  const batchNo = form.batch_no.trim();
  // Check the batch as it is typed (debounced): exact brand + batch match against stored regulator alerts.
  useEffect(() => {
    if (!p || !batchNo) return;
    let live = true;
    const t = setTimeout(() => { api.batchCheck(p.id, batchNo).then((b) => live && setBatch({ for: batchNo, b })).catch(() => {}); }, 400);
    return () => { live = false; clearTimeout(t); };
  }, [p, batchNo]);
  if (!p) return <Screen back="Search"><Notice text="Pick a medicine first." /></Screen>;
  const unverified = p.verification_status === 'UNVERIFIED';
  const fromCatalogue = unverified && !!p.source;

  async function add() {
    const bad = validate(form);
    if (bad) { setError(bad); return; }
    setBusy(true);
    try {
      const r = await api.addMedication({ product_id: p!.id, ...toInput(form) });
      setFlow({ result: r.check, addedName: p!.brand_name, batch: r.medication.batch_check });
      syncReminders();
      router.replace('/add/result');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen testID="confirm-screen" back="Search" title={p.brand_name}>
      <T v="callout" color={c.fg2} style={{ marginTop: -6 }}>{[p.strength_text, p.dosage_form, p.route, p.manufacturer].filter(Boolean).join(' · ')}</T>

      <GroupLabel>{fromCatalogue ? 'Composition listed online' : unverified ? 'Composition you entered' : 'Confirm ingredients'}</GroupLabel>
      <Card style={{ paddingVertical: 12, gap: 0 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 4 }}>
          <T v="subhead" style={{ flex: 1 }}>{p.brand_name}</T>
          {unverified ? <Pill text="Unverified" color={c.gray} soft={c.graySoft} /> : <Pill text="Verified" color={c.green} soft={c.greenSoft} />}
        </View>
        {unverified ? <T v="callout" style={{ paddingVertical: 9 }}>{p.composition_text}</T>
          : p.ingredients.map((i, n) => (
            <View key={i.ingredient_id} style={[st.ing, n > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.sep }]}>
              <T v="callout" style={{ flex: 1 }}>
                {cap(i.name)}{i.part_used || i.system !== 'allopathic'
                  ? <T v="callout" color={c.fg2}> · {[i.system !== 'allopathic' ? cap(i.system) : null, i.part_used].filter(Boolean).join(' · ')}</T> : null}
              </T>
              <T v="callout" color={c.fg2} style={{ fontVariant: ['tabular-nums'] }}>{amount(i.amount, i.unit)}</T>
            </View>
          ))}
        <T v="footnote" color={c.fg2} style={{ marginTop: 6 }}>Does this match the composition printed on your pack?</T>
      </Card>
      {fromCatalogue ? <Notice testID="catalogue-notice" text="From a public online catalogue that MedBuddy has not verified. It may be wrong or incomplete (it lists at most two ingredients). Compare it with your pack. Safety checks show “Unable to assess” for this medicine until it is reviewed." />
        : unverified ? <Notice text="This product is not in the catalogue yet. It will be checked as “Unable to assess” until it is reviewed." /> : null}

      <Pressable testID="confirm-ingredients" accessibilityRole="checkbox" accessibilityState={{ checked: confirmed }}
        accessibilityLabel="This matches the composition printed on my pack" onPress={() => setConfirmed(!confirmed)}
        style={{ flexDirection: 'row', gap: 10, alignItems: 'center', paddingVertical: 10, minHeight: 44 }}>
        <Icon name={confirmed ? 'checkbox' : 'square-outline'} size={26} color={confirmed ? c.fg : c.fg2} strokeWidth={confirmed ? 2.1 : 1.75} />
        <T style={{ flex: 1 }}>This matches the composition printed on my pack</T>
      </Pressable>
      {!confirmed ? (
        <Button kind="plain" title="It doesn’t match — enter it myself" testID="does-not-match"
          onPress={() => router.replace({ pathname: '/add/unlisted', params: { name: p.brand_name } })} />
      ) : null}

      <GroupLabel>Schedule</GroupLabel>
      <MedForm value={form} onChange={setForm} />
      {/* Only the result for what is typed now: a stale answer for an earlier batch is never shown. */}
      {batch && batch.for === batchNo ? <BatchCheckCard b={batch.b} /> : null}
      {error ? <Notice tone="error" text={error} testID="confirm-error" /> : null}
      <View style={{ marginTop: space.lg }}>
        <Button title="Add and Check Safety" testID="add-and-check" disabled={!confirmed} busy={busy} onPress={add} />
      </View>
    </Screen>
  );
}

const st = StyleSheet.create({
  ing: { flexDirection: 'row', justifyContent: 'space-between', gap: 10, paddingVertical: 9 },
});
